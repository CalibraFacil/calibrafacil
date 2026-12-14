import { readOriginsConfig } from "@calibra-facil/config";
import { portalBaseUrl } from "@calibra-facil/shared/public-urls";

const SAFE_PATH_BASE = "https://portal-path.invalid";

export const DEFAULT_PORTAL_CALLBACK_PATH = "/";

function originOrNull(value: string | null | undefined): string | null {
  if (!value) return null;
  try {
    const url = new URL(value);
    if (url.protocol !== "https:" && url.protocol !== "http:") return null;
    return url.origin;
  } catch {
    return null;
  }
}

function derivePortalBaseUrlFromAppUrl(appUrl: string): string | null {
  try {
    const url = new URL(appUrl);
    const isLocalHost =
      url.hostname === "localhost" ||
      url.hostname === "127.0.0.1" ||
      /^\d{1,3}(?:\.\d{1,3}){3}$/.test(url.hostname);

    if (!isLocalHost) {
      return `${url.protocol}//portal.${url.hostname.replace(/^www\./, "")}`;
    }

    url.port = "5174";
    return url.toString().replace(/\/+$/, "");
  } catch {
    return null;
  }
}

export function defaultPortalBaseUrl(): string {
  const origins = readOriginsConfig();
  const configured = origins.portalAppUrl ?? origins.portalUrl;
  if (configured) return configured.replace(/\/+$/, "");

  if (origins.appUrl) {
    const derived = derivePortalBaseUrlFromAppUrl(origins.appUrl);
    if (derived) return derived;
  }

  return portalBaseUrl();
}

export function customPortalBaseUrl(hostname: string): string {
  return `https://${hostname.toLowerCase()}`;
}

export function choosePortalOrigin(params: {
  recipientPortalBaseUrls: readonly string[];
  requestedOrigin: string | null;
  defaultPortalBaseUrl: string;
}): string {
  const defaultOrigin = originOrNull(params.defaultPortalBaseUrl);
  const recipientOrigins = [
    ...new Set(
      params.recipientPortalBaseUrls
        .map((value) => originOrNull(value))
        .filter((value): value is string => value !== null),
    ),
  ];
  const requestedOrigin = originOrNull(params.requestedOrigin);

  if (
    requestedOrigin &&
    (recipientOrigins.includes(requestedOrigin) ||
      requestedOrigin === defaultOrigin)
  ) {
    return requestedOrigin;
  }

  const [onlyOrigin, ...others] = recipientOrigins;
  if (onlyOrigin && others.length === 0) return onlyOrigin;

  if (defaultOrigin) return defaultOrigin;
  throw new Error("Portal base URL is not configured");
}

export function portalCallbackPath(
  callbackURL: string | null | undefined,
  portalOrigin: string,
): string {
  if (!callbackURL) return DEFAULT_PORTAL_CALLBACK_PATH;

  const isRelativePath =
    callbackURL.startsWith("/") &&
    !callbackURL.startsWith("//") &&
    !callbackURL.startsWith("/\\");

  try {
    const url = isRelativePath
      ? new URL(callbackURL, SAFE_PATH_BASE)
      : new URL(callbackURL);
    const expectedOrigin = isRelativePath ? SAFE_PATH_BASE : portalOrigin;
    if (url.origin !== expectedOrigin) return DEFAULT_PORTAL_CALLBACK_PATH;
    return `${url.pathname}${url.search}${url.hash}`;
  } catch {
    return DEFAULT_PORTAL_CALLBACK_PATH;
  }
}

export function buildPortalMagicLinkEmailUrl(params: {
  portalOrigin: string;
  token: string;
  callbackPath: string;
}): string {
  const confirmUrl = new URL("/magic-link", params.portalOrigin);
  confirmUrl.searchParams.set("token", params.token);
  confirmUrl.searchParams.set(
    "callbackURL",
    new URL(params.callbackPath, params.portalOrigin).toString(),
  );
  return confirmUrl.toString();
}

export function portalInvitationCallbackPath(invitationId: string): string {
  return `/accept-invite?token=${encodeURIComponent(invitationId)}`;
}
