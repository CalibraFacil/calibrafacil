const fallbackLocalHost = "127.0.0.1";
const viaCepOrigin = "https://viacep.com.br";
const r2StorageSource = "https://*.r2.cloudflarestorage.com";

export type ContentSecurityPolicyInput = {
  localServerHost: string;
  cloudApiUrls: ReadonlyArray<string | undefined>;
};

export function buildContentSecurityPolicy(
  input: ContentSecurityPolicyInput,
): string {
  const cloudOrigins = uniqueHttpOrigins(input.cloudApiUrls);
  const localOrigin = `http://${localHostSource(input.localServerHost)}:*`;

  const directives: Array<[string, string[]]> = [
    ["default-src", ["'self'"]],
    ["script-src", ["'self'", "'wasm-unsafe-eval'"]],
    ["style-src", ["'self'", "'unsafe-inline'"]],
    ["img-src", ["'self'", "data:", "blob:", "https:", ...cloudOrigins]],
    ["font-src", ["'self'", "data:"]],
    [
      "connect-src",
      ["'self'", localOrigin, ...cloudOrigins, viaCepOrigin, r2StorageSource],
    ],
    ["frame-src", ["https:", "blob:", ...cloudOrigins]],
    ["object-src", ["'none'"]],
    ["base-uri", ["'self'"]],
    ["form-action", ["'self'"]],
    ["frame-ancestors", ["'none'"]],
  ];

  return directives
    .map(([name, sources]) => `${name} ${sources.join(" ")}`)
    .join("; ");
}

export function rendererResponseHeaders(
  contentType: string,
  contentSecurityPolicy: string,
): Record<string, string> {
  const headers: Record<string, string> = {
    "Content-Type": contentType,
    "X-Content-Type-Options": "nosniff",
  };

  if (contentType.startsWith("text/html")) {
    headers["Content-Security-Policy"] = contentSecurityPolicy;
    headers["Referrer-Policy"] = "no-referrer";
  }

  return headers;
}

function uniqueHttpOrigins(urls: ReadonlyArray<string | undefined>) {
  const origins = new Set<string>();

  for (const value of urls) {
    if (!value) continue;

    try {
      const url = new URL(value);
      if (url.protocol === "http:" || url.protocol === "https:") {
        origins.add(url.origin);
      }
    } catch {}
  }

  return [...origins];
}

function localHostSource(host: string) {
  if (/^[A-Za-z0-9.-]+$/.test(host)) return host;
  if (/^[0-9A-Fa-f:]+$/.test(host) && host.includes(":")) return `[${host}]`;

  return fallbackLocalHost;
}
