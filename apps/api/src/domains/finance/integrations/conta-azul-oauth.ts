import type { IntegrationFailure } from "@calibra-facil/contracts/integration-events";
import { integrationFailure } from "@calibra-facil/jobs-core/integration-failure";
import { DEFAULT_API_URL } from "@calibra-facil/config/origin-defaults";
import { DEFAULT_CONTA_AZUL_SCOPES } from "@calibra-facil/shared";
import { isRecord, toRecord } from "@calibra-facil/shared/record";
import {
  oauthNonceCookieOptionsFor,
  readSignedOAuthState,
  signOAuthState,
  type BoundOAuthState,
  type OAuthNonceCookieOptions,
} from "../oauth-state";

const CONTA_AZUL_AUTHORIZATION_URL = "https://auth.contaazul.com/login";

const CONTA_AZUL_TOKEN_URL = "https://auth.contaazul.com/oauth2/token";

export interface ContaAzulOAuthEnv {
  API_URL?: string;
  CONTA_AZUL_CLIENT_ID?: string;
  CONTA_AZUL_CLIENT_SECRET?: string;
  CONTA_AZUL_OAUTH_REDIRECT_URI?: string;
  INTEGRATIONS_MASTER_KEY?: string;
}

const CONTA_AZUL_OAUTH_CALLBACK_PATH =
  "/api/integrations/conta-azul/oauth/callback";

export interface ContaAzulAppCredentials {
  clientId: string;
  clientSecret: string;
}

export interface ContaAzulOAuthConfig {
  clientId: string;
  clientSecret: string;
  redirectUri: string;
}

export type ContaAzulOAuthState = BoundOAuthState & {
  returnTo: string | null;
  unitId: number | null;
};

export interface ContaAzulTokenBundle {
  accessToken: string;
  refreshToken: string;
  tokenType: string;
  expiresIn: number;
  expiresAt: string;
  scopes: string[];
}

export function serializeContaAzulTokenBundle(bundle: ContaAzulTokenBundle) {
  return JSON.stringify(bundle);
}

export function parseContaAzulTokenBundle(value: string): ContaAzulTokenBundle {
  let parsed: unknown;
  try {
    parsed = JSON.parse(value);
  } catch {
    throw new Error("Credenciais OAuth da Conta Azul inválidas");
  }

  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    throw new Error("Credenciais OAuth da Conta Azul inválidas");
  }

  const record = toRecord(parsed);
  if (
    typeof record.accessToken !== "string" ||
    typeof record.refreshToken !== "string" ||
    typeof record.tokenType !== "string" ||
    typeof record.expiresIn !== "number" ||
    typeof record.expiresAt !== "string" ||
    !Array.isArray(record.scopes) ||
    record.scopes.some((scope) => typeof scope !== "string")
  ) {
    throw new Error("Credenciais OAuth da Conta Azul inválidas");
  }

  return {
    accessToken: record.accessToken,
    refreshToken: record.refreshToken,
    tokenType: record.tokenType,
    expiresIn: record.expiresIn,
    expiresAt: record.expiresAt,
    scopes: record.scopes,
  };
}

type TokenResponseBody = {
  access_token?: unknown;
  refresh_token?: unknown;
  token_type?: unknown;
  expires_in?: unknown;
  scope?: unknown;
};

type TokenRequestParams = {
  code: string;
  redirectUri?: string;
};

type RefreshRequestParams = {
  refreshToken: string;
};

export class ContaAzulOAuthError extends Error {
  readonly status: number;
  readonly code: string | null;
  readonly description: string | null;

  constructor(params: {
    status: number;
    code?: string | null;
    description?: string | null;
  }) {
    const suffix = params.code ? ` (${params.code})` : "";
    super(`Conta Azul OAuth respondeu ${params.status}${suffix}`);
    this.name = "ContaAzulOAuthError";
    this.status = params.status;
    this.code = params.code ?? null;
    this.description = params.description ?? null;
  }

  get failure(): IntegrationFailure {
    return this.code === "invalid_grant"
      ? integrationFailure("reconnect_required", {
          httpStatus: this.status,
          providerCode: this.code,
        })
      : integrationFailure("oauth_refresh_failed", {
          httpStatus: this.status,
          providerCode: this.code,
          providerMessage: this.description,
        });
  }
}

export const CONTA_AZUL_APP_MISSING_MESSAGE =
  "Nenhum aplicativo Conta Azul configurado. Cadastre o Client ID e o Client Secret em Configurações → Integrações.";

export class ContaAzulAppMissingError extends Error {
  constructor() {
    super(CONTA_AZUL_APP_MISSING_MESSAGE);
    this.name = "ContaAzulAppMissingError";
  }

  get failure(): IntegrationFailure {
    return integrationFailure("oauth_app_missing");
  }
}

export function isContaAzulInvalidGrantError(
  error: unknown,
): error is ContaAzulOAuthError {
  return error instanceof ContaAzulOAuthError && error.code === "invalid_grant";
}

type ContaAzulRefreshFailureReason =
  | "invalid_grant"
  | "app_missing"
  | "refresh_failed";

export interface ContaAzulRefreshFailurePolicy {
  status: "ACTION_REQUIRED";
  message: string;
  reason: ContaAzulRefreshFailureReason;
  failure: IntegrationFailure;
}

export function buildContaAzulRefreshFailurePolicy(
  error: unknown,
): ContaAzulRefreshFailurePolicy {
  if (isContaAzulInvalidGrantError(error)) {
    return {
      status: "ACTION_REQUIRED",
      message:
        "Conta Azul revogou ou expirou o refresh token. Reconecte a integração.",
      reason: "invalid_grant",
      failure: error.failure,
    };
  }

  if (error instanceof ContaAzulAppMissingError) {
    return {
      status: "ACTION_REQUIRED",
      message: `${CONTA_AZUL_APP_MISSING_MESSAGE} Depois, reconecte a integração.`,
      reason: "app_missing",
      failure: error.failure,
    };
  }

  return {
    status: "ACTION_REQUIRED",
    message:
      "Falha ao renovar token OAuth da Conta Azul. Reconecte a integração.",
    reason: "refresh_failed",
    failure:
      error instanceof ContaAzulOAuthError
        ? error.failure
        : integrationFailure("oauth_refresh_failed"),
  };
}

function requireEnvValue(
  name: keyof ContaAzulOAuthEnv,
  value: string | undefined,
) {
  const trimmed = value?.trim();
  if (!trimmed) {
    throw new Error(`${name} não configurado`);
  }

  return trimmed;
}

export function resolveContaAzulRedirectUri(env: ContaAzulOAuthEnv): string {
  const configured = env.CONTA_AZUL_OAUTH_REDIRECT_URI?.trim();
  if (configured) {
    return configured;
  }

  const apiUrl = env.API_URL?.trim() || DEFAULT_API_URL;
  return `${apiUrl.replace(/\/+$/, "")}${CONTA_AZUL_OAUTH_CALLBACK_PATH}`;
}

export function getServerContaAzulCredentials(
  env: ContaAzulOAuthEnv,
): ContaAzulAppCredentials | null {
  const clientId = env.CONTA_AZUL_CLIENT_ID?.trim();
  const clientSecret = env.CONTA_AZUL_CLIENT_SECRET?.trim();
  return clientId && clientSecret ? { clientId, clientSecret } : null;
}

export function buildContaAzulOAuthConfig(
  credentials: ContaAzulAppCredentials,
  env: ContaAzulOAuthEnv,
): ContaAzulOAuthConfig {
  return {
    clientId: credentials.clientId,
    clientSecret: credentials.clientSecret,
    redirectUri: resolveContaAzulRedirectUri(env),
  };
}

export function getContaAzulOAuthConfig(
  env: ContaAzulOAuthEnv,
): ContaAzulOAuthConfig {
  return buildContaAzulOAuthConfig(
    {
      clientId: requireEnvValue(
        "CONTA_AZUL_CLIENT_ID",
        env.CONTA_AZUL_CLIENT_ID,
      ),
      clientSecret: requireEnvValue(
        "CONTA_AZUL_CLIENT_SECRET",
        env.CONTA_AZUL_CLIENT_SECRET,
      ),
    },
    env,
  );
}

export const CONTA_AZUL_OAUTH_NONCE_COOKIE = "calibra_conta_azul_oauth";

export function contaAzulOAuthNonceCookieOptions(
  env: ContaAzulOAuthEnv,
): OAuthNonceCookieOptions {
  return oauthNonceCookieOptionsFor(
    resolveContaAzulRedirectUri(env),
    env.API_URL?.trim() || DEFAULT_API_URL,
  );
}

function isContaAzulOAuthState(value: unknown): value is ContaAzulOAuthState {
  return (
    isRecord(value) &&
    typeof value.organizationId === "string" &&
    typeof value.userId === "string" &&
    typeof value.issuedAt === "number" &&
    typeof value.nonce === "string" &&
    (value.returnTo === null || typeof value.returnTo === "string") &&
    (value.unitId === null ||
      (typeof value.unitId === "number" && Number.isInteger(value.unitId)))
  );
}

export function readContaAzulOAuthState(
  raw: string,
  env: ContaAzulOAuthEnv,
  now: Date = new Date(),
): ContaAzulOAuthState | null {
  return readSignedOAuthState(
    raw,
    "conta-azul",
    env,
    isContaAzulOAuthState,
    now,
  );
}

export function buildContaAzulAuthorizationUrl(params: {
  config: ContaAzulOAuthConfig;
  env: ContaAzulOAuthEnv;
  organizationId: string;
  userId: string;
  returnTo?: string | null;
  unitId?: number | null;
  now?: Date;
}): { url: string; state: string; nonce: string } {
  const { state, nonce } = signOAuthState<ContaAzulOAuthState>(
    "conta-azul",
    {
      organizationId: params.organizationId,
      userId: params.userId,
      returnTo: params.returnTo ?? null,
      unitId: params.unitId ?? null,
    },
    params.env,
    params.now,
  );
  const url = new URL(CONTA_AZUL_AUTHORIZATION_URL);

  url.searchParams.set("response_type", "code");
  url.searchParams.set("client_id", params.config.clientId);
  url.searchParams.set("redirect_uri", params.config.redirectUri);
  url.searchParams.set("state", state);
  url.searchParams.set("scope", DEFAULT_CONTA_AZUL_SCOPES.join(" "));

  return { url: url.toString(), state, nonce };
}

function buildBasicAuthorizationHeader(credentials: ContaAzulAppCredentials) {
  return `Basic ${btoa(`${credentials.clientId}:${credentials.clientSecret}`)}`;
}

function getOAuthErrorCode(body: unknown) {
  if (!isRecord(body) || typeof body.error !== "string") {
    return null;
  }

  return body.error.trim() || null;
}

function getOAuthErrorDescription(body: unknown) {
  if (!isRecord(body) || typeof body.error_description !== "string") {
    return null;
  }

  return body.error_description.trim() || null;
}

function parseTokenResponse(
  body: TokenResponseBody,
  now: Date,
): ContaAzulTokenBundle {
  if (
    typeof body.access_token !== "string" ||
    typeof body.refresh_token !== "string"
  ) {
    throw new Error("Resposta OAuth da Conta Azul não contém tokens válidos");
  }

  const expiresIn =
    typeof body.expires_in === "number" && Number.isFinite(body.expires_in)
      ? Math.trunc(body.expires_in)
      : 3600;
  const scopes =
    typeof body.scope === "string" && body.scope.trim()
      ? body.scope.trim().split(/\s+/)
      : [...DEFAULT_CONTA_AZUL_SCOPES];

  return {
    accessToken: body.access_token,
    refreshToken: body.refresh_token,
    tokenType: typeof body.token_type === "string" ? body.token_type : "Bearer",
    expiresIn,
    expiresAt: new Date(now.getTime() + expiresIn * 1000).toISOString(),
    scopes,
  };
}

async function requestContaAzulToken(params: {
  config: ContaAzulAppCredentials;
  body: URLSearchParams;
  fetchImpl?: typeof fetch;
  now?: Date;
}): Promise<ContaAzulTokenBundle> {
  const fetchImpl = params.fetchImpl ?? fetch;
  const response = await fetchImpl(CONTA_AZUL_TOKEN_URL, {
    method: "POST",
    headers: {
      Authorization: buildBasicAuthorizationHeader(params.config),
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: params.body,
  });
  const body = await response.json().catch(() => null);

  if (!response.ok) {
    throw new ContaAzulOAuthError({
      status: response.status,
      code: getOAuthErrorCode(body),
      description: getOAuthErrorDescription(body),
    });
  }

  return parseTokenResponse(
    isRecord(body) ? body : {},
    params.now ?? new Date(),
  );
}

export function exchangeContaAzulAuthorizationCode(
  config: ContaAzulOAuthConfig,
  params: TokenRequestParams & {
    fetchImpl?: typeof fetch;
    now?: Date;
  },
) {
  const body = new URLSearchParams();
  body.set("code", params.code);
  body.set("grant_type", "authorization_code");
  body.set("redirect_uri", params.redirectUri ?? config.redirectUri);

  return requestContaAzulToken({
    config,
    body,
    fetchImpl: params.fetchImpl,
    now: params.now,
  });
}

export function refreshContaAzulAccessToken(
  config: ContaAzulOAuthConfig,
  params: RefreshRequestParams & {
    fetchImpl?: typeof fetch;
    now?: Date;
  },
) {
  const body = new URLSearchParams();
  body.set("refresh_token", params.refreshToken);
  body.set("grant_type", "refresh_token");

  return requestContaAzulToken({
    config,
    body,
    fetchImpl: params.fetchImpl,
    now: params.now,
  });
}

export type ContaAzulAppCredentialCheck =
  | "accepted"
  | "rejected"
  | "unverified";

export async function checkContaAzulAppCredentials(params: {
  credentials: ContaAzulAppCredentials;
  redirectUri: string;
  fetchImpl?: typeof fetch;
}): Promise<ContaAzulAppCredentialCheck> {
  const body = new URLSearchParams();
  body.set("grant_type", "authorization_code");
  body.set("code", "calibrafacil-credential-check");
  body.set("redirect_uri", params.redirectUri);

  try {
    await requestContaAzulToken({
      config: params.credentials,
      body,
      fetchImpl: params.fetchImpl,
    });
    return "unverified";
  } catch (error) {
    if (error instanceof ContaAzulOAuthError) {
      if (error.code === "invalid_client") return "rejected";
      if (error.code === "invalid_grant") return "accepted";
    }
    return "unverified";
  }
}
