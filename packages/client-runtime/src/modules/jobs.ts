import { uiText } from "@calibra-facil/shared/ui-text";
import {
  jobEndpoints,
  type ResponseValidationOptions,
} from "@calibra-facil/contracts";

import { CalibraApiError } from "../transport/errors";
import {
  endpointClient,
  type EndpointClient,
  type EndpointTransport,
} from "../transport/endpoint-client";
import { readApiError } from "../transport/response";
import { apiRouteParam } from "../transport/url";

export type JobsApi = EndpointClient<typeof jobEndpoints> & {
  getLabelCommands(
    jobId: string | number,
    options?: { language?: "zpl" | "tspl"; dpi?: 203 | 300 },
  ): Promise<string>;
};

const JOB_ID_SEGMENT = /^(\/api\/jobs\/)([^/]+)/;
const STATIC_JOB_SEGMENTS = new Set(["technicians"]);

function safeDecode(value: string) {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

function withNormalizedJobIds(transport: EndpointTransport): EndpointTransport {
  return (request) =>
    transport({
      ...request,
      path: request.path.replace(JOB_ID_SEGMENT, (match, prefix, segment) =>
        STATIC_JOB_SEGMENTS.has(segment)
          ? match
          : `${prefix}${apiRouteParam(safeDecode(segment))}`,
      ),
    });
}

export function createJobsApi(
  transport: EndpointTransport,
  options: ResponseValidationOptions = {},
): JobsApi {
  const client = endpointClient(
    jobEndpoints,
    withNormalizedJobIds(transport),
    options,
  );

  return {
    ...client,
    async getLabelCommands(jobId, labelOptions) {
      const query = new URLSearchParams();
      if (labelOptions?.language) query.set("lang", labelOptions.language);
      if (labelOptions?.dpi) query.set("dpi", String(labelOptions.dpi));
      const response = await transport({
        method: "GET",
        path: `/api/jobs/${apiRouteParam(jobId)}/label-commands`,
        query,
        body: undefined,
      });
      if (!response.ok) {
        throw new CalibraApiError(
          await readApiError(
            response,
            uiText("Falha ao gerar comandos da etiqueta"),
          ),
          response.status,
          null,
        );
      }
      return response.text();
    },
  };
}
