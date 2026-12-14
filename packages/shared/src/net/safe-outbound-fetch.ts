import { lookup } from "node:dns/promises";
import http from "node:http";
import https from "node:https";
import { isIP } from "node:net";
import { readRuntimeConfig } from "@calibra-facil/config";
import {
  checkOutboundUrl,
  judgeOutboundAddress,
  normalizeHostname,
  readOutboundPolicy,
  type OutboundPolicy,
} from "./outbound-policy";

export type OutboundFailureCode =
  | "invalid_url"
  | "blocked_address"
  | "dns_failed"
  | "timeout"
  | "response_too_large"
  | "too_many_redirects"
  | "network";

export class OutboundRequestError extends Error {
  readonly code: OutboundFailureCode;

  constructor(code: OutboundFailureCode, message: string, cause?: unknown) {
    super(message, cause === undefined ? undefined : { cause });
    this.name = "OutboundRequestError";
    this.code = code;
  }
}

export interface ResolvedAddress {
  readonly address: string;
  readonly family: 4 | 6;
}

export type HostResolver = (
  hostname: string,
) => Promise<readonly ResolvedAddress[]>;

export interface RawOutboundResponse {
  readonly status: number;
  readonly statusText: string;
  readonly headers: Headers;
  readonly body: Uint8Array<ArrayBuffer>;
}

export interface PinnedRequest {
  readonly url: URL;
  readonly address: ResolvedAddress;
  readonly method: string;
  readonly headers: Readonly<Record<string, string>>;
  readonly body: Uint8Array | undefined;
  readonly maxResponseBytes: number;
  readonly onOversize: "throw" | "truncate";
  readonly connectTimeoutMs: number;
  readonly signal: AbortSignal;
}

export type PinnedTransport = (
  request: PinnedRequest,
) => Promise<RawOutboundResponse>;

export interface SafeOutboundOptions {
  readonly policy?: OutboundPolicy;
  readonly timeoutMs?: number;
  readonly connectTimeoutMs?: number;
  readonly maxResponseBytes?: number;
  readonly onOversize?: "throw" | "truncate";
  readonly maxRedirects?: number;
  readonly signal?: AbortSignal;
  readonly resolver?: HostResolver;
  readonly transport?: PinnedTransport;
}

let testOverrides: {
  readonly resolver?: HostResolver;
  readonly transport?: PinnedTransport;
} | null = null;

export function setOutboundTestOverrides(
  overrides: {
    readonly resolver?: HostResolver;
    readonly transport?: PinnedTransport;
  } | null,
): void {
  if (overrides !== null && readRuntimeConfig().isProduction) {
    throw new Error("setOutboundTestOverrides is not available in production");
  }
  testOverrides = overrides;
}

const DEFAULT_OUTBOUND_TIMEOUT_MS = 10_000;
const DEFAULT_OUTBOUND_CONNECT_TIMEOUT_MS = 5_000;
const DEFAULT_OUTBOUND_MAX_RESPONSE_BYTES = 64 * 1024;

export type SafeOutboundInit = {
  method?: string;
  headers?: HeadersInit;
  body?: string | Uint8Array | ArrayBuffer | URLSearchParams | null;
};

const REDIRECT_STATUSES = new Set([301, 302, 303, 307, 308]);
const NULL_BODY_STATUSES = new Set([101, 204, 205, 304]);
const HOP_BY_HOP_HEADERS = new Set([
  "host",
  "connection",
  "content-length",
  "transfer-encoding",
  "keep-alive",
  "upgrade",
]);
const CROSS_ORIGIN_HEADERS = new Set([
  "accept",
  "accept-encoding",
  "accept-language",
  "content-type",
  "content-length",
  "user-agent",
]);

async function resolveHostAddresses(
  hostname: string,
): Promise<readonly ResolvedAddress[]> {
  const found = await lookup(hostname, { all: true, verbatim: true });
  return found.flatMap((entry) =>
    entry.family === 4 || entry.family === 6
      ? [{ address: entry.address, family: entry.family }]
      : [],
  );
}

function describe(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

function encodeBody(init: SafeOutboundInit): {
  bytes: Uint8Array | undefined;
  contentType: string | undefined;
} {
  const body = init.body;
  if (body === undefined || body === null) {
    return { bytes: undefined, contentType: undefined };
  }
  if (typeof body === "string") {
    return { bytes: new TextEncoder().encode(body), contentType: undefined };
  }
  if (body instanceof URLSearchParams) {
    return {
      bytes: new TextEncoder().encode(body.toString()),
      contentType: "application/x-www-form-urlencoded;charset=UTF-8",
    };
  }
  if (body instanceof ArrayBuffer) {
    return { bytes: new Uint8Array(body), contentType: undefined };
  }
  return { bytes: body, contentType: undefined };
}

function buildHeaders(
  init: SafeOutboundInit,
  contentType: string | undefined,
  bodyLength: number | undefined,
): Record<string, string> {
  const headers: Record<string, string> = {};
  for (const [name, value] of new Headers(init.headers).entries()) {
    if (!HOP_BY_HOP_HEADERS.has(name)) headers[name] = value;
  }
  headers["accept-encoding"] ??= "identity";
  headers["user-agent"] ??= "CalibraFacil/1.0";
  if (contentType !== undefined) headers["content-type"] ??= contentType;
  if (bodyLength !== undefined) headers["content-length"] = String(bodyLength);
  return headers;
}

function raceAbort<T>(promise: Promise<T>, signal: AbortSignal): Promise<T> {
  if (signal.aborted) return Promise.reject(signal.reason);
  return new Promise<T>((resolve, reject) => {
    const onAbort = () => reject(signal.reason);
    signal.addEventListener("abort", onAbort, { once: true });
    promise.then(
      (value) => {
        signal.removeEventListener("abort", onAbort);
        resolve(value);
      },
      (error: unknown) => {
        signal.removeEventListener("abort", onAbort);
        reject(error);
      },
    );
  });
}

const nodePinnedTransport: PinnedTransport = (request) =>
  new Promise<RawOutboundResponse>((resolve, reject) => {
    const { url, address } = request;
    const secure = url.protocol === "https:";
    const hostname = normalizeHostname(url.hostname);
    let connectTimer: ReturnType<typeof setTimeout> | undefined;
    let settled = false;

    const finish = (run: () => void) => {
      if (settled) return;
      settled = true;
      clearTimeout(connectTimer);
      request.signal.removeEventListener("abort", onAbort);
      run();
    };

    const clientRequest = (secure ? https : http).request({
      host: address.address,
      family: address.family,
      port: url.port === "" ? (secure ? 443 : 80) : Number(url.port),
      method: request.method,
      path: `${url.pathname}${url.search}`,
      headers: { ...request.headers, host: url.host },
      servername: secure && isIP(hostname) === 0 ? hostname : undefined,
      agent: false,
    });

    const fail = (error: unknown) => {
      finish(() => {
        clientRequest.destroy();
        reject(
          error instanceof OutboundRequestError
            ? error
            : new OutboundRequestError(
                "network",
                `Falha de conexão: ${describe(error)}`,
                error,
              ),
        );
      });
    };

    function onAbort() {
      fail(request.signal.reason);
    }
    request.signal.addEventListener("abort", onAbort, { once: true });

    clientRequest.on("socket", (socket) => {
      connectTimer = setTimeout(() => {
        fail(
          new OutboundRequestError(
            "timeout",
            "Tempo esgotado ao conectar com o destino",
          ),
        );
      }, request.connectTimeoutMs);
      const connected = () => clearTimeout(connectTimer);
      if (!socket.connecting) connected();
      else socket.once(secure ? "secureConnect" : "connect", connected);
    });
    clientRequest.on("error", fail);

    clientRequest.on("response", (response) => {
      clearTimeout(connectTimer);
      const chunks: Buffer[] = [];
      let received = 0;
      let truncated = false;

      const complete = () => {
        finish(() => {
          const headers = new Headers();
          for (
            let index = 0;
            index + 1 < response.rawHeaders.length;
            index += 2
          ) {
            try {
              headers.append(
                response.rawHeaders[index] ?? "",
                response.rawHeaders[index + 1] ?? "",
              );
            } catch {}
          }
          resolve({
            status: response.statusCode ?? 0,
            statusText: response.statusMessage ?? "",
            headers,
            body: truncated
              ? new Uint8Array(
                  Buffer.concat(chunks).subarray(0, request.maxResponseBytes),
                )
              : new Uint8Array(Buffer.concat(chunks)),
          });
        });
      };

      const declared = Number(response.headers["content-length"]);
      if (
        request.onOversize === "throw" &&
        Number.isFinite(declared) &&
        declared > request.maxResponseBytes
      ) {
        fail(tooLarge(request.maxResponseBytes));
        return;
      }

      response.on("data", (chunk: Buffer) => {
        if (settled) return;
        received += chunk.length;
        if (received <= request.maxResponseBytes) {
          chunks.push(chunk);
          return;
        }
        if (request.onOversize === "throw") {
          fail(tooLarge(request.maxResponseBytes));
          return;
        }
        chunks.push(chunk);
        truncated = true;
        complete();
        clientRequest.destroy();
      });
      response.on("end", complete);
      response.on("error", fail);
      response.on("aborted", () => {
        fail(new OutboundRequestError("network", "Resposta interrompida"));
      });
    });

    if (request.body !== undefined) clientRequest.write(request.body);
    clientRequest.end();
  });

const UNREACHABLE_MESSAGE = "Destino não permitido ou não encontrado";

function tooLarge(limit: number) {
  return new OutboundRequestError(
    "response_too_large",
    `Resposta maior que o limite de ${limit} bytes`,
  );
}

function timeoutError(timeoutMs: number) {
  return new OutboundRequestError(
    "timeout",
    `Tempo esgotado após ${timeoutMs} ms`,
  );
}

async function resolveAndJudge(
  url: URL,
  policy: OutboundPolicy,
  resolver: HostResolver,
  signal: AbortSignal,
): Promise<readonly ResolvedAddress[]> {
  const hostname = normalizeHostname(url.hostname);
  const literal = isIP(hostname);
  let addresses: readonly ResolvedAddress[];
  if (literal !== 0) {
    addresses = [{ address: hostname, family: literal === 4 ? 4 : 6 }];
  } else {
    try {
      addresses = await raceAbort(resolver(hostname), signal);
    } catch (error) {
      if (error instanceof OutboundRequestError || signal.aborted) throw error;
      throw new OutboundRequestError("dns_failed", UNREACHABLE_MESSAGE, error);
    }
    if (addresses.length === 0) {
      throw new OutboundRequestError("dns_failed", UNREACHABLE_MESSAGE);
    }
  }

  for (const entry of addresses) {
    const verdict = judgeOutboundAddress(policy, hostname, entry.address);
    if (!verdict.allowed) {
      console.warn(
        `[outbound] refused ${hostname}: resolves to a restricted address (${verdict.reason})`,
      );
      throw new OutboundRequestError("blocked_address", UNREACHABLE_MESSAGE);
    }
  }
  return addresses;
}

export async function safeOutboundFetch(
  input: string | URL,
  init: SafeOutboundInit = {},
  options: SafeOutboundOptions = {},
): Promise<Response> {
  const policy = options.policy ?? readOutboundPolicy();
  const timeoutMs = options.timeoutMs ?? DEFAULT_OUTBOUND_TIMEOUT_MS;
  const connectTimeoutMs =
    options.connectTimeoutMs ?? DEFAULT_OUTBOUND_CONNECT_TIMEOUT_MS;
  const maxResponseBytes =
    options.maxResponseBytes ?? DEFAULT_OUTBOUND_MAX_RESPONSE_BYTES;
  const maxRedirects = options.maxRedirects ?? 0;
  const resolver =
    options.resolver ?? testOverrides?.resolver ?? resolveHostAddresses;
  const transport =
    options.transport ?? testOverrides?.transport ?? nodePinnedTransport;

  const timeout = AbortSignal.timeout(timeoutMs);
  const signal = options.signal
    ? AbortSignal.any([timeout, options.signal])
    : timeout;

  let method = (init.method ?? "GET").toUpperCase();
  let encoded = encodeBody(init);
  let headers = buildHeaders(init, encoded.contentType, encoded.bytes?.length);
  let current: URL | null = null;
  const abortError = () =>
    options.signal?.aborted ? options.signal.reason : timeoutError(timeoutMs);

  for (let hop = 0; ; hop += 1) {
    const checked = checkOutboundUrl(current ?? input, policy);
    if (!checked.ok) {
      if (checked.code === "blocked_address") {
        console.warn(`[outbound] refused a URL: ${checked.detail}`);
        throw new OutboundRequestError("blocked_address", UNREACHABLE_MESSAGE);
      }
      throw new OutboundRequestError(checked.code, checked.reason);
    }
    const url = checked.url;
    current = url;

    let addresses: readonly ResolvedAddress[];
    try {
      // oxlint-disable-next-line eslint/no-await-in-loop
      addresses = await resolveAndJudge(url, policy, resolver, signal);
    } catch (error) {
      if (signal.aborted) throw abortError();
      throw error;
    }

    let raw: RawOutboundResponse | null = null;
    let lastError: unknown;
    for (const address of addresses) {
      try {
        // oxlint-disable-next-line eslint/no-await-in-loop
        raw = await transport({
          url,
          address,
          method,
          headers,
          body:
            method === "GET" || method === "HEAD" ? undefined : encoded.bytes,
          maxResponseBytes,
          onOversize: options.onOversize ?? "throw",
          connectTimeoutMs,
          signal,
        });
        break;
      } catch (error) {
        lastError = error;
        const retriable =
          error instanceof OutboundRequestError &&
          error.code === "network" &&
          !signal.aborted;
        if (!retriable) break;
      }
    }
    if (!raw) {
      if (signal.aborted) throw abortError();
      throw lastError instanceof OutboundRequestError
        ? lastError
        : new OutboundRequestError(
            "network",
            `Falha de conexão: ${describe(lastError)}`,
            lastError,
          );
    }

    const location = raw.headers.get("location");
    if (REDIRECT_STATUSES.has(raw.status) && location !== null) {
      if (maxRedirects === 0) return toResponse(raw, method);
      if (hop >= maxRedirects) {
        throw new OutboundRequestError(
          "too_many_redirects",
          `Mais de ${maxRedirects} redirecionamentos`,
        );
      }
      let next: URL;
      try {
        next = new URL(location, url);
      } catch {
        throw new OutboundRequestError(
          "invalid_url",
          "Redirecionamento para uma URL inválida",
        );
      }
      if (
        raw.status === 303 ||
        ((raw.status === 301 || raw.status === 302) && method === "POST")
      ) {
        method = method === "HEAD" ? "HEAD" : "GET";
        encoded = { bytes: undefined, contentType: undefined };
        headers = Object.fromEntries(
          Object.entries(headers).filter(
            ([name]) => name !== "content-type" && name !== "content-length",
          ),
        );
      }
      if (next.origin !== url.origin) {
        headers = Object.fromEntries(
          Object.entries(headers).filter(([name]) =>
            CROSS_ORIGIN_HEADERS.has(name),
          ),
        );
      }
      current = next;
      continue;
    }

    return toResponse(raw, method);
  }
}

function toResponse(raw: RawOutboundResponse, method: string): Response {
  const nullBody =
    method === "HEAD" ||
    NULL_BODY_STATUSES.has(raw.status) ||
    raw.body.length === 0;
  return new Response(nullBody ? null : raw.body, {
    status: raw.status,
    statusText: raw.statusText,
    headers: raw.headers,
  });
}

export type OutboundFetch = (
  input: string | URL,
  init?: RequestInit,
) => Promise<Response>;

export const REMOTE_API_OUTBOUND_OPTIONS = {
  timeoutMs: 30_000,
  maxResponseBytes: 8 * 1024 * 1024,
  maxRedirects: 3,
} as const satisfies SafeOutboundOptions;

export function createOutboundFetch(
  options: SafeOutboundOptions = {},
): OutboundFetch {
  return (input, init) => {
    const body = init?.body;
    if (
      body !== undefined &&
      body !== null &&
      typeof body !== "string" &&
      !(body instanceof Uint8Array) &&
      !(body instanceof ArrayBuffer) &&
      !(body instanceof URLSearchParams)
    ) {
      return Promise.reject(
        new TypeError("safeOutboundFetch: unsupported request body type"),
      );
    }
    return safeOutboundFetch(
      input,
      {
        method: init?.method,
        headers: init?.headers,
        body,
      },
      { signal: init?.signal ?? undefined, ...options },
    );
  };
}
