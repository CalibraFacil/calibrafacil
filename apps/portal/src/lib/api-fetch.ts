import {
  validateResponsePayload,
  type ResponseValidationMode,
  type ResponseValidationOptions,
} from "@calibra-facil/contracts/endpoint-client";
import type { z } from "zod";

import { resolveApiBaseUrl } from "@calibra-facil/shared/api-base-url";

function defaultResponseValidation(): ResponseValidationMode {
  return import.meta.env.PROD ? "warn" : "strict";
}

export class PortalApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly body: unknown,
  ) {
    super(message);
    this.name = "PortalApiError";
  }
}

export function isPortalNotFound(error: unknown): boolean {
  return (
    error instanceof PortalApiError &&
    (error.status === 404 || error.status === 400)
  );
}

export function retryUnlessClientError(
  failureCount: number,
  error: unknown,
): boolean {
  if (
    error instanceof PortalApiError &&
    error.status >= 400 &&
    error.status < 500
  ) {
    return false;
  }
  return failureCount < 3;
}

type RequestOptions = {
  init?: Omit<RequestInit, "credentials">;
  credentials?: "include" | "omit";
};

type FetchPortalJsonOptions = ResponseValidationOptions &
  RequestOptions & {
    contractLabel?: string;
    errorMessage: string;
    serverErrorMessage?: boolean;
  };

export function getApiBaseUrl(): string {
  return resolveApiBaseUrl({
    configuredUrl: import.meta.env.VITE_API_URL,
    fallbackUrl: "http://localhost:3000",
  });
}

function apiUrl(path: string): string {
  return `${getApiBaseUrl()}${path}`;
}

async function readBody(response: Response): Promise<unknown> {
  return response.json().catch(() => null);
}

function serverMessage(body: unknown): string | null {
  if (body === null || typeof body !== "object") return null;
  for (const key of ["error", "message"]) {
    const value = Reflect.get(body, key);
    if (typeof value === "string" && value !== "") return value;
  }
  return null;
}

export function fetchPortalResponse(
  path: string,
  { init, credentials = "include" }: RequestOptions = {},
): Promise<Response> {
  return fetch(apiUrl(path), { ...init, credentials });
}

async function readPortalJson<TSchema extends z.ZodType>(
  response: Response,
  schema: TSchema,
  endpoint: string,
  options: ResponseValidationOptions = {},
): Promise<z.output<TSchema>> {
  const payload: unknown = await response.json();
  return validateResponsePayload(schema, payload, endpoint, {
    responseValidation:
      options.responseValidation ?? defaultResponseValidation(),
    onResponseContractViolation: options.onResponseContractViolation,
  });
}

export async function readPortalJsonResult<TSchema extends z.ZodType>(
  response: Response,
  schema: TSchema,
): Promise<
  { success: true; data: z.output<TSchema> } | { success: false; error: Error }
> {
  const payload = await readBody(response);
  const parsed = schema.safeParse(payload);
  return parsed.success
    ? { success: true, data: parsed.data }
    : { success: false, error: parsed.error };
}

async function throwPortalApiError(
  response: Response,
  errorMessage: string,
  serverErrorMessage = false,
): Promise<never> {
  const body = await readBody(response);
  const message =
    (serverErrorMessage ? serverMessage(body) : null) ?? errorMessage;
  throw new PortalApiError(message, response.status, body);
}

export async function fetchPortalJson<TSchema extends z.ZodType>(
  path: string,
  schema: TSchema,
  {
    errorMessage,
    serverErrorMessage,
    contractLabel,
    init,
    credentials,
    responseValidation,
    onResponseContractViolation,
  }: FetchPortalJsonOptions,
): Promise<z.output<TSchema>> {
  const response = await fetchPortalResponse(path, { init, credentials });
  if (!response.ok) {
    return throwPortalApiError(response, errorMessage, serverErrorMessage);
  }
  return readPortalJson(
    response,
    schema,
    contractLabel ?? `${init?.method ?? "GET"} ${path.split("?")[0]}`,
    { responseValidation, onResponseContractViolation },
  );
}

export function jsonInit(
  method: "POST" | "PUT" | "PATCH" | "DELETE",
  body?: unknown,
): RequestInit {
  return body === undefined
    ? { method }
    : {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      };
}

export async function fetchExternalJson<TSchema extends z.ZodType>(
  url: string,
  schema: TSchema,
): Promise<z.output<TSchema> | null> {
  try {
    const response = await fetch(url, { credentials: "omit" });
    if (!response.ok) return null;
    const result = await readPortalJsonResult(response, schema);
    return result.success ? result.data : null;
  } catch {
    return null;
  }
}
