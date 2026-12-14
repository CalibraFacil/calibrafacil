import { isRecord } from "@calibra-facil/shared/record";

import type { EndpointDef } from "./define";

export type EndpointRequest = {
  method: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
  path: string;
  query: URLSearchParams;
  body: unknown;
};

export function buildEndpointRequest(
  def: Pick<EndpointDef, "method" | "path">,
  input: unknown,
): EndpointRequest {
  const record = isRecord(input) ? input : {};
  const params = isRecord(record.params) ? record.params : {};
  const query = isRecord(record.query) ? record.query : {};
  return {
    method: methodOf(def),
    path: fillPath(def.path, params),
    query: toSearchParams(query),
    body: record.body,
  };
}

export function requestTarget({ path, query }: EndpointRequest): string {
  const queryString = query.toString();
  return queryString ? `${path}?${queryString}` : path;
}

export function endpointRequestUrl(
  def: Pick<EndpointDef, "method" | "path">,
  input: unknown,
): string {
  return requestTarget(buildEndpointRequest(def, input));
}

function methodOf(def: Pick<EndpointDef, "method">): EndpointRequest["method"] {
  switch (def.method) {
    case "get":
      return "GET";
    case "post":
      return "POST";
    case "put":
      return "PUT";
    case "patch":
      return "PATCH";
    case "delete":
      return "DELETE";
  }
}

function fillPath(path: string, params: Record<string, unknown>) {
  return path.replace(/:([A-Za-z0-9_]+)/g, (_match, name: string) => {
    const value = params[name];
    if (typeof value !== "string" && typeof value !== "number") {
      throw new Error(`Missing path parameter "${name}" for ${path}`);
    }
    return encodeURIComponent(String(value));
  });
}

function toSearchParams(query: Record<string, unknown>) {
  const searchParams = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) {
    if (value === undefined || value === null) continue;
    searchParams.set(key, String(value));
  }
  return searchParams;
}
