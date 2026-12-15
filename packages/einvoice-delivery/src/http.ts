import { isRecord } from "@calibra-facil/shared/record";
import type { EInvoiceDeliveryErrorCode } from "@calibra-facil/shared/einvoice-delivery";
import { DeliveryError, type DeliveryFetch } from "./types";

export const DELIVERY_USER_AGENT = "einvoice-delivery-client/1.0";

export type ProviderErrorReading = {
  providerCode: string | null;
  message: string | null;
};

export type ProviderResponse = {
  status: number;
  headers: Headers;
  text: string;
  json: unknown;
};

function parseJson(text: string): unknown {
  if (!text.trim()) return null;
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

export function codeForStatus(status: number): EInvoiceDeliveryErrorCode {
  if (status === 401 || status === 403) return "credentials_rejected";
  if (status === 404) return "not_found";
  if (status === 429) return "rate_limited";
  if (status >= 500) return "provider_unavailable";
  if (status >= 400) return "document_rejected";
  return "unknown";
}

export async function providerRequest(
  fetcher: DeliveryFetch,
  url: string,
  init: RequestInit,
  readError: (json: unknown, text: string) => ProviderErrorReading,
  options: { allow?: readonly number[] } = {},
): Promise<ProviderResponse> {
  const headers = new Headers(init.headers);
  headers.set("user-agent", DELIVERY_USER_AGENT);
  if (!headers.has("accept")) headers.set("accept", "application/json");
  let response: Response;
  try {
    response = await fetcher(url, { ...init, headers });
  } catch (error) {
    throw new DeliveryError({
      code: "network",
      message: error instanceof Error ? error.message : String(error),
    });
  }
  const text = await response.text();
  const json = parseJson(text);
  if (response.ok || options.allow?.includes(response.status)) {
    return { status: response.status, headers: response.headers, text, json };
  }
  const reading = readError(json, text);
  throw new DeliveryError({
    code: codeForStatus(response.status),
    providerCode: reading.providerCode ?? `HTTP ${response.status}`,
    message: (reading.message ?? text.slice(0, 500)) || response.statusText,
    httpStatus: response.status,
  });
}

export function stringField(value: unknown, key: string): string | null {
  if (!isRecord(value)) return null;
  const field = value[key];
  if (typeof field === "string" && field.trim()) return field.trim();
  if (typeof field === "number" && Number.isFinite(field)) return String(field);
  return null;
}

export function recordField(
  value: unknown,
  key: string,
): Record<string, unknown> | null {
  if (!isRecord(value)) return null;
  const field = value[key];
  return isRecord(field) ? field : null;
}

export function arrayField(value: unknown, key: string): unknown[] {
  if (!isRecord(value)) return [];
  const field = value[key];
  return Array.isArray(field) ? field : [];
}

export function dateField(value: unknown, key: string): Date | null {
  const raw = stringField(value, key);
  if (!raw) return null;
  const parsed = new Date(raw);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

const encoder = new TextEncoder();

export type MultipartPart =
  | { name: string; contentType: string; value: string }
  | {
      name: string;
      contentType: string;
      fileName: string;
      value: string | Uint8Array;
    };

function concat(chunks: readonly Uint8Array[]): Uint8Array<ArrayBuffer> {
  const size = chunks.reduce((sum, chunk) => sum + chunk.byteLength, 0);
  const out = new Uint8Array(new ArrayBuffer(size));
  let offset = 0;
  for (const chunk of chunks) {
    out.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return out;
}

function quoted(value: string): string {
  return value.replace(/["\\\r\n]/g, "_");
}

export function multipartBody(
  parts: readonly MultipartPart[],
  boundary: string,
): { body: Uint8Array<ArrayBuffer>; contentType: string } {
  const chunks: Uint8Array[] = [];
  for (const part of parts) {
    const disposition =
      "fileName" in part
        ? `form-data; name="${quoted(part.name)}"; filename="${quoted(part.fileName)}"`
        : `form-data; name="${quoted(part.name)}"`;
    chunks.push(
      encoder.encode(
        `--${boundary}\r\nContent-Disposition: ${disposition}\r\nContent-Type: ${part.contentType}\r\n\r\n`,
      ),
    );
    chunks.push(
      typeof part.value === "string" ? encoder.encode(part.value) : part.value,
    );
    chunks.push(encoder.encode("\r\n"));
  }
  chunks.push(encoder.encode(`--${boundary}--\r\n`));
  return {
    body: concat(chunks),
    contentType: `multipart/form-data; boundary=${boundary}`,
  };
}

export function payloadBytes(payload: string, syntax: string): Uint8Array {
  if (syntax === "factur-x") {
    return Uint8Array.from(Buffer.from(payload, "base64"));
  }
  return encoder.encode(payload);
}

export function trimSlash(url: string): string {
  let end = url.length;
  while (end > 0 && url[end - 1] === "/") end -= 1;
  return url.slice(0, end);
}

export function requireSecret(secret: string | null): string {
  if (!secret) {
    throw new DeliveryError({
      code: "configuration",
      message: "The connection has no stored credential.",
    });
  }
  return secret;
}
