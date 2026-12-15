import {
  checkOutboundUrl,
  readOutboundPolicy,
} from "@calibra-facil/shared/outbound-policy";
import { safeOutboundFetch } from "@calibra-facil/shared/safe-outbound-fetch";

import type { TrustListFetcher } from "./eu-trust-list/fetch.js";

export interface TimestampTransport {
  post(
    url: string,
    request: Uint8Array,
    headers: Record<string, string>,
  ): Promise<Uint8Array>;
}

export interface OcspTransport {
  post(url: string, request: Uint8Array): Promise<Uint8Array | null>;
}

const TSA_TIMEOUT_MS = 15_000;
const TSA_MAX_BYTES = 256 * 1024;
const OCSP_TIMEOUT_MS = 6_000;
const OCSP_MAX_BYTES = 256 * 1024;
const TRUST_LIST_TIMEOUT_MS = 120_000;
const TRUST_LIST_MAX_BYTES = 64 * 1024 * 1024;
const TRUST_LIST_USER_AGENT = "Mozilla/5.0 (compatible; trust-list-reader)";

function outboundPolicy() {
  return { ...readOutboundPolicy(), allowInsecureHttp: true };
}

export function checkTimestampAuthorityUrl(
  url: string,
): { ok: true } | { ok: false; reason: string } {
  const check = checkOutboundUrl(url.trim(), outboundPolicy());
  return check.ok ? { ok: true } : { ok: false, reason: check.reason };
}

export function createHttpTimestampTransport(
  options: { timeoutMs?: number } = {},
): TimestampTransport {
  return {
    async post(url, request, headers) {
      const response = await safeOutboundFetch(
        url,
        {
          method: "POST",
          headers: {
            ...headers,
            "Content-Type": "application/timestamp-query",
            Accept: "application/timestamp-reply",
          },
          body: request,
        },
        {
          policy: outboundPolicy(),
          timeoutMs: options.timeoutMs ?? TSA_TIMEOUT_MS,
          maxResponseBytes: TSA_MAX_BYTES,
          maxRedirects: 2,
        },
      );
      if (!response.ok) {
        throw new Error(
          `the timestamp authority answered HTTP ${response.status}`,
        );
      }
      return new Uint8Array(await response.arrayBuffer());
    },
  };
}

export function createHttpOcspTransport(): OcspTransport {
  return {
    async post(url, request) {
      try {
        const response = await safeOutboundFetch(
          url,
          {
            method: "POST",
            headers: {
              "Content-Type": "application/ocsp-request",
              Accept: "application/ocsp-response",
            },
            body: request,
          },
          {
            policy: outboundPolicy(),
            timeoutMs: OCSP_TIMEOUT_MS,
            maxResponseBytes: OCSP_MAX_BYTES,
            maxRedirects: 2,
          },
        );
        if (!response.ok) return null;
        const body = new Uint8Array(await response.arrayBuffer());
        return body.byteLength > 0 ? body : null;
      } catch {
        return null;
      }
    },
  };
}

export function createHttpsTrustListFetcher(): TrustListFetcher {
  return {
    async fetchXml(url, options = {}) {
      const response = await safeOutboundFetch(
        url,
        {
          method: "GET",
          headers: { Accept: "*/*", "User-Agent": TRUST_LIST_USER_AGENT },
        },
        {
          policy: outboundPolicy(),
          timeoutMs: options.timeoutMs ?? TRUST_LIST_TIMEOUT_MS,
          maxResponseBytes: TRUST_LIST_MAX_BYTES,
          maxRedirects: 3,
        },
      );
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      return response.text();
    },
  };
}
