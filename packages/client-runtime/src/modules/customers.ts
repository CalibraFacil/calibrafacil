import {
  customerEndpoints,
  endpointLabel,
  type CnpjLookupResult,
  type CustomerTaxExemption,
  type EndpointClientInput,
} from "@calibra-facil/contracts";

import type { CreateCloudApiClientOptions } from "../transport/cloud";
import { createCloudHeaders } from "../transport/cloud";
import { CalibraApiError, networkSafeFetch } from "../transport/errors";
import { appendNamedBlob } from "../transport/form-data";
import { createValidatedReader } from "../transport/response";
import {
  endpointClient,
  type EndpointClient,
  type EndpointTransport,
} from "../transport/endpoint-client";

export type CustomerTaxExemptionUpload = {
  jurisdiction: string;
  certificateNumber: string;
  reason?: string | null;
  validFrom?: string | null;
  validUntil?: string | null;
  file?: Blob | null;
  fileName?: string;
};

export type CustomersApi = Omit<
  EndpointClient<typeof customerEndpoints>,
  "lookupCnpj" | "createTaxExemption"
> & {
  lookupCnpj(
    input: EndpointClientInput<typeof customerEndpoints.lookupCnpj>,
  ): Promise<CnpjLookupResult | null>;
  createTaxExemption(
    customerId: string | number,
    input: CustomerTaxExemptionUpload,
  ): Promise<{ data: CustomerTaxExemption }>;
};

export function createCustomersApi(
  transport: EndpointTransport,
  options: CreateCloudApiClientOptions,
): CustomersApi {
  const client = endpointClient(customerEndpoints, transport, options);
  const validated = createValidatedReader(options);

  return {
    ...client,
    async createTaxExemption(customerId, input) {
      const formData = new FormData();
      formData.append("jurisdiction", input.jurisdiction);
      formData.append("certificateNumber", input.certificateNumber);
      if (input.reason) formData.append("reason", input.reason);
      if (input.validFrom) formData.append("validFrom", input.validFrom);
      if (input.validUntil) formData.append("validUntil", input.validUntil);
      if (input.file)
        appendNamedBlob(formData, "file", input.file, input.fileName);
      const definition = customerEndpoints.createTaxExemption;
      const response = await networkSafeFetch(options.fetch ?? fetch)(
        new URL(
          `/api/customers/${encodeURIComponent(String(customerId))}/tax-exemptions`,
          options.baseUrl,
        ),
        {
          method: "POST",
          body: formData,
          credentials: "include",
          headers: createCloudHeaders(options.activeUnitProvider),
        },
      );
      return validated(
        response,
        definition.response,
        endpointLabel(definition),
        definition.failure,
      );
    },
    async lookupCnpj(input) {
      try {
        return await client.lookupCnpj(input);
      } catch (error) {
        if (error instanceof CalibraApiError && error.status === 404) {
          return null;
        }
        throw error;
      }
    },
  };
}
