import { describe, expect, it } from "vitest";
import {
  createOAuthState,
  oauthApp,
  oauthAppStates,
  oauthEnvironment,
  oauthReturnUrl,
  parseTokenBundle,
  readOAuthState,
  serializeTokenBundle,
} from "./accounting-auth";

const env = {
  API_URL: "https://api.lab.test/",
  APP_URL: "https://app.lab.test",
  INTEGRATIONS_MASTER_KEY: "dGVzdC1tYXN0ZXIta2V5LXRlc3QtbWFzdGVyLWtleSE=",
  QUICKBOOKS_CLIENT_ID: "qb-id",
  QUICKBOOKS_CLIENT_SECRET: "qb-secret",
  QUICKBOOKS_ENVIRONMENT: "sandbox",
};

const now = new Date("2026-12-15T12:00:00.000Z");

const input = {
  provider: "xero" as const,
  organizationId: "org-1",
  userId: "user-1",
  sessionId: "session-1",
  unitId: 3,
  returnTo: "/dashboard/settings/integrations",
};

describe("accounting OAuth", () => {
  it("signs a state that only the same provider reads back within ten minutes", () => {
    const state = createOAuthState(input, env, now);
    expect(readOAuthState(state, "xero", env, now)).toMatchObject(input);
    expect(readOAuthState(state, "quickbooks_online", env, now)).toBeNull();
    expect(
      readOAuthState(state, "xero", env, new Date(now.getTime() + 11 * 60_000)),
    ).toBeNull();
    const [payload, signature] = state.split(".");
    const forged = Buffer.from(
      JSON.stringify({
        ...input,
        organizationId: "org-2",
        issuedAt: now.getTime(),
        nonce: "n",
      }),
    ).toString("base64url");
    expect(
      readOAuthState(`${forged}.${signature}`, "xero", env, now),
    ).toBeNull();
    expect(
      readOAuthState(`${payload}.x${signature}`, "xero", env, now),
    ).toBeNull();
    expect(
      readOAuthState(state, "xero", { INTEGRATIONS_MASTER_KEY: "other" }, now),
    ).toBeNull();
  });

  it("reads the server's applications and their addresses", () => {
    expect(oauthApp("quickbooks_online", env)).toEqual({
      clientId: "qb-id",
      clientSecret: "qb-secret",
      redirectUri:
        "https://api.lab.test/api/einvoice-delivery/oauth/quickbooks_online/callback",
    });
    expect(oauthApp("xero", env)).toBeNull();
    expect(oauthEnvironment("quickbooks_online", env)).toBe("sandbox");
    expect(oauthEnvironment("xero", env)).toBe("production");
    expect(
      oauthApp("xero", {
        ...env,
        XERO_CLIENT_ID: "x",
        XERO_CLIENT_SECRET: "y",
        XERO_OAUTH_REDIRECT_URI: "https://proxy.lab.test/xero",
      })?.redirectUri,
    ).toBe("https://proxy.lab.test/xero");
    expect(oauthAppStates(env)).toEqual([
      {
        provider: "quickbooks_online",
        configured: true,
        redirectUri:
          "https://api.lab.test/api/einvoice-delivery/oauth/quickbooks_online/callback",
        webhookUrl:
          "https://api.lab.test/api/einvoice-delivery/webhooks/quickbooks",
      },
      {
        provider: "xero",
        configured: false,
        redirectUri:
          "https://api.lab.test/api/einvoice-delivery/oauth/xero/callback",
        webhookUrl: "https://api.lab.test/api/einvoice-delivery/webhooks/xero",
      },
    ]);
  });

  it("returns to the settings page with the outcome", () => {
    expect(
      oauthReturnUrl(env, null, { result: "error", reason: "denied" }),
    ).toBe(
      "https://app.lab.test/dashboard/settings/integrations?accountingOAuth=error&reason=denied#einvoice-delivery",
    );
    expect(
      oauthReturnUrl(env, "/dashboard/settings/integrations", {
        result: "connected",
        provider: "xero",
      }),
    ).toContain("accountingOAuth=connected&provider=xero");
  });

  it("stores the token bundle as JSON and refuses anything else", () => {
    const bundle = {
      accessToken: "a",
      refreshToken: "r",
      accessTokenExpiresAt: now.toISOString(),
      refreshTokenExpiresAt: null,
    };
    expect(parseTokenBundle(serializeTokenBundle(bundle))).toEqual(bundle);
    expect(parseTokenBundle("not json")).toBeNull();
    expect(parseTokenBundle(JSON.stringify({ accessToken: "a" }))).toBeNull();
  });
});
