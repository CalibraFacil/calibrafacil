import { creditNoteEndpoints } from "@calibra-facil/contracts";

import type { CreateCloudApiClientOptions } from "../transport/cloud";
import { createCloudHeaders } from "../transport/cloud";
import {
  endpointClient,
  type EndpointClient,
  type EndpointTransport,
} from "../transport/endpoint-client";
import { networkSafeFetch } from "../transport/errors";
import { apiError } from "../transport/response";
import type { EInvoiceDownload, EInvoiceFormatKey } from "./finance";

export type CreditNotesApi = Omit<
  EndpointClient<typeof creditNoteEndpoints>,
  "getCreditNotePdf" | "getCreditNoteEInvoice"
> & {
  getCreditNotePdf(id: string | number): Promise<Blob>;
  getCreditNoteEInvoice(
    id: string | number,
    format: EInvoiceFormatKey,
  ): Promise<EInvoiceDownload>;
};

function fileNameFrom(response: Response, fallback: string): string {
  const disposition = response.headers.get("content-disposition") ?? "";
  return /filename="([^"]+)"/.exec(disposition)?.[1] ?? fallback;
}

export function createCreditNotesApi(
  transport: EndpointTransport,
  options: CreateCloudApiClientOptions,
): CreditNotesApi {
  const client = endpointClient(creditNoteEndpoints, transport, options);

  async function download(path: string, failure: string): Promise<Response> {
    const response = await networkSafeFetch(options.fetch ?? fetch)(
      new URL(path, options.baseUrl),
      {
        method: "GET",
        credentials: "include",
        headers: createCloudHeaders(options.activeUnitProvider),
      },
    );
    if (!response.ok) {
      throw await apiError(response, failure);
    }
    return response;
  }

  return {
    ...client,
    async getCreditNotePdf(id) {
      const response = await download(
        `/api/finance/credit-notes/${encodeURIComponent(String(id))}/pdf`,
        creditNoteEndpoints.getCreditNotePdf.failure,
      );
      return response.blob();
    },
    async getCreditNoteEInvoice(id, format) {
      const response = await download(
        `/api/finance/credit-notes/${encodeURIComponent(String(id))}/einvoice/${encodeURIComponent(format)}`,
        creditNoteEndpoints.getCreditNoteEInvoice.failure,
      );
      return {
        blob: await response.blob(),
        fileName: fileNameFrom(response, `${String(id)}.${format}`),
      };
    },
  };
}
