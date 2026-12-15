import { createHmac } from "node:crypto";
import { describe, expect, it } from "vitest";
import { fakeFetch } from "./fake-fetch.testing";
import {
  connectionsOfThisAuthorization,
  exchangeAuthorizationCode,
  listXeroConnections,
  oauthAuthorizationUrl,
  refreshAccessToken,
  revokeToken,
} from "./oauth";
import {
  readQuickBooksWebhook,
  readXeroWebhook,
  verifyIntuitSignature,
  verifyXeroSignature,
} from "./webhooks";

const app = {
  clientId: "client-id",
  clientSecret: "client-secret",
  redirectUri:
    "https://api.example.test/api/einvoice-delivery/oauth/xero/callback",
};

const now = new Date("2026-12-15T12:00:00.000Z");

describe("OAuth 2.0 for QuickBooks Online and Xero", () => {
  it("builds the authorization URLs with the granular Xero scopes", () => {
    const xero = new URL(oauthAuthorizationUrl("xero", app, "signed-state"));
    expect(xero.origin + xero.pathname).toBe(
      "https://login.xero.com/identity/connect/authorize",
    );
    expect(xero.searchParams.get("scope")).toBe(
      "offline_access accounting.invoices accounting.contacts accounting.settings.read accounting.attachments",
    );
    expect(xero.searchParams.get("state")).toBe("signed-state");
    const quickbooks = new URL(
      oauthAuthorizationUrl("quickbooks_online", app, "s"),
    );
    expect(quickbooks.origin).toBe("https://appcenter.intuit.com");
    expect(quickbooks.searchParams.get("scope")).toBe(
      "com.intuit.quickbooks.accounting",
    );
    expect(quickbooks.searchParams.get("redirect_uri")).toBe(app.redirectUri);
  });

  it("exchanges the code with basic auth and keeps the refresh-token expiry", async () => {
    const { fetch, calls } = fakeFetch([
      {
        json: {
          access_token: "at",
          refresh_token: "rt",
          expires_in: 3600,
          x_refresh_token_expires_in: 8_726_400,
        },
      },
    ]);
    const bundle = await exchangeAuthorizationCode(
      "quickbooks_online",
      fetch,
      app,
      "the-code",
      now,
    );
    expect(bundle).toEqual({
      accessToken: "at",
      refreshToken: "rt",
      accessTokenExpiresAt: "2026-12-15T13:00:00.000Z",
      refreshTokenExpiresAt: "2027-03-26T12:00:00.000Z",
    });
    expect(calls[0]?.url).toBe(
      "https://oauth.platform.intuit.com/oauth2/v1/tokens/bearer",
    );
    expect(calls[0]?.headers.get("authorization")).toBe(
      `Basic ${Buffer.from("client-id:client-secret").toString("base64")}`,
    );
    const body = new URLSearchParams(calls[0]?.body);
    expect(body.get("grant_type")).toBe("authorization_code");
    expect(body.get("code")).toBe("the-code");
    expect(body.get("redirect_uri")).toBe(app.redirectUri);
  });

  it("gives Xero refresh tokens sixty days and turns invalid_grant into a rejected credential", async () => {
    const ok = fakeFetch([
      { json: { access_token: "at2", refresh_token: "rt2", expires_in: 1800 } },
    ]);
    const bundle = await refreshAccessToken("xero", ok.fetch, app, "rt", now);
    expect(bundle.refreshTokenExpiresAt).toBe("2027-02-13T12:00:00.000Z");
    expect(new URLSearchParams(ok.calls[0]?.body).get("refresh_token")).toBe(
      "rt",
    );
    const refused = fakeFetch([
      { status: 400, json: { error: "invalid_grant" } },
    ]);
    await expect(
      refreshAccessToken("xero", refused.fetch, app, "rt", now),
    ).rejects.toMatchObject({
      code: "credentials_rejected",
      providerCode: "invalid_grant",
    });
  });

  it("revokes QuickBooks tokens with a JSON body and Xero tokens with a form", async () => {
    const quickbooks = fakeFetch([{ status: 200, text: "" }]);
    await revokeToken("quickbooks_online", quickbooks.fetch, app, "rt");
    expect(JSON.parse(quickbooks.calls[0]?.body ?? "{}")).toEqual({
      token: "rt",
    });
    const xero = fakeFetch([{ status: 200, text: "" }]);
    await revokeToken("xero", xero.fetch, app, "rt");
    expect(new URLSearchParams(xero.calls[0]?.body).get("token")).toBe("rt");
  });

  it("keeps only the organisations of this authorization", async () => {
    const payload = Buffer.from(
      JSON.stringify({ authentication_event_id: "event-2" }),
    ).toString("base64url");
    const token = `header.${payload}.signature`;
    const { fetch } = fakeFetch([
      {
        json: [
          {
            id: "c1",
            tenantId: "t1",
            tenantType: "ORGANISATION",
            tenantName: "Old",
            authEventId: "event-1",
          },
          {
            id: "c2",
            tenantId: "t2",
            tenantType: "ORGANISATION",
            tenantName: "New",
            authEventId: "event-2",
          },
          { id: "c3", tenantId: "t3", tenantType: "PRACTICE" },
        ],
      },
    ]);
    const connections = await listXeroConnections(fetch, token);
    expect(connections).toHaveLength(2);
    expect(
      connectionsOfThisAuthorization(connections, token).map(
        (entry) => entry.tenantId,
      ),
    ).toEqual(["t2"]);
  });
});

describe("accounting webhooks", () => {
  it("checks the Intuit signature and reads CloudEvents", () => {
    const body = JSON.stringify([
      {
        specversion: "1.0",
        id: "e1",
        source: "intuit.dsnBgbseACLLRZNxo2dfc4evmEJdxde58xeeYcZliOU=",
        type: "qbo.invoice.updated.v1",
        time: "2026-12-15T12:00:00Z",
        intuitentityid: "130",
        intuitaccountid: "9130350000000001",
        data: {},
      },
      {
        specversion: "1.0",
        id: "e2",
        type: "qbo.payment.created.v1",
        intuitentityid: "900",
        intuitaccountid: "9130350000000001",
      },
      {
        type: "qbo.customer.updated.v1",
        intuitentityid: "1",
        intuitaccountid: "x",
      },
    ]);
    const signature = createHmac("sha256", "verifier")
      .update(body)
      .digest("base64");
    expect(verifyIntuitSignature("verifier", body, signature)).toBe(true);
    expect(verifyIntuitSignature("verifier", `${body} `, signature)).toBe(
      false,
    );
    expect(verifyIntuitSignature("verifier", body, null)).toBe(false);
    expect(readQuickBooksWebhook(body)).toEqual([
      { account: "9130350000000001", entity: "invoice", id: "130" },
      { account: "9130350000000001", entity: "payment", id: "900" },
    ]);
  });

  it("checks the Xero signature, including the empty intent-to-receive body", () => {
    const intent = JSON.stringify({
      events: [],
      firstEventSequence: 0,
      lastEventSequence: 0,
      entropy: "ABCDEF",
    });
    const signature = createHmac("sha256", "webhook-key")
      .update(intent)
      .digest("base64");
    expect(verifyXeroSignature("webhook-key", intent, signature)).toBe(true);
    expect(verifyXeroSignature("other-key", intent, signature)).toBe(false);
    expect(readXeroWebhook(intent)).toEqual([]);
    const body = JSON.stringify({
      events: [
        {
          resourceUrl: "https://api.xero.com/api.xro/2.0/Invoices/i-1",
          resourceId: "i-1",
          eventDateUtc: "2026-12-15T12:00:00.000",
          eventType: "UPDATE",
          eventCategory: "INVOICE",
          tenantId: "t1",
          tenantType: "ORGANISATION",
        },
        { resourceId: "c-1", eventCategory: "CONTACT", tenantId: "t1" },
      ],
    });
    expect(readXeroWebhook(body)).toEqual([
      { account: "t1", entity: "invoice", id: "i-1" },
    ]);
  });
});

describe("OAuth 2.0 for Fatture in Cloud and Moloni", () => {
  it("asks Fatture in Cloud for the client, invoice, credit-note and settings scopes", () => {
    const url = new URL(oauthAuthorizationUrl("fatture_in_cloud", app, "s"));
    expect(url.origin + url.pathname).toBe(
      "https://api-v2.fattureincloud.it/oauth/authorize",
    );
    expect(url.searchParams.get("scope")).toBe(
      "entity.clients:a issued_documents.invoices:a issued_documents.credit_notes:a settings:r",
    );
    const moloni = new URL(oauthAuthorizationUrl("moloni", app, "s"));
    expect(moloni.origin + moloni.pathname).toBe(
      "https://www.moloni.pt/ac/root/oauth/",
    );
    expect(moloni.searchParams.has("scope")).toBe(false);
    expect(moloni.searchParams.get("state")).toBe("s");
  });

  it("sends the Fatture in Cloud code as JSON with the client credentials in the body", async () => {
    const { fetch, calls } = fakeFetch([
      {
        json: {
          access_token: "at",
          refresh_token: "rt",
          expires_in: 86400,
          token_type: "bearer",
        },
      },
    ]);
    const bundle = await exchangeAuthorizationCode(
      "fatture_in_cloud",
      fetch,
      app,
      "code-1",
      now,
    );
    expect(calls[0]?.method).toBe("POST");
    expect(calls[0]?.headers.get("authorization")).toBeNull();
    expect(JSON.parse(calls[0]?.body ?? "{}")).toEqual({
      grant_type: "authorization_code",
      code: "code-1",
      redirect_uri: app.redirectUri,
      client_id: "client-id",
      client_secret: "client-secret",
    });
    expect(bundle.accessTokenExpiresAt).toBe("2026-12-16T12:00:00.000Z");
    expect(bundle.refreshTokenExpiresAt).toBe("2027-12-15T12:00:00.000Z");
  });

  it("refreshes Moloni tokens with a GET carrying the developer credentials", async () => {
    const { fetch, calls } = fakeFetch([
      { json: { access_token: "at2", refresh_token: "rt2", expires_in: 3600 } },
    ]);
    const bundle = await refreshAccessToken("moloni", fetch, app, "rt", now);
    const url = new URL(calls[0]?.url ?? "");
    expect(calls[0]?.method).toBe("GET");
    expect(url.origin + url.pathname).toBe("https://api.moloni.pt/v1/grant/");
    expect(Object.fromEntries(url.searchParams)).toEqual({
      grant_type: "refresh_token",
      refresh_token: "rt",
      client_id: "client-id",
      client_secret: "client-secret",
    });
    expect(bundle.refreshTokenExpiresAt).toBe("2026-12-29T12:00:00.000Z");
  });

  it("treats a refused Moloni refresh as refused credentials and revokes nothing", async () => {
    const { fetch } = fakeFetch([
      {
        status: 400,
        json: {
          error: "invalid_grant",
          error_description: "Token is no longer valid",
        },
      },
    ]);
    await expect(
      refreshAccessToken("moloni", fetch, app, "old", now),
    ).rejects.toMatchObject({ code: "credentials_rejected" });
    const quiet = fakeFetch([]);
    await revokeToken("moloni", quiet.fetch, app, "rt");
    await revokeToken("fatture_in_cloud", quiet.fetch, app, "rt");
    expect(quiet.calls).toHaveLength(0);
  });
});
