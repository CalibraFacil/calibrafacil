import { einvoiceDeliveryEndpoints } from "@calibra-facil/contracts/einvoice-delivery";

import type { CreateCloudApiClientOptions } from "./transport/cloud";
import { createCloudHeaders } from "./transport/cloud";
import {
  createCloudEndpointTransport,
  endpointClient,
  type EndpointClient,
} from "./transport/endpoint-client";
import { CalibraApiError, networkSafeFetch } from "./transport/errors";
import { readApiError } from "./transport/response";

type DatevExportDownload = { blob: Blob; fileName: string };

export type EInvoiceDeliveryApi = Omit<
  EndpointClient<typeof einvoiceDeliveryEndpoints>,
  "getDatevExport"
> & {
  getDatevExport(
    connectionId: string,
    range: { from: string; to: string },
  ): Promise<DatevExportDownload>;
};

function fileNameFrom(response: Response, fallback: string): string {
  const disposition = response.headers.get("content-disposition") ?? "";
  return /filename="([^"]+)"/.exec(disposition)?.[1] ?? fallback;
}

export function createEInvoiceDeliveryClient(
  options: CreateCloudApiClientOptions,
): EInvoiceDeliveryApi {
  const client = endpointClient(
    einvoiceDeliveryEndpoints,
    createCloudEndpointTransport(options),
    options,
  );
  return {
    ...client,
    async getDatevExport(connectionId, range) {
      const url = new URL(
        `/api/einvoice-delivery/connections/${encodeURIComponent(connectionId)}/datev`,
        options.baseUrl,
      );
      url.searchParams.set("from", range.from);
      url.searchParams.set("to", range.to);
      const response = await networkSafeFetch(options.fetch ?? fetch)(url, {
        method: "GET",
        credentials: "include",
        headers: createCloudHeaders(options.activeUnitProvider),
      });
      if (!response.ok) {
        throw new CalibraApiError(
          await readApiError(
            response,
            einvoiceDeliveryEndpoints.getDatevExport.failure,
          ),
          response.status,
          null,
        );
      }
      return {
        blob: await response.blob(),
        fileName: fileNameFrom(response, `datev-${range.from}-${range.to}.zip`),
      };
    },
  };
}
