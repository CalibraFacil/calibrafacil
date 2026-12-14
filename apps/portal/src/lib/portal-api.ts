import {
  buildEndpointRequest,
  endpointLabel,
  endpointRequestUrl,
  requestTarget,
  type EndpointClientInput,
  type EndpointDef,
  type EndpointGroup,
  type EndpointResponse,
  PORTAL_ENDPOINT_GROUPS,
} from "@calibra-facil/contracts/portal-client";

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

type PortalClients<TGroups extends Record<string, EndpointGroup>> = {
  [Namespace in keyof TGroups]: PortalClient<TGroups[Namespace]>;
};

function createPortalClients<
  const TGroups extends Record<string, EndpointGroup>,
>(groups: TGroups): PortalClients<TGroups> {
  const clients: Record<string, Record<string, unknown>> = {};
  for (const [namespace, group] of Object.entries(groups)) {
    const methods: Record<string, unknown> = {};
    for (const [name, def] of Object.entries(group)) {
      methods[name] = (input?: unknown, options?: PortalCallOptions) =>
        callPortalEndpoint(def, input, options);
    }
    clients[namespace] = methods;
  }
  return asPortalClients<TGroups>(clients);
}

function asPortalClients<TGroups extends Record<string, EndpointGroup>>(
  clients: Record<string, Record<string, unknown>>,
): PortalClients<TGroups> {
  // oxlint-disable-next-line typescript/consistent-type-assertions
  return clients as PortalClients<TGroups>;
}

export const portalApi = createPortalClients(PORTAL_ENDPOINT_GROUPS);

export function portalEndpointUrl<TDef extends EndpointDef>(
  def: TDef,
  input: EndpointClientInput<TDef>,
): string {
  return `${getApiBaseUrl()}${endpointRequestUrl(def, input)}`;
}
