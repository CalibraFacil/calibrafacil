import { financeEndpoints } from "@calibra-facil/contracts";

import type { CreateCloudApiClientOptions } from "../transport/cloud";
import { createCloudHeaders } from "../transport/cloud";
import {
  endpointClient,
  type EndpointClient,
  type EndpointTransport,
} from "../transport/endpoint-client";
import { networkSafeFetch } from "../transport/errors";
import { apiError } from "../transport/response";

export type EInvoiceFormatKey = Parameters<
  EndpointClient<typeof financeEndpoints>["getDocumentEInvoice"]
>[0]["params"]["format"];

export type EInvoiceDownload = { blob: Blob; fileName: string };

export type FinanceApi = Omit<
  EndpointClient<typeof financeEndpoints>,
  "getDocumentPdf" | "getDocumentEInvoice"
> & {
  getDocumentPdf(id: string | number): Promise<Blob>;
  getDocumentEInvoice(
    id: string | number,
    format: EInvoiceFormatKey,
  ): Promise<EInvoiceDownload>;
};

function fileNameFrom(response: Response, fallback: string): string {
  const disposition = response.headers.get("content-disposition") ?? "";
  return /filename="([^"]+)"/.exec(disposition)?.[1] ?? fallback;
}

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
        throw await apiError(response, financeEndpoints.getDocumentPdf.failure);
      }
      return response.blob();
    },
    async getDocumentEInvoice(id, format) {
      const response = await networkSafeFetch(options.fetch ?? fetch)(
        new URL(
          `/api/finance/documents/${encodeURIComponent(String(id))}/einvoice/${encodeURIComponent(format)}`,
          options.baseUrl,
        ),
        {
          method: "GET",
          credentials: "include",
          headers: createCloudHeaders(options.activeUnitProvider),
        },
      );
      if (!response.ok) {
        throw await apiError(
          response,
          financeEndpoints.getDocumentEInvoice.failure,
        );
      }
      return {
        blob: await response.blob(),
        fileName: fileNameFrom(response, `${String(id)}.${format}`),
      };
    },
  };
}
