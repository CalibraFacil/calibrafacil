import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { z } from "zod";
import { and, eq } from "drizzle-orm";
import { unzipSync, strFromU8 } from "fflate";
import { financeEndpoints } from "@calibra-facil/contracts";
import { einvoiceDeliveryEndpoints } from "@calibra-facil/contracts/einvoice-delivery";
import { db } from "@calibra-facil/db";
import {
  billingDocument,
  billingDocumentItem,
  customer,
  einvoiceConnection,
  einvoiceTransmission,
  financialAuditLog,
  organization,
  organizationEventLog,
  partyIdentifier,
} from "@calibra-facil/db/schema";
import type { DeliveryFetch } from "@calibra-facil/einvoice-delivery";
import { financeRouter, einvoiceDeliveryRouter } from "./index";
import { setDeliveryFetchForTests } from "../einvoice-delivery/connections";
import { processScheduledEInvoiceDelivery } from "../einvoice-delivery/poll";
import { loginAs } from "../../../../test/integration/setup";
import { truncateAll } from "../../../../test/integration/db";
import { seedCustomer, seedOrg } from "../../../../test/integration/seed";

const JSON_HEADERS = { "content-type": "application/json" };
const MASTER_KEY = Buffer.alloc(32, 7).toString("base64");
const ENV = { INTEGRATIONS_MASTER_KEY: MASTER_KEY };
const API_KEY = "billit-sandbox-key-0001";

type Reply = { status?: number; json?: unknown; text?: string };
type Route = { match: (url: string, method: string) => boolean; reply: Reply };

function fakeProvider(routes: Route[]) {
  const calls: {
    url: string;
    method: string;
    headers: Headers;
    body: string;
  }[] = [];
  const fetcher: DeliveryFetch = async (input, init) => {
    const url = String(input);
    const method = init?.method ?? "GET";
    const body = init?.body;
    calls.push({
      url,
      method,
      headers: new Headers(init?.headers),
      body: typeof body === "string" ? body : "",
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

function finance(method: "GET" | "POST" | "PUT", path: string, body?: unknown) {
  return financeRouter.request(
    path,
    {
      method,
      headers: JSON_HEADERS,
      body: body === undefined ? undefined : JSON.stringify(body),
    },
    ENV,
  );
}

function delivery(
  method: "GET" | "POST" | "PUT",
  path: string,
  body?: unknown,
) {
  return einvoiceDeliveryRouter.request(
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
    isPrimary: scheme === "EU_VAT",
    validationState: "valid",
  });
}

async function seedLab(tag: string, country: "BE" | "DE") {
  const lab = await seedOrg({ orgId: `org-delivery-${tag}`, role: "admin" });
  const be = country === "BE";
  await db
    .update(organization)
    .set({
      country,
      street: be ? "Meetstraat" : "Messweg",
      number: be ? "4" : "12",
      city: be ? "Gent" : "Berlin",
      postalCode: be ? "9000" : "10115",
      phone: "+32 9 123 45 67",
      email: "facturen@lab.example",
      paymentIban: be ? "BE68539007547034" : "DE89370400440532013000",
    })
    .where(eq(organization.id, lab.orgId));
  if (be) {
    await identifier(
      lab.orgId,
      { ownerKind: "organization" },
      "BE_KBO",
      "0403170701",
      "BE",
    );
    await identifier(
      lab.orgId,
      { ownerKind: "organization" },
      "EU_VAT",
      "BE0403170701",
      "BE",
    );
  } else {
    await identifier(
      lab.orgId,
      { ownerKind: "organization" },
      "EU_VAT",
      "DE811907980",
      "DE",
    );
  }
  const customerId = await seedCustomer({
    labOrganizationId: lab.orgId,
    name: be ? "Pharma Voorbeeld NV" : "Präzisionswerk Nord AG",
  });
  await db
    .update(customer)
    .set({
      country,
      buyerReference: "PO-2026-118",
      address: {
        street: be ? "Industrieweg" : "Industriestraße",
        number: "7",
        city: be ? "Antwerpen" : "Hamburg",
        postalCode: be ? "2000" : "20095",
        country,
      },
    })
    .where(eq(customer.id, customerId));
  if (be) {
    await identifier(
      lab.orgId,
      { ownerKind: "customer", customerId },
      "BE_KBO",
      "0437299999",
      "BE",
    );
    await identifier(
      lab.orgId,
      { ownerKind: "customer", customerId },
      "EU_VAT",
      "BE0437299999",
      "BE",
    );
  } else {
    await identifier(
      lab.orgId,
      { ownerKind: "customer", customerId },
      "EU_VAT",
      "DE136695976",
      "DE",
    );
  }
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
      subtotalCents: 20_400,
      totalCents: 20_400,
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
    unitPriceCents: 20_400,
    totalCents: 20_400,
    sortOrder: 0,
  });
  await parsedBody(
    await finance("PUT", `/documents/${document.id}`, { resetTaxes: true }),
    financeEndpoints.updateDocument.response,
  );
  const issued = await parsedBody(
    await finance("POST", `/documents/${document.id}/issue`),
    financeEndpoints.issueDocument.response,
  );
  return { id: document.id, number: issued.data.documentNumber ?? "" };
}

const billitAccount: Route = {
  match: (url) => url.endsWith("/v1/account/accountInformation"),
  reply: {
    json: {
      Companies: [{ PartyID: "4242", DisplayName: "Kalibratie Voorbeeld BV" }],
    },
  },
};
const billitParticipant: Route = {
  match: (url) => url.includes("/v1/peppol/participantInformation/"),
  reply: {
    json: {
      Registered: true,
      DocumentTypes: ["BISv3Invoice", "BISv3CreditNote", "IMR", "MLR"],
    },
  },
};

async function connectBillit(unitId: number) {
  return parsedBody(
    await delivery("POST", "/connections", {
      unitId,
      environment: "sandbox",
      config: { provider: "billit", partyId: "4242" },
      secret: API_KEY,
    }),
    einvoiceDeliveryEndpoints.connect.response,
  );
}

describe(
  "e-invoice delivery through a Peppol access point",
  { timeout: 30_000 },
  () => {
    beforeEach(async () => {
      await truncateAll();
    });
    afterEach(() => {
      setDeliveryFetchForTests(null);
    });

    it("connects Billit, sends the UBL to the buyer's Peppol id, follows it to paid and records every step", async () => {
      const lab = await seedLab("be", "BE");
      loginAs({ userId: lab.userId, organizationId: lab.orgId });
      const provider = fakeProvider([
        billitAccount,
        billitParticipant,
        {
          match: (url, method) =>
            method === "POST" && url.endsWith("/v1/peppol/sendxml"),
          reply: { json: 987654 },
        },
        {
          match: (url) => url.endsWith("/v1/orders/987654"),
          reply: {
            json: {
              CurrentDocumentDeliveryDetails: {
                DocumentDeliveryStatus: "Delivered",
                IsDocumentDelivered: true,
              },
              Messages: [
                {
                  MessageDirection: "Incoming",
                  Description: "AB: received",
                  CreationDate: "2026-12-14T10:00:00",
                },
                {
                  MessageDirection: "Incoming",
                  Description: "PD: The document has been paid.",
                  CreationDate: "2026-12-20T08:00:00",
                },
              ],
            },
          },
        },
      ]);
      setDeliveryFetchForTests(provider.fetcher);

      const connected = await connectBillit(lab.unitId);
      expect(connected.data).toMatchObject({
        provider: "billit",
        channel: "peppol",
        status: "ACTIVE",
        accountName: "Kalibratie Voorbeeld BV",
        secretHint: "0001",
      });
      expect(connected.webhookToken).toMatch(/^[0-9a-f]{48}$/);
      const [stored] = await db.select().from(einvoiceConnection);
      expect(stored?.encryptedSecret).toBeTruthy();
      expect(stored?.encryptedSecret).not.toContain(API_KEY);
      const [connectedEvent] = await db
        .select({ action: organizationEventLog.action })
        .from(organizationEventLog)
        .where(eq(organizationEventLog.entityId, connected.data.id));
      expect(connectedEvent?.action).toBe("einvoice_delivery.connected");

      const document = await issuedDocument(lab);
      const options = await parsedBody(
        await finance("GET", `/documents/${document.id}/einvoice-delivery`),
        einvoiceDeliveryEndpoints.getDocumentDelivery.response,
      );
      expect(options.data.channels).toEqual([
        expect.objectContaining({
          channel: "peppol",
          provider: "billit",
          block: null,
          recipientScheme: "0208",
          recipientIdentifier: "0437299999",
        }),
      ]);

      const sent = await parsedBody(
        await finance("POST", `/documents/${document.id}/einvoice-delivery`, {
          channel: "peppol",
        }),
        einvoiceDeliveryEndpoints.sendDocument.response,
      );
      const [transmission] = sent.data.transmissions;
      expect(transmission).toMatchObject({
        status: "SUBMITTED",
        providerReference: "987654",
        format: "peppol-bis",
        attempts: 1,
      });
      const sendCall = provider.calls.find((call) =>
        call.url.endsWith("/sendxml"),
      );
      expect(sendCall?.headers.get("ApiKey")).toBe(API_KEY);
      expect(sendCall?.headers.get("PartyID")).toBe("4242");
      const sentXml: unknown = JSON.parse(sendCall?.body ?? "{}");
      expect(JSON.stringify(sentXml)).toContain(
        `<cbc:ID>${document.number}</cbc:ID>`,
      );
      expect(sent.data.channels[0]?.block).toBe("already_sent");

      const again = await finance(
        "POST",
        `/documents/${document.id}/einvoice-delivery`,
        { channel: "peppol" },
      );
      expect(again.status).toBe(409);

      const refreshed = await parsedBody(
        await delivery("POST", `/transmissions/${transmission?.id}/refresh`),
        einvoiceDeliveryEndpoints.refreshTransmission.response,
      );
      expect(refreshed.data).toMatchObject({
        status: "PAID",
        providerStatusCode: "PD",
      });

      const history = await db
        .select({
          action: financialAuditLog.action,
          reason: financialAuditLog.reason,
        })
        .from(financialAuditLog)
        .where(
          and(
            eq(financialAuditLog.entityType, "document"),
            eq(financialAuditLog.entityId, String(document.id)),
          ),
        )
        .orderBy(financialAuditLog.id);
      expect(history.map((entry) => entry.action)).toEqual(
        expect.arrayContaining([
          "document.einvoice_queued",
          "document.einvoice_submitted",
          "document.einvoice_paid",
        ]),
      );
      const detail = await parsedBody(
        await finance("GET", `/documents/${document.id}`),
        financeEndpoints.getDocument.response,
      );
      expect(detail.data.audit.map((entry) => entry.action)).toContain(
        "document.einvoice_paid",
      );

      const other = await seedOrg({
        orgId: "org-delivery-other",
        role: "admin",
      });
      loginAs({ userId: other.userId, organizationId: other.orgId });
      const foreign = await finance(
        "GET",
        `/documents/${document.id}/einvoice-delivery`,
      );
      expect(foreign.status).toBe(404);
      const foreignRetry = await delivery(
        "POST",
        `/transmissions/${transmission?.id}/refresh`,
      );
      expect(foreignRetry.status).toBe(404);
    });

    it("keeps an outage queued with back-off, lets the cron send it later, and fails a buyer missing from the directory", async () => {
      const lab = await seedLab("retry", "BE");
      loginAs({ userId: lab.userId, organizationId: lab.orgId });
      let outage = true;
      const provider = fakeProvider([
        billitAccount,
        billitParticipant,
        {
          match: (url, method) =>
            method === "POST" && url.endsWith("/v1/peppol/sendxml"),
          get reply() {
            return outage
              ? { status: 503, text: "maintenance" }
              : { json: { OrderID: 55 } };
          },
        },
      ]);
      setDeliveryFetchForTests(provider.fetcher);
      await connectBillit(lab.unitId);
      const document = await issuedDocument(lab);

      const sent = await parsedBody(
        await finance("POST", `/documents/${document.id}/einvoice-delivery`, {
          channel: "peppol",
        }),
        einvoiceDeliveryEndpoints.sendDocument.response,
      );
      const [queued] = sent.data.transmissions;
      expect(queued).toMatchObject({
        status: "QUEUED",
        lastErrorCode: "provider_unavailable",
        lastErrorProviderCode: "HTTP 503",
      });
      expect(queued?.nextAttemptAt).not.toBeNull();

      outage = false;
      const result = await processScheduledEInvoiceDelivery({
        env: ENV,
        now: new Date(Date.now() + 2 * 60 * 60_000),
      });
      expect(result.retries).toEqual({ attempted: 1, failures: 0 });
      const [row] = await db
        .select()
        .from(einvoiceTransmission)
        .where(eq(einvoiceTransmission.id, queued?.id ?? 0));
      expect(row).toMatchObject({
        status: "SUBMITTED",
        providerReference: "55",
        attempts: 2,
      });

      const unregistered = await seedLab("unregistered", "BE");
      loginAs({
        userId: unregistered.userId,
        organizationId: unregistered.orgId,
      });
      setDeliveryFetchForTests(
        fakeProvider([
          billitAccount,
          {
            match: (url) => url.includes("/participantInformation/"),
            reply: { json: { Registered: false, DocumentTypes: [] } },
          },
        ]).fetcher,
      );
      await connectBillit(unregistered.unitId);
      const lonely = await issuedDocument(unregistered);
      const refused = await parsedBody(
        await finance("POST", `/documents/${lonely.id}/einvoice-delivery`, {
          channel: "peppol",
        }),
        einvoiceDeliveryEndpoints.sendDocument.response,
      );
      expect(refused.data.transmissions[0]).toMatchObject({
        status: "FAILED",
        lastErrorCode: "recipient_not_registered",
        lastErrorProviderCode: "0208:0437299999",
      });
      expect(refused.data.channels[0]?.block).toBeNull();
    });

    it("refuses a credential the provider rejects and lets only admins manage connections", async () => {
      const lab = await seedLab("auth", "BE");
      loginAs({ userId: lab.userId, organizationId: lab.orgId });
      setDeliveryFetchForTests(
        fakeProvider([
          {
            match: (url) => url.endsWith("/v1/account/accountInformation"),
            reply: {
              status: 401,
              json: {
                errors: [{ Code: "Unauthorized", Description: "Invalid key" }],
              },
            },
          },
        ]).fetcher,
      );
      const rejected = await delivery("POST", "/connections", {
        unitId: lab.unitId,
        environment: "sandbox",
        config: { provider: "billit", partyId: "4242" },
        secret: API_KEY,
      });
      expect(rejected.status).toBe(422);
      expect(await rejected.json()).toMatchObject({
        code: "einvoice_credentials_rejected",
      });
      expect(await db.select().from(einvoiceConnection)).toEqual([]);

      const brazil = await seedOrg({ orgId: "org-delivery-br", role: "admin" });
      loginAs({ userId: brazil.userId, organizationId: brazil.orgId });
      const notOffered = await delivery("POST", "/connections", {
        unitId: brazil.unitId,
        environment: "sandbox",
        config: { provider: "billit", partyId: "4242" },
        secret: API_KEY,
      });
      expect([400, 422]).toContain(notOffered.status);

      const tech = await seedOrg({
        orgId: "org-delivery-tech",
        role: "technician",
      });
      loginAs({ userId: tech.userId, organizationId: tech.orgId });
      const forbidden = await delivery("GET", "/connections");
      expect(forbidden.status).toBe(403);
    });
  },
);

describe("DATEV export", { timeout: 30_000 }, () => {
  beforeEach(async () => {
    await truncateAll();
  });

  it("exports the period's invoices as a Buchungsstapel with the XRechnung files", async () => {
    const lab = await seedLab("datev", "DE");
    loginAs({ userId: lab.userId, organizationId: lab.orgId });
    const connected = await parsedBody(
      await delivery("POST", "/connections", {
        unitId: lab.unitId,
        environment: "production",
        config: {
          provider: "datev",
          consultantNumber: "29098",
          clientNumber: "55003",
          fiscalYearStartMonth: 1,
          accountLength: 4,
          chart: "SKR03",
          debtorAccount: "10000",
          revenueAccounts: {
            domestic: "8400",
            reducedRate: "8300",
            reverseCharge: "8337",
            export: "8338",
            exempt: "8100",
          },
          includeEInvoices: true,
        },
        secret: null,
      }),
      einvoiceDeliveryEndpoints.connect.response,
    );
    expect(connected.data.secretHint).toBeNull();
    const document = await issuedDocument(lab);
    const [issued] = await db
      .select({ issueDate: billingDocument.issueDate })
      .from(billingDocument)
      .where(eq(billingDocument.id, document.id));
    const day = issued?.issueDate?.toISOString().slice(0, 10) ?? "";
    const response = await delivery(
      "GET",
      `/connections/${connected.data.id}/datev?from=${day.slice(0, 8)}01&to=${day}`,
    );
    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toBe("application/zip");
    const files = unzipSync(new Uint8Array(await response.arrayBuffer()));
    const csvName = Object.keys(files).find((name) =>
      name.startsWith("EXTF_Buchungsstapel_"),
    );
    const csv = new TextDecoder("windows-1252").decode(
      files[csvName ?? ""] ?? new Uint8Array(),
    );
    const lines = csv.split("\r\n");
    expect(lines[0]).toMatch(/^"EXTF";700;21;"Buchungsstapel";13;/);
    expect(lines[2]?.split(";").slice(0, 8)).toEqual([
      "242,76",
      '"S"',
      '"EUR"',
      "",
      "",
      "",
      "10000",
      "8400",
    ]);
    expect(lines[2]).toContain(`"${document.number}"`);
    const xml = Object.keys(files).find((name) => name.startsWith("Belege/"));
    expect(strFromU8(files[xml ?? ""] ?? new Uint8Array())).toContain(
      "urn:xeinkauf.de:kosit:xrechnung_3.0",
    );
  });
});
