import {
  labSetupEndpoints,
  labSetupMetadataSchema,
  type LabSetupMetadata,
  type EndpointClientInput,
  type ResponseValidationOptions,
} from "@calibra-facil/contracts";

import { CalibraApiError } from "../transport/errors";
import {
  endpointClient,
  type EndpointClient,
  type EndpointTransport,
} from "../transport/endpoint-client";

export type LabSetupApi = Omit<
  EndpointClient<typeof labSetupEndpoints>,
  "get"
> & {
  get(
    input: EndpointClientInput<typeof labSetupEndpoints.get>,
  ): Promise<LabSetupMetadata>;
};

export function createLabSetupApi(
  transport: EndpointTransport,
  options: ResponseValidationOptions,
): LabSetupApi {
  const client = endpointClient(labSetupEndpoints, transport, options);

  return {
    ...client,
    async get(input) {
      try {
        return await client.get(input);
      } catch (error) {
        if (error instanceof CalibraApiError) {
          const refused = labSetupMetadataSchema.safeParse(error.payload);
          if (refused.success) return refused.data;
        }
        throw error;
      }
    },
  };
}
