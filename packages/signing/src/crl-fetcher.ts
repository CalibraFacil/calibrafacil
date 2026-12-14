import { readOutboundPolicy } from "@calibra-facil/shared/outbound-policy";
import { safeOutboundFetch } from "@calibra-facil/shared/safe-outbound-fetch";

const DEFAULT_TIMEOUT_MS = 4_000;
const DEFAULT_MAX_BYTES = 2 * 1024 * 1024;
const DEFAULT_CACHE_TTL_MS = 30 * 60 * 1000;
const MAX_CACHE_ENTRIES = 64;

interface CacheEntry {
  bytes: Uint8Array;
  expiresAt: number;
}

const cache = new Map<string, CacheEntry>();

export interface CrlFetcherOptions {
  timeoutMs?: number;
  maxBytes?: number;
  cacheTtlMs?: number;
}

export function createCrlFetcher(
  options: CrlFetcherOptions = {},
): (url: string) => Promise<Uint8Array | null> {
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const maxBytes = options.maxBytes ?? DEFAULT_MAX_BYTES;
  const cacheTtlMs = options.cacheTtlMs ?? DEFAULT_CACHE_TTL_MS;

  return async (url: string): Promise<Uint8Array | null> => {
    const now = Date.now();
    const cached = cache.get(url);
    if (cached && cached.expiresAt > now) {
      return cached.bytes;
    }

    try {
      const response = await safeOutboundFetch(
        url,
        {},
        {
          policy: { ...readOutboundPolicy(), allowInsecureHttp: true },
          timeoutMs,
          maxResponseBytes: maxBytes,
          maxRedirects: 3,
        },
      );
      if (!response.ok) return null;

      const body = new Uint8Array(await response.arrayBuffer());
      if (body.byteLength === 0) return null;

      if (cache.size >= MAX_CACHE_ENTRIES) cache.clear();
      cache.set(url, { bytes: body, expiresAt: now + cacheTtlMs });
      return body;
    } catch {
      return null;
    }
  };
}
