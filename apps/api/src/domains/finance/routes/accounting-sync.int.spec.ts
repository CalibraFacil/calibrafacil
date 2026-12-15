import { createHmac } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { z } from "zod";
import { and, eq, like } from "drizzle-orm";
import { financeEndpoints } from "@calibra-facil/contracts";
import { einvoiceDeliveryEndpoints } from "@calibra-facil/contracts/einvoice-delivery";
import { db } from "@calibra-facil/db";
import {
  accountingContactLink,
  billingDocument,
  billingDocumentItem,
  customer,
  einvoiceConnection,
  einvoiceTransmission,
  financialAuditLog,
  organization,
  organizationEventLog,
} from "@calibra-facil/db/schema";
import type { DeliveryFetch } from "@calibra-facil/einvoice-delivery";
import {
  accountingOAuthCallbackRouter,
  einvoiceDeliveryRouter,
  einvoiceDeliveryWebhookRouter,
  financeRouter,
} from "./index";
import { setDeliveryFetchForTests } from "../einvoice-delivery/connections";
import { setAccountingPdfRendererForTests } from "../einvoice-delivery/accounting-send";
import { encryptedTokenColumns } from "../einvoice-delivery/accounting-auth";
import { processScheduledEInvoiceDelivery } from "../einvoice-delivery/poll";
import { loginAs } from "../../../../test/integration/setup";
import { withStatusRepair } from "../../../../test/integration/state-fixtures";
import { truncateAll } from "../../../../test/integration/db";
import { seedCustomer, seedOrg } from "../../../../test/integration/seed";

const JSON_HEADERS = { "content-type": "application/json" };
const ENV = {
  API_URL: "https://api.lab.test",
  APP_URL: "https://app.lab.test",
  INTEGRATIONS_MASTER_KEY: Buffer.alloc(32, 9).toString("base64"),
  QUICKBOOKS_CLIENT_ID: "qb-client",
  QUICKBOOKS_CLIENT_SECRET: "qb-secret",
  QUICKBOOKS_ENVIRONMENT: "sandbox",
  QUICKBOOKS_WEBHOOK_VERIFIER_TOKEN: "qb-verifier",
  XERO_CLIENT_ID: "xero-client",
  XERO_CLIENT_SECRET: "xero-secret",
  XERO_WEBHOOK_KEY: "xero-webhook-key",
};
const TENANT = "a3b5c7d9-0000-4000-8000-00000000000a";
const REALM = "9130350000000001";

type Reply = { status?: number; json?: unknown; text?: string };
type Route = { match: (url: string, method: string) => boolean; reply: Reply };

function fakeProvider(routes: Route[]) {
  const calls: {
    url: string;
    method: string;
    body: string;
    headers: Headers;
  }[] = [];
  const fetcher: DeliveryFetch = async (input, init) => {
    const url = String(input);
    const method = init?.method ?? "GET";
    const body = init?.body;
    calls.push({
      url,
      method,
      headers: new Headers(init?.headers),
      body:
        typeof body === "string"
          ? body
          : body instanceof Uint8Array
            ? new TextDecoder().decode(body)
            : "",
    });
    const route = routes.find((entry) => entry.match(url, method));
    if (!route) throw new Error(`unexpected ${method} ${url}`);
    const reply = route.reply;
    return new Response(
      reply.text ??
        (reply.json === undefined ? "" : JSON.stringify(reply.json)),
      { status: reply.status ?? 200 },
    );
  };
  return { fetcher, calls };
}

async function parsedBody<TSchema extends z.ZodType>(
  response: Response,
  schema: TSchema,
  expectedStatus = 200,
): Promise<z.output<TSchema>> {
  const body: unknown = await response.json();
  expect(response.status, JSON.stringify(body)).toBe(expectedStatus);
  return schema.parse(body);
}

async function parsedWithHeaders<TSchema extends z.ZodType>(
  response: Response,
  schema: TSchema,
): Promise<{ data: z.output<TSchema>; headers: Headers }> {
  return {
    data: await parsedBody(response, schema),
    headers: response.headers,
  };
}

function request(
  router: typeof financeRouter | typeof einvoiceDeliveryRouter,
  method: "GET" | "POST" | "PUT",
  path: string,
  body?: unknown,
) {
  return router.request(
    path,
    {
      method,
      headers: JSON_HEADERS,
      body: body === undefined ? undefined : JSON.stringify(body),
    },
    ENV,
  );
}

async function seedLab(tag: string) {
  const lab = await seedOrg({ orgId: `org-accounting-${tag}`, role: "admin" });
  await db
    .update(organization)
    .set({
      country: "GB",
      street: "Gauge Lane",
      number: "4",
      city: "Leeds",
      postalCode: "LS1 4AP",
      email: "accounts@lab.example",
    })
    .where(eq(organization.id, lab.orgId));
  const customerId = await seedCustomer({
    labOrganizationId: lab.orgId,
    name: "Northern Engineering Ltd",
  });
  await db
    .update(customer)
    .set({
      country: "GB",
      address: {
        street: "Mill Road",
        number: "12",
        city: "York",
        postalCode: "YO1 7HH",
        country: "GB",
      },
    })
    .where(eq(customer.id, customerId));
  return { ...lab, customerId };
}

async function issuedDocument(lab: {
  orgId: string;
  unitId: number;
  userId: string;
  customerId: number;
}) {
  const [document] = await db
    .insert(billingDocument)
    .values({
      organizationId: lab.orgId,
      customerId: lab.customerId,
      unitId: lab.unitId,
      dueDate: new Date("2027-01-31T00:00:00.000Z"),
      currency: "GBP",
      subtotalCents: 20_000,
      totalCents: 20_000,
      createdBy: lab.userId,
      updatedBy: lab.userId,
    })
    .returning({ id: billingDocument.id });
  if (!document) throw new Error("seed: billing document insert failed");
  await db.insert(billingDocumentItem).values({
    organizationId: lab.orgId,
    documentId: document.id,
    description: "Calibration of a balance",
    quantity: 1,
    unitPriceCents: 20_000,
    totalCents: 20_000,
    sortOrder: 0,
  });
  await parsedBody(
    await request(financeRouter, "PUT", `/documents/${document.id}`, {
      resetTaxes: true,
    }),
    financeEndpoints.updateDocument.response,
  );
  const issued = await parsedBody(
    await request(financeRouter, "POST", `/documents/${document.id}/issue`),
    financeEndpoints.issueDocument.response,
  );
  return { id: document.id, number: issued.data.documentNumber ?? "" };
}

async function startOAuth(
  provider: "xero" | "quickbooks_online",
  unitId: number,
) {
  const { data: started, headers } = await parsedWithHeaders(
    await request(einvoiceDeliveryRouter, "POST", `/oauth/${provider}/start`, {
      unitId,
      returnTo: "/dashboard/settings/integrations",
    }),
    einvoiceDeliveryEndpoints.startAccountingOAuth.response,
  );
  const state = new URL(started.data.url).searchParams.get("state") ?? "";
  expect(state).not.toBe("");
  const setCookie = headers.get("set-cookie") ?? "";
  const cookie = setCookie.split(";")[0] ?? "";
  expect(cookie).toMatch(/^calibra_accounting_oauth=[\w-]{43}$/);
  return { url: new URL(started.data.url), state, cookie, setCookie };
}

function callback(
  provider: string,
  query: Record<string, string>,
  cookie?: string,
) {
  return accountingOAuthCallbackRouter.request(
    `/${provider}/callback?${new URLSearchParams(query).toString()}`,
    { method: "GET", headers: cookie ? { cookie } : {} },
    ENV,
  );
}

const tokens: Route = {
  match: (url, method) =>
    method === "POST" &&
    (url === "https://identity.xero.com/connect/token" ||
      url === "https://oauth.platform.intuit.com/oauth2/v1/tokens/bearer"),
  reply: {
    json: {
      access_token: "access-1",
      refresh_token: "refresh-1",
      expires_in: 1800,
      x_refresh_token_expires_in: 8_726_400,
    },
  },
};

function signed(secret: string, body: string) {
  return createHmac("sha256", secret).update(body).digest("base64");
}

describe(
  "accounting hand-off to Xero and QuickBooks Online",
  { timeout: 30_000 },
  () => {
    beforeEach(async () => {
      await truncateAll();
      setAccountingPdfRendererForTests(async (_organizationId, row) => ({
        fileName: `${row.documentNumber}.pdf`,
        bytes: new TextEncoder().encode("%PDF-1.7 test"),
      }));
    });
    afterEach(() => {
      setDeliveryFetchForTests(null);
      setAccountingPdfRendererForTests(null);
    });

    it("connects Xero through OAuth, waits for the mapping, posts the invoice with its PDF, reuses the contact and follows it to paid", async () => {
      const lab = await seedLab("xero");
      loginAs({ userId: lab.userId, organizationId: lab.orgId });
      const provider = fakeProvider([
        tokens,
        {
          match: (url) => url === "https://api.xero.com/connections",
          reply: {
            json: [
              {
                id: "conn-1",
                tenantId: TENANT,
                tenantType: "ORGANISATION",
                tenantName: "Gauge Lab Ltd",
              },
            ],
          },
        },
        {
          match: (url) => url.includes("/api.xro/2.0/Accounts"),
          reply: { json: { Accounts: [{ Code: "200", Name: "Sales" }] } },
        },
        {
          match: (url) => url.includes("/api.xro/2.0/TaxRates"),
          reply: {
            json: {
              TaxRates: [
                {
                  TaxType: "OUTPUT2",
                  Name: "20% (VAT on Income)",
                  EffectiveRate: "20",
                },
              ],
            },
          },
        },
        {
          match: (url, method) =>
            method === "GET" && url.includes("/Contacts?"),
          reply: { json: { Contacts: [] } },
        },
        {
          match: (url, method) => method === "PUT" && url.endsWith("/Contacts"),
          reply: { json: { Contacts: [{ ContactID: "contact-1" }] } },
        },
        {
          match: (url, method) =>
            method === "GET" && url.includes("/Invoices?InvoiceNumbers="),
          reply: { json: { Invoices: [] } },
        },
        {
          match: (url, method) => method === "PUT" && url.endsWith("/Invoices"),
          reply: {
            json: {
              Invoices: [
                { InvoiceID: "inv-1", Status: "AUTHORISED", TotalTax: 40 },
              ],
            },
          },
        },
        {
          match: (url, method) =>
            method === "PUT" && url.includes("/Attachments/"),
          reply: { json: { Attachments: [{ AttachmentID: "att-1" }] } },
        },
        {
          match: (url, method) =>
            method === "GET" && url.endsWith("/Invoices/inv-1"),
          reply: {
            json: {
              Invoices: [
                {
                  InvoiceID: "inv-1",
                  Status: "PAID",
                  TotalTax: 40,
                  FullyPaidOnDate: "/Date(1797292800000+0000)/",
                },
              ],
            },
          },
        },
      ]);
      setDeliveryFetchForTests(provider.fetcher);

      const { url, state, cookie, setCookie } = await startOAuth(
        "xero",
        lab.unitId,
      );
      expect(setCookie).toContain(
        "Path=/api/einvoice-delivery/oauth/xero/callback",
      );
      expect(setCookie).toContain("Max-Age=600");
      expect(setCookie).toContain("HttpOnly");
      expect(setCookie).toContain("Secure");
      expect(setCookie).toContain("SameSite=Lax");
      expect(state).not.toContain(cookie.split("=")[1] ?? "-");
      expect(url.origin + url.pathname).toBe(
        "https://login.xero.com/identity/connect/authorize",
      );
      expect(url.searchParams.get("redirect_uri")).toBe(
        "https://api.lab.test/api/einvoice-delivery/oauth/xero/callback",
      );

      const back = await callback("xero", { code: "code-1", state }, cookie);
      expect(back.status).toBe(302);
      expect(back.headers.get("set-cookie")).toMatch(
        /^calibra_accounting_oauth=; Max-Age=0; .*Path=\/api\/einvoice-delivery\/oauth\/xero\/callback/,
      );
      expect(back.headers.get("location")).toBe(
        "https://app.lab.test/dashboard/settings/integrations?accountingOAuth=connected&provider=xero#einvoice-delivery",
      );
      const tokenCall = provider.calls.find((call) =>
        call.url.endsWith("/connect/token"),
      );
      expect(new URLSearchParams(tokenCall?.body).get("code")).toBe("code-1");

      const overview = await parsedBody(
        await request(einvoiceDeliveryRouter, "GET", "/connections"),
        einvoiceDeliveryEndpoints.listConnections.response,
      );
      const connection = overview.data[0];
      expect(connection).toMatchObject({
        provider: "xero",
        channel: "xero",
        status: "ACTIVE",
        accountName: "Gauge Lab Ltd",
        secretHint: null,
        webhookUrl: null,
      });
      expect(connection?.authorizationExpiresAt).not.toBeNull();
      expect(
        overview.oauthApps.map((app) => [app.provider, app.configured]),
      ).toEqual([
        ["quickbooks_online", true],
        ["xero", true],
        ["fatture_in_cloud", false],
        ["moloni", false],
      ]);
      const [stored] = await db
        .select()
        .from(einvoiceConnection)
        .where(eq(einvoiceConnection.organizationId, lab.orgId));
      expect(stored?.remoteAccountId).toBe(TENANT);
      expect(stored?.encryptedSecret).not.toContain("refresh-1");

      const document = await issuedDocument(lab);
      const before = await parsedBody(
        await request(
          financeRouter,
          "GET",
          `/documents/${document.id}/einvoice-delivery`,
        ),
        einvoiceDeliveryEndpoints.getDocumentDelivery.response,
      );
      const option = before.data.channels.find(
        (entry) => entry.channel === "xero",
      );
      expect(option?.block).toBe("mapping_missing");
      expect(option?.problems).toContain("account");

      const options = await parsedBody(
        await request(
          einvoiceDeliveryRouter,
          "GET",
          `/connections/${connection?.id}/accounting-options`,
        ),
        einvoiceDeliveryEndpoints.getAccountingOptions.response,
      );
      expect(options.data.accounts).toEqual([
        { id: "200", name: "200 · Sales" },
      ]);
      expect(options.data.taxCodes[0]?.id).toBe("OUTPUT2");
      expect(options.data.taxKeys).toContain("VAT:standard:20");

      if (connection?.config.provider !== "xero") throw new Error("not xero");
      await parsedBody(
        await request(
          einvoiceDeliveryRouter,
          "PUT",
          `/connections/${connection.id}`,
          {
            environment: "sandbox",
            config: {
              ...connection.config,
              tenantId: "ffffffff-0000-4000-8000-000000000000",
              accountCode: "200",
              taxTypes: { "VAT:standard:20": "OUTPUT2" },
            },
          },
        ),
        einvoiceDeliveryEndpoints.updateConnection.response,
      );
      const [saved] = await db
        .select()
        .from(einvoiceConnection)
        .where(eq(einvoiceConnection.id, connection.id));
      expect(saved?.environment).toBe("production");
      expect(saved?.config).toMatchObject({
        tenantId: TENANT,
        accountCode: "200",
      });

      const sent = await parsedBody(
        await request(
          financeRouter,
          "POST",
          `/documents/${document.id}/einvoice-delivery`,
          {
            channel: "xero",
          },
        ),
        einvoiceDeliveryEndpoints.sendDocument.response,
      );
      const transmission = sent.data.transmissions[0];
      expect(transmission).toMatchObject({
        provider: "xero",
        status: "DELIVERED",
        providerReference: "inv-1",
        providerTaxCents: 4_000,
        format: "xero-json",
      });
      expect(sent.data.taxCents).toBe(4_000);
      const invoiceCall = provider.calls.find(
        (call) => call.method === "PUT" && call.url.endsWith("/Invoices"),
      );
      expect(invoiceCall?.headers.get("xero-tenant-id")).toBe(TENANT);
      expect(invoiceCall?.headers.get("authorization")).toBe("Bearer access-1");
      expect(invoiceCall?.headers.get("idempotency-key")).toBe(
        transmission?.publicId,
      );
      expect(JSON.parse(invoiceCall?.body ?? "{}").Invoices[0]).toMatchObject({
        Type: "ACCREC",
        InvoiceNumber: document.number,
        LineItems: [{ AccountCode: "200", TaxType: "OUTPUT2", TaxAmount: 40 }],
      });
      expect(
        provider.calls.some((call) => call.url.includes("/Attachments/")),
      ).toBe(true);
      const links = await db
        .select()
        .from(accountingContactLink)
        .where(eq(accountingContactLink.customerId, lab.customerId));
      expect(links.map((link) => link.remoteId)).toEqual(["contact-1"]);

      const contactCalls = provider.calls.filter((call) =>
        call.url.includes("/Contacts"),
      ).length;
      const second = await issuedDocument(lab);
      await parsedBody(
        await request(
          financeRouter,
          "POST",
          `/documents/${second.id}/einvoice-delivery`,
          {
            channel: "xero",
          },
        ),
        einvoiceDeliveryEndpoints.sendDocument.response,
      );
      expect(
        provider.calls.filter((call) => call.url.includes("/Contacts")).length,
      ).toBe(contactCalls);

      await processScheduledEInvoiceDelivery({
        env: ENV,
        now: new Date(Date.now() + 2 * 86_400_000),
      });
      const [paid] = await db
        .select()
        .from(einvoiceTransmission)
        .where(eq(einvoiceTransmission.billingDocumentId, document.id));
      expect(paid?.status).toBe("PAID");
      const actions = await db
        .select({ action: financialAuditLog.action })
        .from(financialAuditLog)
        .where(
          and(
            eq(financialAuditLog.entityId, String(document.id)),
            like(financialAuditLog.action, "document.accounting_%"),
          ),
        );
      expect(actions.map((row) => row.action)).toEqual([
        "document.accounting_queued",
        "document.accounting_delivered",
        "document.accounting_paid",
      ]);
      const events = await db
        .select({ action: organizationEventLog.action })
        .from(organizationEventLog)
        .where(eq(organizationEventLog.organizationId, lab.orgId));
      expect(events.map((row) => row.action)).toEqual(
        expect.arrayContaining([
          "einvoice_delivery.oauth_started",
          "einvoice_delivery.connected",
          "einvoice_delivery.updated",
        ]),
      );
    });

    it("binds the QuickBooks callback to the browser and the session that started it, keeps the realm and refreshes the token only when it expires", async () => {
      const lab = await seedLab("qbo");
      loginAs({ userId: lab.userId, organizationId: lab.orgId });
      const provider = fakeProvider([
        tokens,
        {
          match: (url) =>
            url.includes(`/v3/company/${REALM}/companyinfo/${REALM}`),
          reply: {
            json: {
              CompanyInfo: { CompanyName: "Gauge Lab UK", Country: "GB" },
            },
          },
        },
        {
          match: (url) =>
            url === "https://developer.api.intuit.com/v2/oauth2/tokens/revoke",
          reply: { status: 200, text: "" },
        },
      ]);
      setDeliveryFetchForTests(provider.fetcher);

      const { state, cookie } = await startOAuth(
        "quickbooks_online",
        lab.unitId,
      );
      const { cookie: otherCookie } = await startOAuth(
        "quickbooks_online",
        lab.unitId,
      );
      expect(otherCookie).not.toBe(cookie);
      const query = { code: "code-1", state, realmId: REALM };

      const withoutCookie = await callback("quickbooks_online", query);
      expect(withoutCookie.headers.get("location")).toContain(
        "accountingOAuth=error&reason=invalid_state",
      );
      const withOtherCookie = await callback(
        "quickbooks_online",
        query,
        otherCookie,
      );
      expect(withOtherCookie.headers.get("location")).toContain(
        "accountingOAuth=error&reason=invalid_state",
      );
      loginAs({ userId: "someone-else", organizationId: lab.orgId });
      const stranger = await callback("quickbooks_online", query, cookie);
      expect(stranger.headers.get("location")).toContain(
        "accountingOAuth=error&reason=invalid_state",
      );
      loginAs({ userId: lab.userId, organizationId: "org-accounting-other" });
      const otherLab = await callback("quickbooks_online", query, cookie);
      expect(otherLab.headers.get("location")).toContain(
        "accountingOAuth=error&reason=invalid_state",
      );
      expect(provider.calls).toHaveLength(0);

      loginAs({ userId: lab.userId, organizationId: lab.orgId });
      const denied = await callback(
        "quickbooks_online",
        { error: "access_denied", state },
        cookie,
      );
      expect(denied.headers.get("location")).toContain("reason=denied");

      const back = await callback("quickbooks_online", query, cookie);
      expect(back.headers.get("location")).toContain(
        "accountingOAuth=connected",
      );
      const [row] = await db
        .select()
        .from(einvoiceConnection)
        .where(eq(einvoiceConnection.organizationId, lab.orgId));
      expect(row).toMatchObject({
        provider: "quickbooks_online",
        environment: "sandbox",
        remoteAccountId: REALM,
        accountName: "Gauge Lab UK",
      });
      expect(row?.config).toMatchObject({
        realmId: REALM,
        companyCountry: "GB",
        salesTax: "codes",
      });
      if (!row || row.config.provider !== "quickbooks_online")
        throw new Error("not qbo");

      await parsedBody(
        await request(einvoiceDeliveryRouter, "PUT", `/connections/${row.id}`, {
          environment: "production",
          config: { ...row.config, realmId: "other-realm", itemId: "21" },
        }),
        einvoiceDeliveryEndpoints.updateConnection.response,
      );
      const [updated] = await db
        .select()
        .from(einvoiceConnection)
        .where(eq(einvoiceConnection.id, row.id));
      expect(updated?.config).toMatchObject({ realmId: REALM, itemId: "21" });
      expect(updated?.remoteAccountId).toBe(REALM);

      const tokenCalls = () =>
        provider.calls.filter((call) => call.url.endsWith("/tokens/bearer"))
          .length;
      const exchanged = tokenCalls();
      await parsedBody(
        await request(
          einvoiceDeliveryRouter,
          "POST",
          `/connections/${row.id}/test`,
        ),
        einvoiceDeliveryEndpoints.testConnection.response,
      );
      expect(tokenCalls()).toBe(exchanged);

      await db
        .update(einvoiceConnection)
        .set(
          encryptedTokenColumns(
            {
              accessToken: "stale",
              refreshToken: "refresh-1",
              accessTokenExpiresAt: new Date(Date.now() - 60_000).toISOString(),
              refreshTokenExpiresAt: new Date(
                Date.now() + 86_400_000,
              ).toISOString(),
            },
            ENV,
          ),
        )
        .where(eq(einvoiceConnection.id, row.id));
      await parsedBody(
        await request(
          einvoiceDeliveryRouter,
          "POST",
          `/connections/${row.id}/test`,
        ),
        einvoiceDeliveryEndpoints.testConnection.response,
      );
      expect(tokenCalls()).toBe(exchanged + 1);
      const refresh = provider.calls
        .filter((call) => call.url.endsWith("/tokens/bearer"))
        .pop();
      expect(new URLSearchParams(refresh?.body).get("grant_type")).toBe(
        "refresh_token",
      );
      expect(provider.calls.at(-1)?.headers.get("authorization")).toBe(
        "Bearer access-1",
      );

      const disconnected = await parsedBody(
        await request(
          einvoiceDeliveryRouter,
          "POST",
          `/connections/${row.id}/disconnect`,
        ),
        einvoiceDeliveryEndpoints.disconnect.response,
      );
      expect(disconnected.data.status).toBe("DISABLED");
      const revoke = provider.calls.find((call) =>
        call.url.endsWith("/tokens/revoke"),
      );
      expect(JSON.parse(revoke?.body ?? "{}")).toEqual({ token: "refresh-1" });
      const [cleared] = await db
        .select()
        .from(einvoiceConnection)
        .where(eq(einvoiceConnection.id, row.id));
      expect(cleared?.encryptedSecret).toBeNull();
    });

    it("moves a connection whose refresh token was refused to reconnection needed", async () => {
      const lab = await seedLab("refused");
      loginAs({ userId: lab.userId, organizationId: lab.orgId });
      const provider = fakeProvider([
        {
          match: (url) => url === "https://identity.xero.com/connect/token",
          reply: { status: 400, json: { error: "invalid_grant" } },
        },
      ]);
      setDeliveryFetchForTests(provider.fetcher);
      const [row] = await db
        .insert(einvoiceConnection)
        .values({
          id: "conn-refused",
          organizationId: lab.orgId,
          unitId: lab.unitId,
          provider: "xero",
          channel: "xero",
          environment: "production",
          status: "ACTIVE",
          remoteAccountId: TENANT,
          config: {
            provider: "xero",
            tenantId: TENANT,
            tenants: [{ id: TENANT, name: "Gauge Lab Ltd" }],
            accountCode: "200",
            taxTypes: {},
            invoiceStatus: "AUTHORISED",
            attachPdf: false,
            allocateCreditNotes: false,
          },
          createdBy: lab.userId,
          ...encryptedTokenColumns(
            {
              accessToken: "stale",
              refreshToken: "revoked",
              accessTokenExpiresAt: new Date(Date.now() - 60_000).toISOString(),
              refreshTokenExpiresAt: null,
            },
            ENV,
          ),
        })
        .returning();
      const tested = await parsedBody(
        await request(
          einvoiceDeliveryRouter,
          "POST",
          `/connections/${row?.id}/test`,
        ),
        einvoiceDeliveryEndpoints.testConnection.response,
      );
      expect(tested.data.status).toBe("ACTION_REQUIRED");
      expect(tested.data.lastValidationError).toContain("invalid_grant");
    });

    it("answers the webhooks only with a valid signature and schedules a poll of the changed document", async () => {
      const lab = await seedLab("hooks");
      const [connection] = await db
        .insert(einvoiceConnection)
        .values({
          id: "conn-hooks",
          organizationId: lab.orgId,
          unitId: lab.unitId,
          provider: "quickbooks_online",
          channel: "quickbooks_online",
          environment: "sandbox",
          status: "ACTIVE",
          remoteAccountId: REALM,
          config: {
            provider: "quickbooks_online",
            realmId: REALM,
            companyCountry: "GB",
            itemId: "21",
            salesTax: "codes",
            taxCodes: {},
            attachPdf: false,
          },
          createdBy: lab.userId,
        })
        .returning();
      const [document] = await db
        .insert(billingDocument)
        .values({
          organizationId: lab.orgId,
          customerId: lab.customerId,
          unitId: lab.unitId,
          dueDate: new Date("2027-01-31T00:00:00.000Z"),
          currency: "GBP",
          subtotalCents: 100,
          totalCents: 100,
          createdBy: lab.userId,
          updatedBy: lab.userId,
        })
        .returning({ id: billingDocument.id });
      const later = new Date(Date.now() + 86_400_000);
      await db.insert(einvoiceTransmission).values({
        organizationId: lab.orgId,
        unitId: lab.unitId,
        connectionId: connection?.id ?? "",
        provider: "quickbooks_online",
        channel: "quickbooks_online",
        environment: "sandbox",
        billingDocumentId: document?.id,
        documentNumber: "INV-1",
        format: "quickbooks-json",
        status: "QUEUED",
        payload: "{}",
        payloadSha256: "a".repeat(64),
        fileName: "INV-1.quickbooks-json",
        mimeType: "application/json",
        requestedBy: lab.userId,
      });
      await withStatusRepair((tx) =>
        tx
          .update(einvoiceTransmission)
          .set({
            status: "DELIVERED",
            providerReference: "130",
            nextPollAt: later,
          })
          .where(eq(einvoiceTransmission.connectionId, "conn-hooks")),
      );

      const body = JSON.stringify([
        {
          specversion: "1.0",
          id: "evt-1",
          type: "qbo.invoice.updated.v1",
          intuitentityid: "130",
          intuitaccountid: REALM,
          data: {},
        },
      ]);
      const hook = (signature: string | null) =>
        einvoiceDeliveryWebhookRouter.request(
          "/quickbooks",
          {
            method: "POST",
            headers: signature
              ? {
                  "content-type": "application/json",
                  "intuit-signature": signature,
                }
              : { "content-type": "application/json" },
            body,
          },
          ENV,
        );
      expect((await hook(null)).status).toBe(401);
      expect((await hook(signed("wrong", body))).status).toBe(401);
      const accepted = await hook(
        signed(ENV.QUICKBOOKS_WEBHOOK_VERIFIER_TOKEN, body),
      );
      expect(accepted.status).toBe(200);
      const [scheduled] = await db
        .select()
        .from(einvoiceTransmission)
        .where(eq(einvoiceTransmission.connectionId, "conn-hooks"));
      expect(scheduled?.nextPollAt?.getTime()).toBeLessThan(later.getTime());

      const intent = JSON.stringify({
        events: [],
        firstEventSequence: 0,
        lastEventSequence: 0,
        entropy: "QWERTY",
      });
      const xero = (signature: string) =>
        einvoiceDeliveryWebhookRouter.request(
          "/xero",
          {
            method: "POST",
            headers: {
              "content-type": "application/json",
              "x-xero-signature": signature,
            },
            body: intent,
          },
          ENV,
        );
      const ok = await xero(signed(ENV.XERO_WEBHOOK_KEY, intent));
      expect(ok.status).toBe(200);
      expect(await ok.text()).toBe("");
      const refused = await xero(signed("not-the-key", intent));
      expect(refused.status).toBe(401);
      expect(await refused.text()).toBe("");
    });
  },
);
