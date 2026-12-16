import { describe, expect, it } from "vitest";
import {
  buildContaAzulAuthorizationUrl,
  buildContaAzulRefreshFailurePolicy,
  checkContaAzulAppCredentials,
  ContaAzulAppMissingError,
  ContaAzulOAuthError,
  exchangeContaAzulAuthorizationCode,
  getContaAzulOAuthConfig,
  getServerContaAzulCredentials,
  isContaAzulInvalidGrantError,
  parseContaAzulTokenBundle,
  refreshContaAzulAccessToken,
  resolveContaAzulRedirectUri,
  serializeContaAzulTokenBundle,
  contaAzulOAuthNonceCookieOptions,
  readContaAzulOAuthState,
} from "../conta-azul-oauth";
import { createOAuthState } from "../../einvoice-delivery/accounting-auth";
import { oauthCallbackBound } from "../../oauth-state";
import type { ContaAzulOAuthConfig } from "../conta-azul-oauth";

const config: ContaAzulOAuthConfig = {
  clientId: "client-id",
  clientSecret: "client-secret",
  redirectUri:
    "https://api.example.com/api/integrations/conta-azul/oauth/callback",
};

const env = { INTEGRATIONS_MASTER_KEY: "state-secret" };
const now = new Date("2026-05-24T00:00:00.000Z");

const invalidGrantFetch: typeof fetch = async () =>
  Response.json(
    {
      error: "invalid_grant",
      error_description: "Refresh token has been revoked",
    },
    { status: 400 },
  );

describe("Conta Azul OAuth helpers", () => {
  it("builds an authorization URL whose signed state carries no session", () => {
    const result = buildContaAzulAuthorizationUrl({
      config,
      env,
      organizationId: "org-1",
      userId: "user-1",
      returnTo: "/dashboard/settings/integrations",
      unitId: 4,
      now,
    });
    const url = new URL(result.url);

    expect(url.origin + url.pathname).toBe("https://auth.contaazul.com/login");
    expect(url.searchParams.get("response_type")).toBe("code");
    expect(url.searchParams.get("client_id")).toBe("client-id");
    expect(url.searchParams.get("redirect_uri")).toBe(config.redirectUri);
    expect(url.searchParams.get("scope")).toBe(
      "openid profile aws.cognito.signin.user.admin",
    );
    expect(url.searchParams.get("state")).toBe(result.state);
    expect(result.nonce).toMatch(/^[\w-]{43}$/);

    const state = readContaAzulOAuthState(
      result.state,
      env,
      new Date(now.getTime() + 3 * 60_000),
    );
    expect(state).toEqual({
      organizationId: "org-1",
      userId: "user-1",
      returnTo: "/dashboard/settings/integrations",
      unitId: 4,
      issuedAt: now.getTime(),
      nonce: result.nonce,
    });
    const [payload] = result.state.split(".");
    const decoded = Buffer.from(payload ?? "", "base64url").toString("utf8");
    expect(Object.keys(JSON.parse(decoded)).toSorted()).toEqual([
      "issuedAt",
      "nonce",
      "organizationId",
      "returnTo",
      "unitId",
      "userId",
    ]);
    expect(decoded).not.toMatch(/sess|token/i);
  });

  it("refuses a tampered, foreign, expired or differently keyed state", () => {
    const { state } = buildContaAzulAuthorizationUrl({
      config,
      env,
      organizationId: "org-1",
      userId: "user-1",
      now,
    });
    const [payload, signature] = state.split(".");
    const forged = Buffer.from(
      JSON.stringify({
        organizationId: "org-2",
        userId: "user-1",
        returnTo: null,
        unitId: null,
        issuedAt: now.getTime(),
        nonce: "n",
      }),
    ).toString("base64url");

    expect(readContaAzulOAuthState(state, env, now)).not.toBeNull();
    expect(readContaAzulOAuthState(`${state}x`, env, now)).toBeNull();
    expect(
      readContaAzulOAuthState(`${forged}.${signature}`, env, now),
    ).toBeNull();
    expect(
      readContaAzulOAuthState(`${payload}.${signature}.x`, env, now),
    ).toBeNull();
    expect(
      readContaAzulOAuthState(
        state,
        env,
        new Date(now.getTime() + 11 * 60_000),
      ),
    ).toBeNull();
    expect(
      readContaAzulOAuthState(state, env, new Date(now.getTime() - 1)),
    ).toBeNull();
    expect(
      readContaAzulOAuthState(state, { INTEGRATIONS_MASTER_KEY: "other" }, now),
    ).toBeNull();
    const accounting = createOAuthState(
      {
        provider: "xero",
        organizationId: "org-1",
        userId: "user-1",
        unitId: 1,
        returnTo: null,
      },
      env,
      now,
    ).state;
    expect(readContaAzulOAuthState(accounting, env, now)).toBeNull();
    expect(() =>
      buildContaAzulAuthorizationUrl({
        config,
        env: {},
        organizationId: "org-1",
        userId: "user-1",
      }),
    ).toThrow("INTEGRATIONS_MASTER_KEY");
  });

  it("binds the callback to the browser's nonce cookie and to the user and lab that started it", () => {
    const started = buildContaAzulAuthorizationUrl({
      config,
      env,
      organizationId: "org-1",
      userId: "user-1",
      now,
    });
    const state = readContaAzulOAuthState(started.state, env, now);
    if (!state) throw new Error("state not read");
    const session = {
      user: { id: "user-1" },
      session: { activeOrganizationId: "org-1" },
    };
    const other = buildContaAzulAuthorizationUrl({
      config,
      env,
      organizationId: "org-1",
      userId: "user-1",
      now,
    });

    expect(oauthCallbackBound(state, started.nonce, session)).toBe(true);
    expect(oauthCallbackBound(state, null, session)).toBe(false);
    expect(oauthCallbackBound(state, "", session)).toBe(false);
    expect(oauthCallbackBound(state, other.nonce, session)).toBe(false);
    expect(oauthCallbackBound(state, `${started.nonce}x`, session)).toBe(false);
    expect(oauthCallbackBound(state, started.nonce, null)).toBe(false);
    expect(
      oauthCallbackBound(state, started.nonce, {
        ...session,
        user: { id: "user-2" },
      }),
    ).toBe(false);
    expect(
      oauthCallbackBound(state, started.nonce, {
        ...session,
        session: { activeOrganizationId: "org-2" },
      }),
    ).toBe(false);
    expect(
      oauthCallbackBound(state, started.nonce, {
        ...session,
        session: { activeOrganizationId: null },
      }),
    ).toBe(false);
    expect(
      readContaAzulOAuthState(
        started.state,
        env,
        new Date(now.getTime() + 10 * 60_000 + 1),
      ),
    ).toBeNull();
  });

  it("scopes the nonce cookie to the callback path for ten minutes, secure on https", () => {
    expect(
      contaAzulOAuthNonceCookieOptions({ API_URL: "https://api.lab.test/" }),
    ).toEqual({
      path: "/api/integrations/conta-azul/oauth/callback",
      httpOnly: true,
      secure: true,
      sameSite: "Lax",
      maxAge: 600,
    });
    expect(
      contaAzulOAuthNonceCookieOptions({ API_URL: "http://localhost:3000" }),
    ).toMatchObject({
      path: "/api/integrations/conta-azul/oauth/callback",
      secure: false,
    });
  });

  it("exchanges authorization codes with the documented token request shape", async () => {
    const requests: Array<{
      url: string;
      method: string | undefined;
      authorization: string | null;
      contentType: string | null;
      body: string;
    }> = [];
    const fetchImpl: typeof fetch = async (input, init) => {
      const headers = new Headers(init?.headers);
      requests.push({
        url: String(input),
        method: init?.method,
        authorization: headers.get("authorization"),
        contentType: headers.get("content-type"),
        body: String(init?.body),
      });
      return Response.json({
        access_token: "access-1",
        refresh_token: "refresh-1",
        expires_in: 3600,
        token_type: "Bearer",
      });
    };

    await expect(
      exchangeContaAzulAuthorizationCode(config, {
        code: "code-1",
        fetchImpl,
        now: new Date("2026-05-24T00:00:00.000Z"),
      }),
    ).resolves.toMatchObject({
      accessToken: "access-1",
      refreshToken: "refresh-1",
      tokenType: "Bearer",
      expiresAt: "2026-05-24T01:00:00.000Z",
    });
    expect(requests).toEqual([
      {
        url: "https://auth.contaazul.com/oauth2/token",
        method: "POST",
        authorization: `Basic ${btoa("client-id:client-secret")}`,
        contentType: "application/x-www-form-urlencoded",
        body: `code=code-1&grant_type=authorization_code&redirect_uri=${encodeURIComponent(
          config.redirectUri,
        )}`,
      },
    ]);
  });

  it("refreshes access tokens and preserves the rotated refresh token", async () => {
    const requests: string[] = [];
    const fetchImpl: typeof fetch = async (_input, init) => {
      requests.push(String(init?.body));
      return Response.json({
        access_token: "access-2",
        refresh_token: "refresh-2",
        expires_in: 1800,
        token_type: "Bearer",
      });
    };

    await expect(
      refreshContaAzulAccessToken(config, {
        refreshToken: "refresh-1",
        fetchImpl,
        now: new Date("2026-05-24T00:00:00.000Z"),
      }),
    ).resolves.toMatchObject({
      accessToken: "access-2",
      refreshToken: "refresh-2",
      expiresAt: "2026-05-24T00:30:00.000Z",
    });
    expect(requests).toEqual([
      "refresh_token=refresh-1&grant_type=refresh_token",
    ]);
  });

  it("surfaces invalid refresh grants for reconnect handling", async () => {
    await expect(
      refreshContaAzulAccessToken(config, {
        refreshToken: "refresh-1",
        fetchImpl: invalidGrantFetch,
      }),
    ).rejects.toMatchObject({
      status: 400,
      code: "invalid_grant",
    });

    try {
      await refreshContaAzulAccessToken(config, {
        refreshToken: "refresh-1",
        fetchImpl: invalidGrantFetch,
      });
      throw new Error("expected refresh to fail");
    } catch (error) {
      expect(error).toBeInstanceOf(ContaAzulOAuthError);
      expect(isContaAzulInvalidGrantError(error)).toBe(true);
    }
  });

  it("classifies refresh failures as action-required reconnect states", () => {
    expect(
      buildContaAzulRefreshFailurePolicy(
        new ContaAzulOAuthError({
          status: 400,
          code: "invalid_grant",
          description: "refresh-token-secret revoked",
        }),
      ),
    ).toEqual({
      status: "ACTION_REQUIRED",
      message:
        "Conta Azul revogou ou expirou o refresh token. Reconecte a integração.",
      reason: "invalid_grant",
      failure: {
        code: "reconnect_required",
        httpStatus: 400,
        providerCode: "invalid_grant",
        providerMessage: null,
      },
    });

    expect(
      buildContaAzulRefreshFailurePolicy(
        new Error("upstream leaked token refresh-token-secret"),
      ),
    ).toEqual({
      status: "ACTION_REQUIRED",
      message:
        "Falha ao renovar token OAuth da Conta Azul. Reconecte a integração.",
      reason: "refresh_failed",
      failure: {
        code: "oauth_refresh_failed",
        httpStatus: null,
        providerCode: null,
        providerMessage: null,
      },
    });
  });

  it("serializes token bundles for encrypted storage without losing rotation data", () => {
    const serialized = serializeContaAzulTokenBundle({
      accessToken: "access-1",
      refreshToken: "refresh-2",
      tokenType: "Bearer",
      expiresIn: 3600,
      expiresAt: "2026-05-24T01:00:00.000Z",
      scopes: ["openid", "profile"],
    });

    expect(parseContaAzulTokenBundle(serialized)).toEqual({
      accessToken: "access-1",
      refreshToken: "refresh-2",
      tokenType: "Bearer",
      expiresIn: 3600,
      expiresAt: "2026-05-24T01:00:00.000Z",
      scopes: ["openid", "profile"],
    });
    expect(() => parseContaAzulTokenBundle("{}")).toThrow(
      "Credenciais OAuth da Conta Azul inválidas",
    );
  });

  it("requires Conta Azul OAuth environment configuration", () => {
    expect(() => getContaAzulOAuthConfig({})).toThrow(
      "CONTA_AZUL_CLIENT_ID não configurado",
    );
    expect(() =>
      getContaAzulOAuthConfig({
        CONTA_AZUL_CLIENT_ID: "client-id",
        CONTA_AZUL_CLIENT_SECRET: "client-secret",
        CONTA_AZUL_OAUTH_REDIRECT_URI: config.redirectUri,
        INTEGRATIONS_MASTER_KEY: "state-secret",
      }),
    ).not.toThrow();
  });

  it("derives the redirect URL from the API's address unless one is configured", () => {
    expect(
      resolveContaAzulRedirectUri({ API_URL: "https://lab.example.com/" }),
    ).toBe(
      "https://lab.example.com/api/integrations/conta-azul/oauth/callback",
    );
    expect(
      resolveContaAzulRedirectUri({
        API_URL: "https://lab.example.com",
        CONTA_AZUL_OAUTH_REDIRECT_URI: " https://proxy.example.com/cb ",
      }),
    ).toBe("https://proxy.example.com/cb");
    expect(resolveContaAzulRedirectUri({})).toBe(
      "http://localhost:3000/api/integrations/conta-azul/oauth/callback",
    );
  });

  it("supplies the server's own application only when both values are set", () => {
    expect(getServerContaAzulCredentials({})).toBeNull();
    expect(
      getServerContaAzulCredentials({ CONTA_AZUL_CLIENT_ID: "client-id" }),
    ).toBeNull();
    expect(
      getServerContaAzulCredentials({
        CONTA_AZUL_CLIENT_ID: " client-id ",
        CONTA_AZUL_CLIENT_SECRET: "client-secret",
      }),
    ).toEqual({ clientId: "client-id", clientSecret: "client-secret" });
  });

  it("checks credentials by redeeming a code that cannot exist", async () => {
    const requests: Array<{ authorization: string | null; body: string }> = [];
    const answer =
      (status: number, body: unknown): typeof fetch =>
      async (_url, init) => {
        requests.push({
          authorization: new Headers(init?.headers).get("authorization"),
          body: String(init?.body),
        });
        return Response.json(body, { status });
      };
    const credentials = { clientId: "client-id", clientSecret: "secret" };
    const redirectUri = config.redirectUri;

    await expect(
      checkContaAzulAppCredentials({
        credentials,
        redirectUri,
        fetchImpl: answer(400, { error: "invalid_client" }),
      }),
    ).resolves.toBe("rejected");
    await expect(
      checkContaAzulAppCredentials({
        credentials,
        redirectUri,
        fetchImpl: answer(400, { error: "invalid_grant" }),
      }),
    ).resolves.toBe("accepted");
    await expect(
      checkContaAzulAppCredentials({
        credentials,
        redirectUri,
        fetchImpl: answer(503, { message: "unavailable" }),
      }),
    ).resolves.toBe("unverified");
    await expect(
      checkContaAzulAppCredentials({
        credentials,
        redirectUri,
        fetchImpl: async () => {
          throw new TypeError("fetch failed");
        },
      }),
    ).resolves.toBe("unverified");

    expect(requests[0]?.authorization).toBe(
      `Basic ${btoa("client-id:secret")}`,
    );
    const body = new URLSearchParams(requests[0]?.body);
    expect(body.get("grant_type")).toBe("authorization_code");
    expect(body.get("code")).toBe("calibrafacil-credential-check");
    expect(body.get("redirect_uri")).toBe(redirectUri);
  });

  it("asks for the application again when a refresh finds none", () => {
    expect(
      buildContaAzulRefreshFailurePolicy(new ContaAzulAppMissingError()),
    ).toEqual({
      status: "ACTION_REQUIRED",
      reason: "app_missing",
      message:
        "Nenhum aplicativo Conta Azul configurado. Cadastre o Client ID e o Client Secret em Configurações → Integrações. Depois, reconecte a integração.",
      failure: {
        code: "oauth_app_missing",
        httpStatus: null,
        providerCode: null,
        providerMessage: null,
      },
    });
  });
});
