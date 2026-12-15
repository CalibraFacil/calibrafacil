import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import {
  DEFAULT_API_URL,
  DEFAULT_APP_URL,
} from "@calibra-facil/config/origin-defaults";
import type { OAuthAppStateDto } from "@calibra-facil/contracts/einvoice-delivery";
import { einvoiceConnection } from "@calibra-facil/db/schema";
import {
  DeliveryError,
  refreshAccessToken,
  type DeliveryContext,
  type OAuthApp,
  type OAuthTokenBundle,
} from "@calibra-facil/einvoice-delivery";
import { INTEGRATION_MACHINE } from "@calibra-facil/schemas/machines";
import type { AccountingOAuthError } from "@calibra-facil/shared/accounting-sync";
import {
  OAUTH_EINVOICE_DELIVERY_PROVIDERS,
  isOAuthEInvoiceDeliveryProvider,
  type EInvoiceDeliveryEnvironment,
  type OAuthEInvoiceDeliveryProvider,
} from "@calibra-facil/shared/einvoice-delivery";
import { isRecord } from "@calibra-facil/shared/record";
import { and, eq } from "drizzle-orm";
import { orgDb } from "../../../lib/org-db";
import {
  decryptIntegrationSecret,
  encryptIntegrationSecret,
} from "../integrations/credentials";
import type { IntegrationsEnv } from "../integrations/integrations-env";
import {
  currentDeliveryFetch,
  deliveryContext,
  type ConnectionRow,
} from "./connections";
import { deliveryErrorText } from "./errors";

type Env = IntegrationsEnv;

const CALLBACK_PATHS: Readonly<Record<OAuthEInvoiceDeliveryProvider, string>> =
  {
    quickbooks_online:
      "/api/einvoice-delivery/oauth/quickbooks_online/callback",
    xero: "/api/einvoice-delivery/oauth/xero/callback",
    fatture_in_cloud: "/api/einvoice-delivery/oauth/fatture_in_cloud/callback",
    moloni: "/api/einvoice-delivery/oauth/moloni/callback",
  };

const WEBHOOK_PATHS: Readonly<
  Record<OAuthEInvoiceDeliveryProvider, string | null>
> = {
  quickbooks_online: "/api/einvoice-delivery/webhooks/quickbooks",
  xero: "/api/einvoice-delivery/webhooks/xero",
  fatture_in_cloud: "/api/einvoice-delivery/webhooks/fatture-in-cloud",
  moloni: null,
};

type AppSettings = {
  clientId: string | undefined;
  clientSecret: string | undefined;
  redirectUri: string | undefined;
};

function appSettings(
  provider: OAuthEInvoiceDeliveryProvider,
  env: Env,
): AppSettings {
  switch (provider) {
    case "quickbooks_online":
      return {
        clientId: env.QUICKBOOKS_CLIENT_ID,
        clientSecret: env.QUICKBOOKS_CLIENT_SECRET,
        redirectUri: env.QUICKBOOKS_OAUTH_REDIRECT_URI,
      };
    case "xero":
      return {
        clientId: env.XERO_CLIENT_ID,
        clientSecret: env.XERO_CLIENT_SECRET,
        redirectUri: env.XERO_OAUTH_REDIRECT_URI,
      };
    case "fatture_in_cloud":
      return {
        clientId: env.FATTURE_IN_CLOUD_CLIENT_ID,
        clientSecret: env.FATTURE_IN_CLOUD_CLIENT_SECRET,
        redirectUri: env.FATTURE_IN_CLOUD_OAUTH_REDIRECT_URI,
      };
    case "moloni":
      return {
        clientId: env.MOLONI_CLIENT_ID,
        clientSecret: env.MOLONI_CLIENT_SECRET,
        redirectUri: env.MOLONI_OAUTH_REDIRECT_URI,
      };
  }
}

export function fattureInCloudWebhookUrl(env: Pick<Env, "API_URL">): string {
  return `${apiBase(env)}${WEBHOOK_PATHS.fatture_in_cloud ?? ""}`;
}

const STATE_TTL_MS = 10 * 60_000;
const REFRESH_MARGIN_MS = 2 * 60_000;

function apiBase(env: Pick<Env, "API_URL">): string {
  return (env.API_URL?.trim() || DEFAULT_API_URL).replace(/\/+$/, "");
}

function trimmed(value: string | undefined): string | null {
  const text = value?.trim();
  return text ? text : null;
}

export function oauthRedirectUri(
  provider: OAuthEInvoiceDeliveryProvider,
  env: Env,
): string {
  const configured = trimmed(appSettings(provider, env).redirectUri);
  return configured ?? `${apiBase(env)}${CALLBACK_PATHS[provider]}`;
}

export function oauthApp(
  provider: OAuthEInvoiceDeliveryProvider,
  env: Env,
): OAuthApp | null {
  const settings = appSettings(provider, env);
  const clientId = trimmed(settings.clientId);
  const clientSecret = trimmed(settings.clientSecret);
  if (!clientId || !clientSecret) return null;
  return {
    clientId,
    clientSecret,
    redirectUri: oauthRedirectUri(provider, env),
  };
}

export function oauthEnvironment(
  provider: OAuthEInvoiceDeliveryProvider,
  env: Env,
): EInvoiceDeliveryEnvironment {
  return provider === "quickbooks_online" &&
    env.QUICKBOOKS_ENVIRONMENT?.trim().toLowerCase() === "sandbox"
    ? "sandbox"
    : "production";
}

export function webhookSecret(
  provider: OAuthEInvoiceDeliveryProvider,
  env: Env,
): string | null {
  if (provider === "quickbooks_online") {
    return trimmed(env.QUICKBOOKS_WEBHOOK_VERIFIER_TOKEN);
  }
  if (provider === "xero") return trimmed(env.XERO_WEBHOOK_KEY);
  return null;
}

export function oauthAppStates(env: Env): OAuthAppStateDto[] {
  return OAUTH_EINVOICE_DELIVERY_PROVIDERS.map((provider) => ({
    provider,
    configured: oauthApp(provider, env) !== null,
    redirectUri: oauthRedirectUri(provider, env),
    webhookUrl: WEBHOOK_PATHS[provider]
      ? `${apiBase(env)}${WEBHOOK_PATHS[provider]}`
      : null,
  }));
}

export type OAuthState = {
  provider: OAuthEInvoiceDeliveryProvider;
  organizationId: string;
  userId: string;
  unitId: number;
  returnTo: string | null;
  issuedAt: number;
  nonce: string;
};

function stateKey(env: Pick<Env, "INTEGRATIONS_MASTER_KEY">): string {
  const key = env.INTEGRATIONS_MASTER_KEY?.trim();
  if (!key) throw new Error("INTEGRATIONS_MASTER_KEY não configurada");
  return `accounting-oauth-state:${key}`;
}

function sign(payload: string, env: Pick<Env, "INTEGRATIONS_MASTER_KEY">) {
  return createHmac("sha256", stateKey(env)).update(payload).digest();
}

export function createOAuthState(
  input: Omit<OAuthState, "issuedAt" | "nonce">,
  env: Pick<Env, "INTEGRATIONS_MASTER_KEY">,
  now: Date = new Date(),
): { state: string; nonce: string } {
  const state: OAuthState = {
    ...input,
    issuedAt: now.getTime(),
    nonce: randomBytes(32).toString("base64url"),
  };
  const payload = Buffer.from(JSON.stringify(state)).toString("base64url");
  return {
    state: `${payload}.${sign(payload, env).toString("base64url")}`,
    nonce: state.nonce,
  };
}

export const OAUTH_NONCE_COOKIE = "calibra_accounting_oauth";

export type OAuthNonceCookieOptions = {
  path: string;
  httpOnly: true;
  secure: boolean;
  sameSite: "Lax";
  maxAge: number;
};

export function oauthNonceCookieOptions(
  provider: OAuthEInvoiceDeliveryProvider,
  env: Env,
): OAuthNonceCookieOptions {
  return {
    path: new URL(oauthRedirectUri(provider, env)).pathname,
    httpOnly: true,
    secure: apiBase(env).startsWith("https:"),
    sameSite: "Lax",
    maxAge: STATE_TTL_MS / 1000,
  };
}

function sameNonce(cookieNonce: string, stateNonce: string): boolean {
  const received = Buffer.from(cookieNonce);
  const expected = Buffer.from(stateNonce);
  return (
    received.length === expected.length && timingSafeEqual(received, expected)
  );
}

export function oauthCallbackBound(
  state: OAuthState,
  cookieNonce: string | null,
  session: {
    user: { id: string };
    session: { activeOrganizationId?: string | null };
  } | null,
): boolean {
  return (
    cookieNonce !== null &&
    sameNonce(cookieNonce, state.nonce) &&
    session !== null &&
    session.user.id === state.userId &&
    session.session.activeOrganizationId === state.organizationId
  );
}

function isOAuthState(value: unknown): value is OAuthState {
  return (
    isRecord(value) &&
    isOAuthEInvoiceDeliveryProvider(value.provider) &&
    typeof value.organizationId === "string" &&
    typeof value.userId === "string" &&
    typeof value.unitId === "number" &&
    Number.isInteger(value.unitId) &&
    (value.returnTo === null || typeof value.returnTo === "string") &&
    typeof value.issuedAt === "number" &&
    typeof value.nonce === "string"
  );
}

export function readOAuthState(
  raw: string,
  provider: OAuthEInvoiceDeliveryProvider,
  env: Pick<Env, "INTEGRATIONS_MASTER_KEY">,
  now: Date = new Date(),
): OAuthState | null {
  const [payload, signature] = raw.split(".");
  if (!payload || !signature) return null;
  const expected = sign(payload, env);
  const received = Buffer.from(signature, "base64url");
  if (
    received.length !== expected.length ||
    !timingSafeEqual(received, expected)
  ) {
    return null;
  }
  let decoded: unknown;
  try {
    decoded = JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
  } catch {
    return null;
  }
  if (!isOAuthState(decoded) || decoded.provider !== provider) return null;
  const age = now.getTime() - decoded.issuedAt;
  return age < 0 || age > STATE_TTL_MS ? null : decoded;
}

export function oauthReturnUrl(
  env: Pick<Env, "APP_URL">,
  returnTo: string | null,
  outcome:
    | { result: "connected"; provider: OAuthEInvoiceDeliveryProvider }
    | { result: "error"; reason: AccountingOAuthError },
): string {
  const base = env.APP_URL?.trim() || DEFAULT_APP_URL;
  const url = new URL(returnTo ?? "/dashboard/settings/integrations", base);
  url.searchParams.set("accountingOAuth", outcome.result);
  if (outcome.result === "connected") {
    url.searchParams.set("provider", outcome.provider);
  } else {
    url.searchParams.set("reason", outcome.reason);
  }
  url.hash = "einvoice-delivery";
  return url.toString();
}

export function serializeTokenBundle(bundle: OAuthTokenBundle): string {
  return JSON.stringify(bundle);
}

export function parseTokenBundle(value: string): OAuthTokenBundle | null {
  let parsed: unknown;
  try {
    parsed = JSON.parse(value);
  } catch {
    return null;
  }
  if (
    !isRecord(parsed) ||
    typeof parsed.accessToken !== "string" ||
    typeof parsed.refreshToken !== "string" ||
    typeof parsed.accessTokenExpiresAt !== "string" ||
    !(
      parsed.refreshTokenExpiresAt === null ||
      typeof parsed.refreshTokenExpiresAt === "string"
    )
  ) {
    return null;
  }
  return {
    accessToken: parsed.accessToken,
    refreshToken: parsed.refreshToken,
    accessTokenExpiresAt: parsed.accessTokenExpiresAt,
    refreshTokenExpiresAt: parsed.refreshTokenExpiresAt,
  };
}

export function encryptedTokenColumns(bundle: OAuthTokenBundle, env: Env) {
  const encrypted = encryptIntegrationSecret(serializeTokenBundle(bundle), env);
  return {
    encryptedSecret: encrypted.encryptedSecret,
    secretIv: encrypted.secretIv,
    secretHint: null,
    authorizationExpiresAt: bundle.refreshTokenExpiresAt
      ? new Date(bundle.refreshTokenExpiresAt)
      : null,
  };
}

export function storedTokenBundle(
  row: Pick<ConnectionRow, "encryptedSecret" | "secretIv">,
  env: Env,
): OAuthTokenBundle | null {
  if (!row.encryptedSecret || !row.secretIv) return null;
  return parseTokenBundle(
    decryptIntegrationSecret(row.encryptedSecret, row.secretIv, env),
  );
}

function fresh(bundle: OAuthTokenBundle, now: Date): boolean {
  return (
    new Date(bundle.accessTokenExpiresAt).getTime() - now.getTime() >
    REFRESH_MARGIN_MS
  );
}

function missingAuthorization(): DeliveryError {
  return new DeliveryError({
    code: "credentials_rejected",
    providerCode: "no_token",
    message: "The connection has no authorization. Connect it again.",
  });
}

async function refreshUnderLock(
  row: ConnectionRow,
  provider: OAuthEInvoiceDeliveryProvider,
  env: Env,
  now: Date,
): Promise<string> {
  const app = oauthApp(provider, env);
  return orgDb(row.organizationId).transaction(async (o) => {
    const [locked] = await o
      .select()
      .from(einvoiceConnection)
      .where(eq(einvoiceConnection.id, row.id))
      .limit(1)
      .for("update");
    const bundle = locked ? storedTokenBundle(locked, env) : null;
    if (!locked || !bundle) throw missingAuthorization();
    if (fresh(bundle, now)) return bundle.accessToken;
    if (!app) {
      throw new DeliveryError({
        code: "configuration",
        providerCode: "app_missing",
        message: "This server has no application configured for the provider.",
      });
    }
    let refreshed: OAuthTokenBundle;
    try {
      refreshed = await refreshAccessToken(
        provider,
        currentDeliveryFetch(),
        app,
        bundle.refreshToken,
        now,
      );
    } catch (error) {
      if (
        error instanceof DeliveryError &&
        error.code === "credentials_rejected" &&
        locked.status === "ACTIVE"
      ) {
        await o
          .update(einvoiceConnection)
          .set({
            status: INTEGRATION_MACHINE.requireTargetOf(
              locked.status,
              "require_action",
            ),
            lastValidationError: deliveryErrorText(
              error.code,
              error.providerCode,
              error.message,
            ),
          })
          .where(
            and(
              eq(einvoiceConnection.id, locked.id),
              eq(einvoiceConnection.status, locked.status),
            ),
          );
      }
      throw error;
    }
    await o
      .update(einvoiceConnection)
      .set(
        encryptedTokenColumns(
          {
            ...refreshed,
            refreshTokenExpiresAt:
              refreshed.refreshTokenExpiresAt ?? bundle.refreshTokenExpiresAt,
          },
          env,
        ),
      )
      .where(eq(einvoiceConnection.id, locked.id));
    return refreshed.accessToken;
  });
}

export async function resolveDeliveryContext(
  row: ConnectionRow,
  env: Env,
  now: Date = new Date(),
): Promise<DeliveryContext> {
  const provider = row.provider;
  if (!isOAuthEInvoiceDeliveryProvider(provider)) {
    return deliveryContext(row, env);
  }
  const bundle = storedTokenBundle(row, env);
  if (!bundle) throw missingAuthorization();
  const accessToken = fresh(bundle, now)
    ? bundle.accessToken
    : await refreshUnderLock(row, provider, env, now);
  return {
    fetch: currentDeliveryFetch(),
    environment: row.environment,
    config: row.config,
    secret: accessToken,
  };
}
