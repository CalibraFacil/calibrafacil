import {
  buildEndpointRequest,
  endpointLabel,
  endpointRequestUrl,
  requestTarget,
  type EndpointClientInput,
  type EndpointDef,
  type EndpointGroup,
  type EndpointResponse,
} from "@calibra-facil/contracts/endpoint-client";

import { fetchPortalJson, getApiBaseUrl, jsonInit } from "./api-fetch";

type PortalCallOptions = {
  serverErrorMessage?: boolean;
};

type PortalCallArgs<TDef extends EndpointDef> =
  Record<never, never> extends EndpointClientInput<TDef>
    ? [input?: EndpointClientInput<TDef>, options?: PortalCallOptions]
    : [input: EndpointClientInput<TDef>, options?: PortalCallOptions];

type PortalMethod<TDef extends EndpointDef> = (
  ...args: PortalCallArgs<TDef>
) => Promise<EndpointResponse<TDef>>;

type PortalClient<TGroup extends EndpointGroup> = {
  [Name in keyof TGroup]: PortalMethod<TGroup[Name]>;
};

async function callPortalEndpoint(
  def: EndpointDef,
  input: unknown,
  options: PortalCallOptions | undefined,
) {
  const request = buildEndpointRequest(def, input);
  return fetchPortalJson(requestTarget(request), def.response, {
    errorMessage: def.failure,
    serverErrorMessage: options?.serverErrorMessage,
    contractLabel: endpointLabel(def),
    init:
      request.method === "GET"
        ? undefined
        : jsonInit(request.method, request.body),
  });
}

export function createPortalClient<const TGroup extends EndpointGroup>(
  group: TGroup,
): PortalClient<TGroup> {
  const methods: Record<string, unknown> = {};
  for (const [name, def] of Object.entries(group)) {
    methods[name] = (input?: unknown, options?: PortalCallOptions) =>
      callPortalEndpoint(def, input, options);
  }
  return asPortalClient<TGroup>(methods);
}

function asPortalClient<TGroup extends EndpointGroup>(
  methods: Record<string, unknown>,
): PortalClient<TGroup> {
  // oxlint-disable-next-line typescript/consistent-type-assertions
  return methods as PortalClient<TGroup>;
}

export function portalEndpointUrl<TDef extends EndpointDef>(
  def: TDef,
  input: EndpointClientInput<TDef>,
): string {
  return `${getApiBaseUrl()}${endpointRequestUrl(def, input)}`;
}
