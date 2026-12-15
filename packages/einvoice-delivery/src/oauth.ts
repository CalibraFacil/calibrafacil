import {
  QUICKBOOKS_OAUTH_SCOPES,
  XERO_OAUTH_SCOPES,
} from "@calibra-facil/shared/accounting-sync";
import type { OAuthEInvoiceDeliveryProvider } from "@calibra-facil/shared/einvoice-delivery";
import { FATTURE_IN_CLOUD_SCOPES } from "./fatture-in-cloud";
import { providerRequest, stringField } from "./http";
import { MOLONI_AUTHORIZE_URL, MOLONI_GRANT_URL } from "./moloni";
import { DeliveryError, type DeliveryFetch } from "./types";

export type OAuthApp = {
  clientId: string;
  clientSecret: string;
  redirectUri: string;
};

export type OAuthTokenBundle = {
  accessToken: string;
  refreshToken: string;
  accessTokenExpiresAt: string;
  refreshTokenExpiresAt: string | null;
};

type TokenStyle = "basic-form" | "json-body" | "get-query";

type Endpoints = {
  authorize: string;
  token: string;
  revoke: string | null;
  scopes: readonly string[];
  refreshTokenDays: number | null;
  style: TokenStyle;
};

const ENDPOINTS: Readonly<Record<OAuthEInvoiceDeliveryProvider, Endpoints>> = {
  quickbooks_online: {
    authorize: "https://appcenter.intuit.com/connect/oauth2",
    token: "https://oauth.platform.intuit.com/oauth2/v1/tokens/bearer",
    revoke: "https://developer.api.intuit.com/v2/oauth2/tokens/revoke",
    scopes: QUICKBOOKS_OAUTH_SCOPES,
    refreshTokenDays: null,
    style: "basic-form",
  },
  xero: {
    authorize: "https://login.xero.com/identity/connect/authorize",
    token: "https://identity.xero.com/connect/token",
    revoke: "https://identity.xero.com/connect/revocation",
    scopes: XERO_OAUTH_SCOPES,
    refreshTokenDays: 60,
    style: "basic-form",
  },
  fatture_in_cloud: {
    authorize: "https://api-v2.fattureincloud.it/oauth/authorize",
    token: "https://api-v2.fattureincloud.it/oauth/token",
    revoke: null,
    scopes: FATTURE_IN_CLOUD_SCOPES,
    refreshTokenDays: 365,
    style: "json-body",
  },
  moloni: {
    authorize: MOLONI_AUTHORIZE_URL,
    token: MOLONI_GRANT_URL,
    revoke: null,
    scopes: [],
    refreshTokenDays: 14,
    style: "get-query",
  },
};

export const XERO_CONNECTIONS_URL = "https://api.xero.com/connections";

export function oauthAuthorizationUrl(
  provider: OAuthEInvoiceDeliveryProvider,
  app: Pick<OAuthApp, "clientId" | "redirectUri">,
  state: string,
): string {
  const endpoints = ENDPOINTS[provider];
  const url = new URL(endpoints.authorize);
  url.searchParams.set("response_type", "code");
  url.searchParams.set("client_id", app.clientId);
  url.searchParams.set("redirect_uri", app.redirectUri);
  if (endpoints.scopes.length > 0) {
    url.searchParams.set("scope", endpoints.scopes.join(" "));
  }
  url.searchParams.set("state", state);
  return url.toString();
}

function basic(app: Pick<OAuthApp, "clientId" | "clientSecret">): string {
  return `Basic ${Buffer.from(`${app.clientId}:${app.clientSecret}`).toString("base64")}`;
}

function readOAuthError(json: unknown) {
  return {
    providerCode: stringField(json, "error"),
    message:
      stringField(json, "error_description") ?? stringField(json, "error"),
  };
}

function seconds(value: unknown, key: string): number | null {
  const raw = stringField(value, key);
  if (!raw) return null;
  const parsed = Number(raw);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
}

function bundleOf(
  provider: OAuthEInvoiceDeliveryProvider,
  json: unknown,
  now: Date,
): OAuthTokenBundle {
  const accessToken = stringField(json, "access_token");
  const refreshToken = stringField(json, "refresh_token");
  if (!accessToken || !refreshToken) {
    throw new DeliveryError({
      code: "unknown",
      message: "The token response has no access or refresh token.",
    });
  }
  const expiresIn = seconds(json, "expires_in") ?? 1800;
  const refreshIn = seconds(json, "x_refresh_token_expires_in");
  const refreshDays = ENDPOINTS[provider].refreshTokenDays;
  const refreshExpiry = refreshIn
    ? new Date(now.getTime() + refreshIn * 1000)
    : refreshDays
      ? new Date(now.getTime() + refreshDays * 86_400_000)
      : null;
  return {
    accessToken,
    refreshToken,
    accessTokenExpiresAt: new Date(
      now.getTime() + expiresIn * 1000,
    ).toISOString(),
    refreshTokenExpiresAt: refreshExpiry ? refreshExpiry.toISOString() : null,
  };
}

function tokenInit(
  provider: OAuthEInvoiceDeliveryProvider,
  app: OAuthApp,
  body: URLSearchParams,
): { url: string; init: RequestInit } {
  const endpoints = ENDPOINTS[provider];
  if (endpoints.style === "json-body") {
    return {
      url: endpoints.token,
      init: {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          ...Object.fromEntries(body),
          client_id: app.clientId,
          client_secret: app.clientSecret,
        }),
      },
    };
  }
  if (endpoints.style === "get-query") {
    const url = new URL(endpoints.token);
    for (const [key, value] of body) url.searchParams.set(key, value);
    url.searchParams.set("client_id", app.clientId);
    url.searchParams.set("client_secret", app.clientSecret);
    return { url: url.toString(), init: { method: "GET" } };
  }
  return {
    url: endpoints.token,
    init: {
      method: "POST",
      headers: {
        authorization: basic(app),
        "content-type": "application/x-www-form-urlencoded",
      },
      body: body.toString(),
    },
  };
}

async function tokenRequest(
  provider: OAuthEInvoiceDeliveryProvider,
  fetcher: DeliveryFetch,
  app: OAuthApp,
  body: URLSearchParams,
  now: Date,
): Promise<OAuthTokenBundle> {
  try {
    const { url, init } = tokenInit(provider, app, body);
    const response = await providerRequest(fetcher, url, init, readOAuthError);
    return bundleOf(provider, response.json, now);
  } catch (error) {
    if (
      error instanceof DeliveryError &&
      (error.providerCode === "invalid_grant" ||
        error.providerCode === "invalid_client" ||
        error.providerCode === "unauthorized_client")
    ) {
      throw new DeliveryError({
        code: "credentials_rejected",
        providerCode: error.providerCode,
        message: error.message,
        httpStatus: error.httpStatus,
      });
    }
    throw error;
  }
}

export function exchangeAuthorizationCode(
  provider: OAuthEInvoiceDeliveryProvider,
  fetcher: DeliveryFetch,
  app: OAuthApp,
  code: string,
  now: Date = new Date(),
): Promise<OAuthTokenBundle> {
  const body = new URLSearchParams();
  body.set("grant_type", "authorization_code");
  body.set("code", code);
  body.set("redirect_uri", app.redirectUri);
  return tokenRequest(provider, fetcher, app, body, now);
}

export function refreshAccessToken(
  provider: OAuthEInvoiceDeliveryProvider,
  fetcher: DeliveryFetch,
  app: OAuthApp,
  refreshToken: string,
  now: Date = new Date(),
): Promise<OAuthTokenBundle> {
  const body = new URLSearchParams();
  body.set("grant_type", "refresh_token");
  body.set("refresh_token", refreshToken);
  return tokenRequest(provider, fetcher, app, body, now);
}

export async function revokeToken(
  provider: OAuthEInvoiceDeliveryProvider,
  fetcher: DeliveryFetch,
  app: OAuthApp,
  refreshToken: string,
): Promise<void> {
  const revoke = ENDPOINTS[provider].revoke;
  if (!revoke) return;
  const headers = { authorization: basic(app) };
  if (provider === "quickbooks_online") {
    await providerRequest(
      fetcher,
      revoke,
      {
        method: "POST",
        headers: { ...headers, "content-type": "application/json" },
        body: JSON.stringify({ token: refreshToken }),
      },
      readOAuthError,
    );
    return;
  }
  const body = new URLSearchParams();
  body.set("token", refreshToken);
  await providerRequest(
    fetcher,
    revoke,
    {
      method: "POST",
      headers: {
        ...headers,
        "content-type": "application/x-www-form-urlencoded",
      },
      body: body.toString(),
    },
    readOAuthError,
  );
}

export type XeroConnection = {
  connectionId: string;
  tenantId: string;
  tenantName: string;
  authEventId: string | null;
};

function jwtClaim(token: string, claim: string): string | null {
  const [, payload] = token.split(".");
  if (!payload) return null;
  try {
    const json: unknown = JSON.parse(
      Buffer.from(payload, "base64url").toString("utf8"),
    );
    return stringField(json, claim);
  } catch {
    return null;
  }
}

export async function listXeroConnections(
  fetcher: DeliveryFetch,
  accessToken: string,
): Promise<XeroConnection[]> {
  const response = await providerRequest(
    fetcher,
    XERO_CONNECTIONS_URL,
    { headers: { authorization: `Bearer ${accessToken}` } },
    (json) => ({
      providerCode: stringField(json, "Title"),
      message: stringField(json, "Detail"),
    }),
  );
  const entries = Array.isArray(response.json) ? response.json : [];
  return entries.flatMap((entry) => {
    const connectionId = stringField(entry, "id");
    const tenantId = stringField(entry, "tenantId");
    if (
      !connectionId ||
      !tenantId ||
      stringField(entry, "tenantType") !== "ORGANISATION"
    ) {
      return [];
    }
    return [
      {
        connectionId,
        tenantId,
        tenantName: stringField(entry, "tenantName") ?? tenantId,
        authEventId: stringField(entry, "authEventId"),
      },
    ];
  });
}

export function connectionsOfThisAuthorization(
  connections: readonly XeroConnection[],
  accessToken: string,
): XeroConnection[] {
  const event = jwtClaim(accessToken, "authentication_event_id");
  const own = event
    ? connections.filter((connection) => connection.authEventId === event)
    : [];
  return own.length > 0 ? own : [...connections];
}
