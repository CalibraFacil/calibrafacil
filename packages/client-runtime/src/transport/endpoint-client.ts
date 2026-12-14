import {
  buildEndpointRequest,
  endpointLabel,
  validateResponsePayload,
  type EndpointClientInput,
  type EndpointDef,
  type EndpointGroup,
  type EndpointRequest,
  type EndpointResponse,
  type ResponseValidationOptions,
} from "@calibra-facil/contracts";

import { createCloudHeaders, type CreateCloudApiClientOptions } from "./cloud";
import {
  createDesktopHeaders,
  type CreateDesktopApiClientOptions,
} from "./desktop";
import { fetchOrNetworkError } from "./errors";
import { readJsonResponse } from "./response";

export type EndpointTransport = (request: EndpointRequest) => Promise<Response>;

type EndpointArgs<TDef extends EndpointDef> =
  Record<never, never> extends EndpointClientInput<TDef>
    ? [input?: EndpointClientInput<TDef>]
    : [input: EndpointClientInput<TDef>];

type EndpointMethodOf<TDef extends EndpointDef> = (
  ...args: EndpointArgs<TDef>
) => Promise<EndpointResponse<TDef>>;

export type EndpointClient<TGroup extends EndpointGroup> = {
  [Name in keyof TGroup]: EndpointMethodOf<TGroup[Name]>;
};

export function endpointClient<const TGroup extends EndpointGroup>(
  group: TGroup,
  transport: EndpointTransport,
  options: ResponseValidationOptions = {},
): EndpointClient<TGroup> {
  const methods: Record<string, (input?: unknown) => Promise<unknown>> = {};
  for (const [name, def] of Object.entries(group)) {
    methods[name] = (input) => callEndpoint(def, transport, options, input);
  }
  return asEndpointClient<TGroup>(methods);
}

export type EndpointClients<TGroups extends Record<string, EndpointGroup>> = {
  [Namespace in keyof TGroups]: EndpointClient<TGroups[Namespace]>;
};

export function endpointClients<
  const TGroups extends Record<string, EndpointGroup>,
>(
  groups: TGroups,
  transport: EndpointTransport,
  options: ResponseValidationOptions = {},
): EndpointClients<TGroups> {
  const clients: Record<string, unknown> = {};
  for (const [namespace, group] of Object.entries(groups)) {
    clients[namespace] = endpointClient(group, transport, options);
  }
  return asEndpointClients<TGroups>(clients);
}

async function callEndpoint(
  def: EndpointDef,
  transport: EndpointTransport,
  options: ResponseValidationOptions,
  input: unknown,
) {
  const response = await transport(buildEndpointRequest(def, input));
  const payload =
    response.status === 204
      ? undefined
      : await readJsonResponse(response, def.failure);
  return validateResponsePayload(
    def.response,
    payload,
    endpointLabel(def),
    options,
  );
}

function asEndpointClient<TGroup extends EndpointGroup>(
  methods: Record<string, (input?: unknown) => Promise<unknown>>,
): EndpointClient<TGroup> {
  // oxlint-disable-next-line typescript/consistent-type-assertions
  return methods as EndpointClient<TGroup>;
}

function asEndpointClients<TGroups extends Record<string, EndpointGroup>>(
  clients: Record<string, unknown>,
): EndpointClients<TGroups> {
  // oxlint-disable-next-line typescript/consistent-type-assertions
  return clients as EndpointClients<TGroups>;
}

function withQuery(url: string, query: URLSearchParams) {
  const queryString = query.toString();
  return queryString ? `${url}?${queryString}` : url;
}

function jsonBodyInit(body: unknown) {
  return body === undefined
    ? { body: undefined, contentType: undefined }
    : { body: JSON.stringify(body), contentType: "application/json" };
}

export function createCloudEndpointTransport(
  options: CreateCloudApiClientOptions,
): EndpointTransport {
  const fetchImpl = options.fetch ?? fetch;
  const baseUrl = trimTrailingSlashes(options.baseUrl);

  return async (request) => {
    const headers = createCloudHeaders(options.activeUnitProvider);
    const { body, contentType } = jsonBodyInit(request.body);
    if (contentType) headers.set("Content-Type", contentType);

    return fetchOrNetworkError(() =>
      fetchImpl(withQuery(`${baseUrl}${request.path}`, request.query), {
        body: request.method === "GET" ? undefined : body,
        method: request.method,
        credentials: "include",
        headers,
      }),
    );
  };
}

export function createDesktopEndpointTransport(
  options: CreateDesktopApiClientOptions,
): EndpointTransport {
  const fetchImpl = options.fetch ?? fetch;

  return async (request) => {
    const url = new URL(request.path, options.baseUrl);
    request.query.forEach((value, key) => url.searchParams.set(key, value));
    const { body, contentType } = jsonBodyInit(request.body);
    const headers = await createDesktopHeaders(options.tokenProvider);
    if (contentType) headers.set("Content-Type", contentType);

    return fetchImpl(url, {
      method: request.method,
      credentials: "include",
      headers,
      body: request.method === "GET" ? undefined : body,
    });
  };
}

function trimTrailingSlashes(url: string): string {
  let end = url.length;
  while (end > 0 && url[end - 1] === "/") end -= 1;
  return url.slice(0, end);
}
