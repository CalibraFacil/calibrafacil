import {
  environmentalLimitEndpoints,
  type ResponseValidationOptions,
} from "@calibra-facil/contracts";

import {
  endpointClient,
  type EndpointClient,
  type EndpointTransport,
} from "../transport/endpoint-client";
import { CalibraApiError } from "../transport/errors";

export type EnvironmentalLimitsApi = EndpointClient<
  typeof environmentalLimitEndpoints
>;

export function createEnvironmentalLimitsApi(
  transport: EndpointTransport,
  options: ResponseValidationOptions,
): EnvironmentalLimitsApi {
  const client = endpointClient(
    environmentalLimitEndpoints,
    transport,
    options,
  );

  return {
    ...client,
    async effective(input) {
      try {
        return await client.effective(input);
      } catch (error) {
        if (error instanceof CalibraApiError) {
          return { limits: null, source: null };
        }
        throw error;
      }
    },
  };
}
