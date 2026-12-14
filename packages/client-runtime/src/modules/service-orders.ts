import {
  serviceOrderEndpoints,
  type EndpointClientInput,
  type ResponseValidationOptions,
  type ServiceOrderDetail,
} from "@calibra-facil/contracts";

import {
  endpointClient,
  type EndpointClient,
  type EndpointTransport,
} from "../transport/endpoint-client";

export type ServiceOrdersApi = Omit<
  EndpointClient<typeof serviceOrderEndpoints>,
  "get" | "getByPublicId"
> & {
  get(
    input: EndpointClientInput<typeof serviceOrderEndpoints.get>,
  ): Promise<ServiceOrderDetail>;
  getByPublicId(
    input: EndpointClientInput<typeof serviceOrderEndpoints.getByPublicId>,
  ): Promise<ServiceOrderDetail>;
};

export function createServiceOrdersApi(
  transport: EndpointTransport,
  options: ResponseValidationOptions,
): ServiceOrdersApi {
  const client = endpointClient(serviceOrderEndpoints, transport, options);

  return {
    ...client,
    async get(input) {
      return (await client.get(input)).data;
    },
    async getByPublicId(input) {
      return (await client.getByPublicId(input)).data;
    },
  };
}
