import {
  customerEndpoints,
  type CnpjLookupResult,
  type EndpointClientInput,
  type ResponseValidationOptions,
} from "@calibra-facil/contracts";

import { CalibraApiError } from "../transport/errors";
import {
  endpointClient,
  type EndpointClient,
  type EndpointTransport,
} from "../transport/endpoint-client";

export type CustomersApi = Omit<
  EndpointClient<typeof customerEndpoints>,
  "lookupCnpj"
> & {
  lookupCnpj(
    input: EndpointClientInput<typeof customerEndpoints.lookupCnpj>,
  ): Promise<CnpjLookupResult | null>;
};

export function createCustomersApi(
  transport: EndpointTransport,
  options: ResponseValidationOptions,
): CustomersApi {
  const client = endpointClient(customerEndpoints, transport, options);

  return {
    ...client,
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
