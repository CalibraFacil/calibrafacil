import {
  endpointLabel,
  markEndpoints,
  type MarkAttachmentDto,
} from "@calibra-facil/contracts";

import type { CreateCloudApiClientOptions } from "../transport/cloud";
import { createCloudHeaders } from "../transport/cloud";
import {
  endpointClient,
  type EndpointClient,
  type EndpointTransport,
} from "../transport/endpoint-client";
import { CalibraApiError, networkSafeFetch } from "../transport/errors";
import { appendNamedBlob } from "../transport/form-data";
import { createValidatedReader, readApiError } from "../transport/response";

export type MarkAccountabilityExport = { blob: Blob; fileName: string };

export type MarksApi = Omit<
  EndpointClient<typeof markEndpoints>,
  "uploadAttachment" | "exportAccountability"
> & {
  uploadAttachment(
    file: Blob,
    input?: { fileName?: string },
  ): Promise<{ data: MarkAttachmentDto }>;
  exportAccountability(query: {
    from: string;
    to: string;
    authorizationId?: number;
  }): Promise<MarkAccountabilityExport>;
};

export function createMarksApi(
  transport: EndpointTransport,
  options: CreateCloudApiClientOptions,
): MarksApi {
  const client = endpointClient(markEndpoints, transport, options);
  const validated = createValidatedReader(options);
  const fetchImpl = networkSafeFetch(options.fetch ?? fetch);

  return {
    ...client,
    async uploadAttachment(file, input) {
      const formData = new FormData();
      appendNamedBlob(formData, "file", file, input?.fileName);
      const definition = markEndpoints.uploadAttachment;
      const response = await fetchImpl(
        new URL(definition.path, options.baseUrl),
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
    async exportAccountability(query) {
      const url = new URL(
        markEndpoints.exportAccountability.path,
        options.baseUrl,
      );
      url.searchParams.set("from", query.from);
      url.searchParams.set("to", query.to);
      if (query.authorizationId !== undefined) {
        url.searchParams.set("authorizationId", String(query.authorizationId));
      }
      const response = await fetchImpl(url, {
        method: "GET",
        credentials: "include",
        headers: createCloudHeaders(options.activeUnitProvider),
      });
      if (!response.ok) {
        throw new CalibraApiError(
          await readApiError(
            response,
            markEndpoints.exportAccountability.failure,
          ),
          response.status,
          null,
        );
      }
      const disposition = response.headers.get("content-disposition") ?? "";
      return {
        blob: await response.blob(),
        fileName:
          /filename="([^"]+)"/.exec(disposition)?.[1] ??
          `prestacao-de-contas-${query.from}-${query.to}.csv`,
      };
    },
  };
}
