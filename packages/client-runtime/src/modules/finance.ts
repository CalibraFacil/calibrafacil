import { financeEndpoints } from "@calibra-facil/contracts";

import type { CreateCloudApiClientOptions } from "../transport/cloud";
import { createCloudHeaders } from "../transport/cloud";
import {
  endpointClient,
  type EndpointClient,
  type EndpointTransport,
} from "../transport/endpoint-client";
import { CalibraApiError, networkSafeFetch } from "../transport/errors";
import { readApiError } from "../transport/response";

export type FinanceApi = Omit<
  EndpointClient<typeof financeEndpoints>,
  "getDocumentPdf"
> & {
  getDocumentPdf(id: string | number): Promise<Blob>;
};

export function createFinanceApi(
  transport: EndpointTransport,
  options: CreateCloudApiClientOptions,
): FinanceApi {
  const client = endpointClient(financeEndpoints, transport, options);

  return {
    ...client,
    async getDocumentPdf(id) {
      const response = await networkSafeFetch(options.fetch ?? fetch)(
        new URL(
          `/api/finance/documents/${encodeURIComponent(String(id))}/pdf`,
          options.baseUrl,
        ),
        {
          method: "GET",
          credentials: "include",
          headers: createCloudHeaders(options.activeUnitProvider),
        },
      );
      if (!response.ok) {
        throw new CalibraApiError(
          await readApiError(response, financeEndpoints.getDocumentPdf.failure),
          response.status,
          null,
        );
      }
      return response.blob();
    },
  };
}
