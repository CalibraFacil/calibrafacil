import type { LocalEnvironmentBootstrap } from '@calibra-facil/contracts'

export type LocalEndpointBridge = {
  getLocalEnvironmentBootstrap(): Promise<LocalEnvironmentBootstrap | null>
}

type LocalApiEndpoint = {
  baseUrl: string
  token: string | null
}

export type LocalApiEndpointResolver = {
  resolve(): Promise<LocalApiEndpoint>
  invalidate(): void
}

const DEFAULT_TTL_MS = 10_000

export function createLocalApiEndpointResolver({
  bridge,
  fallbackBaseUrl,
  ttlMs = DEFAULT_TTL_MS,
  now = () => Date.now(),
}: {
  bridge: LocalEndpointBridge | null | undefined
  fallbackBaseUrl: string
  ttlMs?: number
  now?: () => number
}): LocalApiEndpointResolver {
  let cached: { endpoint: LocalApiEndpoint; expiresAt: number } | null = null
  let inFlight: Promise<LocalApiEndpoint> | null = null

  function invalidate() {
    cached = null
  }

  async function load(): Promise<LocalApiEndpoint> {
    const fallback: LocalApiEndpoint = {
      baseUrl: fallbackBaseUrl,
      token: null,
    }

    if (!bridge) return fallback

    try {
      const bootstrap = await bridge.getLocalEnvironmentBootstrap()
      if (!bootstrap?.httpBaseUrl) return fallback

      const endpoint: LocalApiEndpoint = {
        baseUrl: bootstrap.httpBaseUrl,
        token: bootstrap.localApiToken ?? null,
      }
      cached = { endpoint, expiresAt: now() + ttlMs }

      return endpoint
    } catch {
      return fallback
    }
  }

  return {
    invalidate,
    async resolve() {
      if (cached && now() < cached.expiresAt) return cached.endpoint

      inFlight ??= load().finally(() => {
        inFlight = null
      })

      return inFlight
    },
  }
}

export function createDesktopLocalFetch({
  resolver,
  baseFetch = fetch,
}: {
  resolver: LocalApiEndpointResolver
  baseFetch?: typeof fetch
}): typeof fetch {
  return async (input, init) => {
    const endpoint = await resolver.resolve()
    const response = await baseFetch(
      rewriteOrigin(input, endpoint.baseUrl),
      init,
    )

    if (response.status !== 401) return response

    resolver.invalidate()
    const refreshed = await resolver.resolve()
    if (!refreshed.token) return response

    return baseFetch(rewriteOrigin(input, refreshed.baseUrl), {
      ...init,
      headers: withBearerToken(init?.headers, refreshed.token),
    })
  }
}

function withBearerToken(source: HeadersInit | undefined, token: string) {
  const headers = new Headers(source)
  headers.set('Authorization', `Bearer ${token}`)

  return headers
}

function rewriteOrigin(
  input: RequestInfo | URL,
  baseUrl: string,
): RequestInfo | URL {
  if (input instanceof Request) {
    return new Request(rewriteUrlString(input.url, baseUrl), input)
  }

  const asString = input instanceof URL ? input.toString() : input
  return rewriteUrlString(asString, baseUrl)
}

function rewriteUrlString(value: string, baseUrl: string) {
  try {
    const url = new URL(value)
    return new URL(
      `${url.pathname}${url.search}${url.hash}`,
      baseUrl,
    ).toString()
  } catch {
    return new URL(value, baseUrl).toString()
  }
}
