import {
  accreditationEndpoints,
  endpointLabel,
  validateResponsePayload,
  type LaboratoryAccreditation,
  type ResponseValidationOptions,
} from "@calibra-facil/contracts";

import type { CreateCloudApiClientOptions } from "../transport/cloud";
import { createCloudHeaders } from "../transport/cloud";
import {
  endpointClient,
  type EndpointClient,
  type EndpointTransport,
} from "../transport/endpoint-client";
import { appendNamedBlob } from "../transport/form-data";
import { networkSafeFetch } from "../transport/errors";
import { readJsonResponse } from "../transport/response";

export type AccreditationsApi = Omit<
  EndpointClient<typeof accreditationEndpoints>,
  "uploadMark"
> & {
  uploadMark(input: {
    id: number;
    slot: "mark" | "combined";
    file: Blob;
    fileName?: string;
  }): Promise<LaboratoryAccreditation>;
};

export function createAccreditationsApi(
  transport: EndpointTransport,
  options: CreateCloudApiClientOptions & ResponseValidationOptions,
): AccreditationsApi {
  const { uploadMark: _jsonUpload, ...client } = endpointClient(
    accreditationEndpoints,
    transport,
    options,
  );

  return {
    ...client,
    async uploadMark(input) {
      const formData = new FormData();
      appendNamedBlob(formData, "image", input.file, input.fileName);
      const response = await networkSafeFetch(options.fetch ?? fetch)(
        new URL(
          `/api/organization/accreditations/${encodeURIComponent(String(input.id))}/marks/${input.slot}`,
          options.baseUrl,
        ),
        {
          method: "POST",
          credentials: "include",
          headers: createCloudHeaders(options.activeUnitProvider),
          body: formData,
        },
      );
      const def = accreditationEndpoints.uploadMark;
      return validateResponsePayload(
        def.response,
        await readJsonResponse(response, def.failure),
        endpointLabel(def),
        options,
      );
    },
  };
}
