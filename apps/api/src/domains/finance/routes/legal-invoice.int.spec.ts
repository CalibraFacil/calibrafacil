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
  partyIdentifier,
} from "@calibra-facil/db/schema";
import type { DeliveryFetch } from "@calibra-facil/einvoice-delivery";
import {
  accountingOAuthCallbackRouter,
  einvoiceDeliveryRouter,
  einvoiceDeliveryWebhookRouter,
  financeRouter,
} from "./index";
import { setDeliveryFetchForTests } from "../einvoice-delivery/connections";
import { processScheduledEInvoiceDelivery } from "../einvoice-delivery/poll";
import { loginAs } from "../../../../test/integration/setup";
import { truncateAll } from "../../../../test/integration/db";
import { seedCustomer, seedOrg } from "../../../../test/integration/seed";

const JSON_HEADERS = { "content-type": "application/json" };
const ENV = {
  API_URL: "https://api.lab.test",
  APP_URL: "https://app.lab.test",
  INTEGRATIONS_MASTER_KEY: Buffer.alloc(32, 7).toString("base64"),
  FATTURE_IN_CLOUD_CLIENT_ID: "fic-client",
  FATTURE_IN_CLOUD_CLIENT_SECRET: "fic-secret",
  MOLONI_CLIENT_ID: "moloni-developer",
  MOLONI_CLIENT_SECRET: "moloni-secret",
};

type Reply = { status?: number; json?: unknown; text?: string };
type Route = {
  match: (url: URL, method: string) => boolean;
  reply: () => Reply;
};

function fakeProvider(routes: Route[]) {
  const calls: { url: string; method: string; body: string }[] = [];
  const fetcher: DeliveryFetch = async (input, init) => {
    const url = new URL(String(input));
    const method = init?.method ?? "GET";
    calls.push({
      url: url.toString(),
      method,
      body: typeof init?.body === "string" ? init.body : "",
    });
    const route = routes.find((entry) => entry.match(url, method));
    if (!route) throw new Error(`unexpected ${method} ${url.toString()}`);
    const reply = route.reply();
    return new Response(
      reply.text ??
        (reply.json === undefined ? "" : JSON.stringify(reply.json)),
      { status: reply.status ?? 200 },
    );
  };
  return { fetcher, calls };
}

function at(path: string, method = "GET"): Route["match"] {
  return (url, used) => used === method && url.pathname === path;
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

async function identifier(
  organizationId: string,
  owner:
    | { ownerKind: "organization" }
    | { ownerKind: "customer"; customerId: number },
  scheme: string,
  value: string,
  issuingCountry: string,
) {
  await db.insert(partyIdentifier).values({
    organizationId,
    ...owner,
    scheme,
    value,
    display: value,
    issuingCountry,
    isPrimary: true,
    validationState: "valid",
  });
}

const LABS = {
  IT: {
    seller: ["IT_PIVA", "01234560157"],
    buyer: ["IT_PIVA", "07643520567"],
    city: "Milano",
    postalCode: "20121",
  },
  PT: {
    seller: ["PT_NIF", "509442013"],
    buyer: ["PT_NIF", "501442600"],
    city: "Porto",
    postalCode: "4000-123",
  },
  ES: {
    seller: ["ES_NIF", "B12345674"],
    buyer: ["ES_NIF", "A58818501"],
    city: "Madrid",
    postalCode: "28001",
  },
} as const;

async function seedLab(country: keyof typeof LABS) {
  const setup = LABS[country];
  const lab = await seedOrg({
    orgId: `org-legal-${country.toLowerCase()}`,
    role: "admin",
  });
  await db
    .update(organization)
    .set({
      country,
      street: "Via della Misura",
      number: "3",
      city: setup.city,
      postalCode: setup.postalCode,
      email: "fatture@lab.example",
    })
    .where(eq(organization.id, lab.orgId));
  await identifier(
    lab.orgId,
    { ownerKind: "organization" },
    setup.seller[0],
    setup.seller[1],
    country,
  );
  const customerId = await seedCustomer({
    labOrganizationId: lab.orgId,
    name: "Officine Meccaniche Rossi",
  });
  await db
    .update(customer)
    .set({
      country,
      einvoiceEndpoint: country === "IT" ? "M5UXCR1" : null,
      address: {
        street: "Via Roma",
        number: "10",
        city: setup.city,
        postalCode: setup.postalCode,
        country,
      },
    })
    .where(eq(customer.id, customerId));
  await identifier(
    lab.orgId,
    { ownerKind: "customer", customerId },
    setup.buyer[0],
    setup.buyer[1],
    country,
  );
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
      currency: "EUR",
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
    description: "Calibration of a pressure gauge",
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

async function connectByOAuth(
  provider: "fatture_in_cloud" | "moloni",
  unitId: number,
) {
  const response = await request(
    einvoiceDeliveryRouter,
    "POST",
    `/oauth/${provider}/start`,
    { unitId, returnTo: "/dashboard/settings/integrations" },
  );
  const cookie = (response.headers.get("set-cookie") ?? "").split(";")[0] ?? "";
  const started = await parsedBody(
    response,
    einvoiceDeliveryEndpoints.startAccountingOAuth.response,
  );
  const state = new URL(started.data.url).searchParams.get("state") ?? "";
  const callback = await accountingOAuthCallbackRouter.request(
    `/${provider}/callback?${new URLSearchParams({ code: "code-1", state }).toString()}`,
    { method: "GET", headers: { cookie } },
    ENV,
  );
  expect(callback.status).toBe(302);
  expect(callback.headers.get("location")).toContain(
    "accountingOAuth=connected",
  );
  const [row] = await db
    .select()
    .from(einvoiceConnection)
    .where(eq(einvoiceConnection.provider, provider));
  if (!row) throw new Error("no connection");
  return row;
}

async function send(documentId: number, channel: string) {
  return parsedBody(
    await request(
      financeRouter,
      "POST",
      `/documents/${documentId}/einvoice-delivery`,
      { channel },
    ),
    einvoiceDeliveryEndpoints.sendDocument.response,
  );
}

async function transmissionOf(documentId: number) {
  const [row] = await db
    .select()
    .from(einvoiceTransmission)
    .where(eq(einvoiceTransmission.billingDocumentId, documentId));
  if (!row) throw new Error("no transmission");
  return row;
}

function moloni(endpoint: string): Route["match"] {
  return (url, method) =>
    method === "POST" &&
    url.hostname === "api.moloni.pt" &&
    url.pathname === `/v1/${endpoint}/`;
}

function later(minutes: number) {
  return new Date(Date.now() + minutes * 60_000);
}

describe("legal invoice hand-offs", { timeout: 30_000 }, () => {
  beforeEach(async () => {
    await truncateAll();
  });
  afterEach(() => {
    setDeliveryFetchForTests(null);
  });

  it("issues an Italian invoice through Fatture in Cloud, sends it to the SdI and records the delivery receipt", async () => {
    const lab = await seedLab("IT");
    loginAs({ userId: lab.userId, organizationId: lab.orgId });
    let eiStatus = "processing";
    const provider = fakeProvider([
      {
        match: at("/oauth/token", "POST"),
        reply: () => ({
          json: {
            access_token: "fic-access",
            refresh_token: "fic-refresh",
            expires_in: 86_400,
          },
        }),
      },
      {
        match: at("/user/companies"),
        reply: () => ({
          json: { data: { companies: [{ id: 108061, name: "Taratura Srl" }] } },
        }),
      },
      {
        match: at("/c/108061/subscriptions", "POST"),
        reply: () => ({ json: { data: { id: "SUB230" } } }),
      },
      {
        match: at("/c/108061/info/vat_types"),
        reply: () => ({
          json: {
            data: [
              { id: 1, value: 22, description: "Ordinaria" },
              { id: 12, value: 0, ei_type: "N4", description: "Esente" },
            ],
          },
        }),
      },
      {
        match: at("/c/108061/issued_documents"),
        reply: () => ({ json: { data: [] } }),
      },
      {
        match: at("/c/108061/entities/clients"),
        reply: () => ({ json: { data: [] } }),
      },
      {
        match: at("/c/108061/entities/clients", "POST"),
        reply: () => ({ json: { data: { id: 555 } } }),
      },
      {
        match: at("/c/108061/issued_documents", "POST"),
        reply: () => ({ json: { data: { id: 9001, ei_status: "not_sent" } } }),
      },
      {
        match: at("/c/108061/issued_documents/9001/e_invoice/send", "POST"),
        reply: () => ({ json: { data: {} } }),
      },
      {
        match: at("/c/108061/issued_documents/9001/e_invoice/xml"),
        reply: () => ({ text: '<p:FatturaElettronica versione="FPR12"/>' }),
      },
      {
        match: at("/c/108061/issued_documents/9001"),
        reply: () => ({
          json: {
            data: {
              id: 9001,
              number: 12,
              numeration: "/A",
              ei_status: eiStatus,
              amount_vat: 44,
              entity: { id: 555 },
            },
          },
        }),
      },
    ]);
    setDeliveryFetchForTests(provider.fetcher);
    const connection = await connectByOAuth("fatture_in_cloud", lab.unitId);
    expect(connection.remoteAccountId).toBe("108061");
    expect(connection.config).toMatchObject({ subscriptionId: "SUB230" });

    const options = await parsedBody(
      await request(
        einvoiceDeliveryRouter,
        "GET",
        `/connections/${connection.id}/legal-invoice-options`,
      ),
      einvoiceDeliveryEndpoints.getLegalInvoiceOptions.response,
    );
    expect(options.data.taxKeys).toContain("VAT:standard:22");
    expect(options.data.taxCodes.map((code) => code.id)).toEqual(["1", "12"]);

    const document = await issuedDocument(lab);
    const unmapped = await request(
      financeRouter,
      "POST",
      `/documents/${document.id}/einvoice-delivery`,
      { channel: "fatture_in_cloud" },
    );
    expect(unmapped.status).toBeGreaterThanOrEqual(400);

    await parsedBody(
      await request(
        einvoiceDeliveryRouter,
        "PUT",
        `/connections/${connection.id}`,
        {
          environment: "production",
          config: {
            ...connection.config,
            vatTypes: { "VAT:standard:22": "1" },
          },
        },
      ),
      einvoiceDeliveryEndpoints.updateConnection.response,
    );

    const sent = await send(document.id, "fatture_in_cloud");
    const [latest] = sent.data.transmissions;
    expect(latest).toMatchObject({
      channel: "fatture_in_cloud",
      status: "SUBMITTED",
      providerReference: "9001",
      providerStatus: "sdi:processing",
      legalNumber: "12/A",
      legalStatus: "pending",
    });
    const created = provider.calls.find(
      (call) =>
        call.method === "POST" &&
        call.url.endsWith("/c/108061/issued_documents"),
    );
    expect(JSON.parse(created?.body ?? "{}")).toMatchObject({
      data: {
        type: "invoice",
        visible_subject: document.number,
        entity: { id: 555, ei_code: "M5UXCR1", vat_number: "07643520567" },
        items_list: [{ vat: { id: 1 }, net_price: 200 }],
        ei_data: { payment_method: "MP05" },
      },
    });
    const [link] = await db
      .select()
      .from(accountingContactLink)
      .where(eq(accountingContactLink.customerId, lab.customerId));
    expect(link?.remoteId).toBe("555");

    const forged = await einvoiceDeliveryWebhookRouter.request(
      "/fatture-in-cloud",
      {
        method: "POST",
        headers: {
          ...JSON_HEADERS,
          authorization: "Bearer a.b.c",
          "ce-type":
            "it.fattureincloud.webhooks.issued_documents.e_invoices.status_update",
          "ce-subject": "company:108061",
        },
        body: JSON.stringify({ data: { ids: [9001] } }),
      },
      ENV,
    );
    expect(forged.status).toBe(401);
    const challenge = await einvoiceDeliveryWebhookRouter.request(
      "/fatture-in-cloud",
      {
        method: "GET",
        headers: { "x-fic-verification-challenge": "abc123def" },
      },
      ENV,
    );
    expect(challenge.status).toBe(401);

    eiStatus = "sent";
    await processScheduledEInvoiceDelivery({ env: ENV, now: later(11) });
    const delivered = await transmissionOf(document.id);
    expect(delivered).toMatchObject({
      status: "DELIVERED",
      legalNumber: "12/A",
      legalStatus: "delivered",
      legalStatusCode: "RC",
    });

    const xml = await einvoiceDeliveryRouter.request(
      `/transmissions/${delivered.id}/legal/xml`,
      { method: "GET" },
      ENV,
    );
    expect(xml.status).toBe(200);
    expect(xml.headers.get("content-disposition")).toContain("12_A.xml");
    expect(await xml.text()).toContain("FatturaElettronica");

    const actions = await db
      .select({ action: financialAuditLog.action })
      .from(financialAuditLog)
      .where(like(financialAuditLog.action, "document.legal_invoice_%"));
    expect(actions.map((row) => row.action)).toEqual(
      expect.arrayContaining([
        "document.legal_invoice_queued",
        "document.legal_invoice_submitted",
        "document.legal_invoice_delivered",
      ]),
    );
  });

  it("issues a Spanish invoice through Holded, approves it and follows the signed webhook to payment", async () => {
    const lab = await seedLab("ES");
    loginAs({ userId: lab.userId, organizationId: lab.orgId });
    let invoice: Record<string, unknown> = {
      id: "inv1",
      draft: true,
      approved_at: null,
      status: "pending",
      tax: "42.00",
    };
    const provider = fakeProvider([
      {
        match: at("/api/v2/numbering-series/invoice"),
        reply: () => ({
          json: {
            items: [
              {
                id: "series-f",
                name: "Facturas",
                format: "F%%%%",
                verifactu_excluded: false,
              },
            ],
          },
        }),
      },
      {
        match: at("/api/v2/webhooks", "POST"),
        reply: () => ({ json: { id: "wh1", secret: "whsec_test" } }),
      },
      {
        match: at("/api/v2/contacts"),
        reply: () => ({ json: { items: [] } }),
      },
      {
        match: at("/api/v2/contacts", "POST"),
        reply: () => ({ status: 201, json: { id: "c1" } }),
      },
      {
        match: at("/api/v2/invoices"),
        reply: () => ({ json: { items: [] } }),
      },
      {
        match: at("/api/v2/invoices", "POST"),
        reply: () => ({ status: 201, json: { id: "inv1" } }),
      },
      {
        match: at("/api/v2/invoices/inv1/approve", "POST"),
        reply: () => {
          invoice = {
            ...invoice,
            draft: false,
            approved_at: "2026-12-15T13:00:00+01:00",
            document_number: "F0042",
          };
          return { json: {} };
        },
      },
      {
        match: at("/api/v2/invoices/inv1"),
        reply: () => ({ json: invoice }),
      },
    ]);
    setDeliveryFetchForTests(provider.fetcher);
    const connected = await parsedBody(
      await request(einvoiceDeliveryRouter, "POST", "/connections", {
        unitId: lab.unitId,
        environment: "production",
        secret: "holded-api-key",
        config: {
          provider: "holded",
          invoiceSeriesId: "series-f",
          creditNoteSeriesId: null,
          taxes: { "VAT:standard:21": "s_iva_21" },
          approveDocuments: true,
          webhookId: null,
        },
      }),
      einvoiceDeliveryEndpoints.connect.response,
    );
    expect(connected.data.config).toMatchObject({ webhookId: "wh1" });
    const webhook = provider.calls.find((call) =>
      call.url.endsWith("/api/v2/webhooks"),
    );
    const [row] = await db
      .select()
      .from(einvoiceConnection)
      .where(eq(einvoiceConnection.provider, "holded"));
    if (!row || !connected.webhookToken) throw new Error("not connected");
    expect(JSON.parse(webhook?.body ?? "{}")).toMatchObject({
      url: `https://api.lab.test/api/einvoice-delivery/webhooks/${row.publicId}/${connected.webhookToken}`,
    });

    const document = await issuedDocument(lab);
    const sent = await send(document.id, "holded");
    expect(sent.data.transmissions[0]).toMatchObject({
      status: "DELIVERED",
      legalNumber: "F0042",
      legalStatus: "issued",
      legalDetail: "verifactu",
    });

    invoice = { ...invoice, status: "completed" };
    const body = JSON.stringify({ id: "inv1", type: "invoice" });
    const path = `/${row.publicId}/${connected.webhookToken}`;
    const unsigned = await einvoiceDeliveryWebhookRouter.request(
      path,
      {
        method: "POST",
        headers: { ...JSON_HEADERS, "x-holded-webhook-signature": "sha256=00" },
        body,
      },
      ENV,
    );
    expect(unsigned.status).toBe(404);
    const signature = createHmac("sha256", "whsec_test")
      .update(body)
      .digest("hex");
    const accepted = await einvoiceDeliveryWebhookRouter.request(
      path,
      {
        method: "POST",
        headers: {
          ...JSON_HEADERS,
          "x-holded-webhook-signature": `sha256=${signature}`,
        },
        body,
      },
      ENV,
    );
    expect(accepted.status).toBe(204);
    expect(await transmissionOf(document.id)).toMatchObject({
      status: "PAID",
      legalNumber: "F0042",
    });
  });

  it("connects Moloni, finds the service product by reference and closes a draft into the legal invoice", async () => {
    const lab = await seedLab("PT");
    loginAs({ userId: lab.userId, organizationId: lab.orgId });
    let documentStatus = 0;
    const provider = fakeProvider([
      {
        match: (url, method) =>
          method === "GET" && url.pathname === "/v1/grant/",
        reply: () => ({
          json: {
            access_token: "moloni-access",
            refresh_token: "moloni-refresh",
            expires_in: 3600,
          },
        }),
      },
      {
        match: moloni("companies/getAll"),
        reply: () => ({ json: [{ company_id: 5, name: "Calibrações Lda" }] }),
      },
      {
        match: moloni("products/getByReference"),
        reply: () => ({ json: [{ product_id: 77, reference: "CALIB" }] }),
      },
      { match: moloni("invoices/getOne"), reply: () => ({ json: [] }) },
      {
        match: moloni("customers/getByVat"),
        reply: () => ({ json: [{ customer_id: 300 }] }),
      },
      {
        match: moloni("invoices/insert"),
        reply: () => ({ json: { valid: 1, document_id: 9100 } }),
      },
      {
        match: moloni("documents/getOne"),
        reply: () => ({
          json: {
            document_id: 9100,
            customer_id: 300,
            number: 145,
            status: documentStatus,
            net_value: 246,
            taxes_value: 46,
            reconciled_value: 0,
            document_set: { name: "A2026" },
            document_type: { saft_code: "FT" },
          },
        }),
      },
    ]);
    setDeliveryFetchForTests(provider.fetcher);
    const connection = await connectByOAuth("moloni", lab.unitId);
    expect(connection.remoteAccountId).toBe("5");
    const grant = new URL(provider.calls[0]?.url ?? "");
    expect(grant.searchParams.get("grant_type")).toBe("authorization_code");
    expect(grant.searchParams.get("client_secret")).toBe("moloni-secret");

    await parsedBody(
      await request(
        einvoiceDeliveryRouter,
        "PUT",
        `/connections/${connection.id}`,
        {
          environment: "production",
          config: {
            ...connection.config,
            invoiceSetId: "11",
            creditNoteSetId: "12",
            productReference: "CALIB",
            productId: null,
            maturityDateId: "3",
            paymentMethodId: "4",
            taxes: { "VAT:standard:23": "1" },
            closeDocuments: false,
          },
        },
      ),
      einvoiceDeliveryEndpoints.updateConnection.response,
    );
    const [configured] = await db
      .select({ config: einvoiceConnection.config })
      .from(einvoiceConnection)
      .where(eq(einvoiceConnection.id, connection.id));
    expect(configured?.config).toMatchObject({ productId: "77" });

    const document = await issuedDocument(lab);
    const sent = await send(document.id, "moloni");
    expect(sent.data.transmissions[0]).toMatchObject({
      status: "SUBMITTED",
      legalStatus: "draft",
      providerReference: "9100",
    });
    const insert = provider.calls.find((call) =>
      call.url.includes("/v1/invoices/insert/"),
    );
    expect(JSON.parse(insert?.body ?? "{}")).toMatchObject({
      company_id: 5,
      document_set_id: 11,
      customer_id: 300,
      our_reference: document.number,
      status: 0,
      products: [{ product_id: 77, taxes: [{ tax_id: 1 }] }],
    });

    documentStatus = 1;
    await processScheduledEInvoiceDelivery({ env: ENV, now: later(11) });
    expect(await transmissionOf(document.id)).toMatchObject({
      status: "DELIVERED",
      legalNumber: "FT A2026/145",
      legalStatus: "issued",
    });
    const audit = await db
      .select({ action: financialAuditLog.action })
      .from(financialAuditLog)
      .where(
        and(
          eq(financialAuditLog.entityId, String(document.id)),
          like(financialAuditLog.action, "document.legal_invoice_%"),
        ),
      );
    expect(audit.map((row) => row.action)).toContain(
      "document.legal_invoice_delivered",
    );
  });
});
