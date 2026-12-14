const devRendererOrigins = ["http://localhost:5173", "http://127.0.0.1:5173"];

export type TrustedOrigins = {
  app: { protocol: string; host: string };
  web: ReadonlySet<string>;
};

export type TrustedOriginInput = {
  appScheme: string;
  appHost: string;
  isPackaged: boolean;
  configuredRendererUrl?: string | undefined;
};

export function resolveTrustedOrigins(
  input: TrustedOriginInput,
): TrustedOrigins {
  const web = new Set<string>();

  if (!input.isPackaged) {
    for (const origin of devRendererOrigins) web.add(origin);

    const configured = parseWebOrigin(input.configuredRendererUrl);
    if (configured) web.add(configured);
  }

  return {
    app: { protocol: `${input.appScheme}:`, host: input.appHost },
    web,
  };
}

export function isTrustedUrl(
  rawUrl: unknown,
  trusted: TrustedOrigins,
): boolean {
  if (typeof rawUrl !== "string") return false;

  let url: URL;
  try {
    url = new URL(rawUrl);
  } catch {
    return false;
  }

  if (url.username !== "" || url.password !== "") return false;

  if (url.protocol === trusted.app.protocol) {
    return url.host === trusted.app.host;
  }

  if (url.protocol === "http:" || url.protocol === "https:") {
    return trusted.web.has(`${url.protocol}//${url.host}`);
  }

  return false;
}

function parseWebOrigin(value: string | undefined) {
  if (!value) return null;

  try {
    const url = new URL(value);
    if (url.protocol !== "http:" && url.protocol !== "https:") return null;
    return `${url.protocol}//${url.host}`;
  } catch {
    return null;
  }
}
