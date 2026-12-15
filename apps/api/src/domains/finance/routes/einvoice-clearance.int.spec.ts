import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { z } from "zod";
import { and, eq } from "drizzle-orm";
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
  partyIdentifier,
  paymentReceipt,
  receivableInstallment,
} from "@calibra-facil/db/schema";
import type { DeliveryFetch } from "@calibra-facil/einvoice-delivery";
import {
  testCsd,
  testEncryptionCertificate,
} from "@calibra-facil/einvoice-delivery/testing";
import { financeRouter, einvoiceDeliveryRouter } from "./index";
import {
  setDeliveryFetchForTests,
  setDeliverySleepForTests,
} from "../einvoice-delivery/connections";
import { setFirstPollDelayForTests } from "./einvoice-delivery";
import { processScheduledEInvoiceDelivery } from "../einvoice-delivery/poll";
import { loginAs } from "../../../../test/integration/setup";
import { truncateAll } from "../../../../test/integration/db";
import { seedCustomer, seedOrg } from "../../../../test/integration/seed";

const JSON_HEADERS = { "content-type": "application/json" };
const ENV = {
  INTEGRATIONS_MASTER_KEY: Buffer.alloc(32, 7).toString("base64"),
  SIGNING_MASTER_KEY: Buffer.alloc(32, 9).toString("base64"),
};

type Reply = { status?: number; json?: unknown; text?: string };
type Route = { match: (url: string, method: string) => boolean; reply: Reply };

function fakeAuthority(routes: Route[]) {
  const calls: { url: string; method: string; body: string }[] = [];
  const fetcher: DeliveryFetch = async (input, init) => {
    const url = String(input);
    const method = init?.method ?? "GET";
    const body = init?.body;
    calls.push({
      url,
      method,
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

function call(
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

const finance = (
  method: "GET" | "POST" | "PUT",
  path: string,
  body?: unknown,
) => call(financeRouter, method, path, body);
const delivery = (
  method: "GET" | "POST" | "PUT",
  path: string,
  body?: unknown,
) => call(einvoiceDeliveryRouter, method, path, body);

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

async function seedLab(
  country: "PL" | "MX",
  role: "admin" | "technician" = "admin",
) {
  const pl = country === "PL";
  const lab = await seedOrg({
    orgId: `org-clearance-${country}-${role}`,
    role,
  });
  await db
    .update(organization)
    .set({
      country,
      street: pl ? "ul. Przemysłowa" : "Av. Paseo de la Reforma",
      number: pl ? "15" : "222",
      city: pl ? "Kraków" : "Ciudad de México",
      postalCode: pl ? "30-701" : "42501",
      email: "faktury@lab.example",
    })
    .where(eq(organization.id, lab.orgId));
  await identifier(
    lab.orgId,
    { ownerKind: "organization" },
    pl ? "PL_NIP" : "MX_RFC",
    pl ? "2234567895" : "EKU9003173C9",
    country,
  );
  const customerId = await seedCustomer({
    labOrganizationId: lab.orgId,
    name: pl
      ? "Zakłady Pomiarowe Przykład S.A."
      : "UNIVERSIDAD ROBOTICA ESPAÑOLA",
  });
  await db
    .update(customer)
    .set({
      country,
      address: {
        street: pl ? "al. Jerozolimskie" : "Calle Norte",
        number: pl ? "100" : "10",
        city: pl ? "Warszawa" : "Monterrey",
        postalCode: pl ? "00-807" : "86991",
        country,
      },
    })
    .where(eq(customer.id, customerId));
  await identifier(
    lab.orgId,
    { ownerKind: "customer", customerId },
    pl ? "PL_NIP" : "MX_RFC",
    pl ? "5260250274" : "URE180429TM6",
    country,
  );
  return { ...lab, customerId };
}

async function issuedDocument(
  lab: { orgId: string; unitId: number; userId: string; customerId: number },
  currency: "PLN" | "MXN",
) {
  const [document] = await db
    .insert(billingDocument)
    .values({
      organizationId: lab.orgId,
      customerId: lab.customerId,
      unitId: lab.unitId,
      dueDate: new Date("2027-01-31T00:00:00.000Z"),
      currency,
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
    description: "Wzorcowanie manometru",
    quantity: 1,
    unitPriceCents: 20_000,
    totalCents: 20_000,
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

const mf = testEncryptionCertificate();

function ksefRoutes(invoiceStatus: () => unknown): Route[] {
  return [
    {
      match: (url) => url.endsWith("/auth/challenge"),
      reply: {
        json: {
          challenge: "20250514-CR-226FB7B000-3ACF9BE4C0-10",
          timestamp: "2026-12-14T10:00:00Z",
          timestampMs: 1797242400000,
          clientIp: "127.0.0.1",
        },
      },
    },
    {
      match: (url) => url.endsWith("/security/public-key-certificates"),
      reply: {
        json: [
          {
            certificate: mf.certificateBase64,
            certificateId: "a",
            publicKeyId: "x".repeat(44),
            validFrom: "2025-01-01T00:00:00Z",
            validTo: "2099-01-01T00:00:00Z",
            usage: ["KsefTokenEncryption", "SymmetricKeyEncryption"],
          },
        ],
      },
    },
    {
      match: (url) => url.endsWith("/auth/ksef-token"),
      reply: {
        status: 202,
        json: {
          referenceNumber: "20250514-AU-2DFC46C000-3AC6D5877F-D4",
          authenticationToken: { token: "op", validUntil: "2099-01-01" },
        },
      },
    },
    {
      match: (url) => url.includes("/auth/20250514-AU-"),
      reply: { json: { status: { code: 200, description: "Sukces" } } },
    },
    {
      match: (url) => url.endsWith("/auth/token/redeem"),
      reply: {
        json: {
          accessToken: { token: "access", validUntil: "2099-01-01" },
          refreshToken: { token: "refresh", validUntil: "2099-01-01" },
        },
      },
    },
    {
      match: (url, method) =>
        method === "POST" && url.endsWith("/sessions/online"),
      reply: {
        status: 201,
        json: { referenceNumber: "SES-1", validUntil: "2099-01-01" },
      },
    },
    {
      match: (url) => url.endsWith("/sessions/online/SES-1/invoices"),
      reply: { status: 202, json: { referenceNumber: "INV-1" } },
    },
    {
      match: (url) => url.endsWith("/sessions/online/SES-1/close"),
      reply: { status: 204, text: "" },
    },
    {
      match: (url) => url.endsWith("/sessions/SES-1/invoices/INV-1/upo"),
      reply: { text: "<Potwierdzenie>UPO</Potwierdzenie>" },
    },
    {
      match: (url) => url.endsWith("/sessions/SES-1/invoices/INV-1"),
      get reply() {
        return { json: invoiceStatus() };
      },
    },
  ];
}

const KSEF_NUMBER = "2234567895-20261214-0100001AF629-AF";

describe("national clearance: KSeF and CFDI", { timeout: 60_000 }, () => {
  beforeEach(async () => {
    await truncateAll();
    setDeliverySleepForTests(() => Promise.resolve());
    setFirstPollDelayForTests(0);
  });
  afterEach(() => {
    setDeliveryFetchForTests(null);
    setDeliverySleepForTests(null);
  });

  it("sends a Polish invoice to KSeF, keeps the KSeF number, the UPO and the QR, and refuses to void it", async () => {
    const lab = await seedLab("PL");
    loginAs({ userId: lab.userId, organizationId: lab.orgId });
    let processed = false;
    const authority = fakeAuthority(
      ksefRoutes(() =>
        processed
          ? {
              ordinalNumber: 1,
              referenceNumber: "INV-1",
              invoiceHash: "h",
              invoicingDate: "2026-12-14T10:00:05Z",
              acquisitionDate: "2026-12-14T10:00:09Z",
              ksefNumber: KSEF_NUMBER,
              status: { code: 200, description: "Sukces" },
            }
          : { status: { code: 150, description: "Trwa przetwarzanie" } },
      ),
    );
    setDeliveryFetchForTests(authority.fetcher);
    const connected = await parsedBody(
      await delivery("POST", "/connections", {
        unitId: lab.unitId,
        environment: "sandbox",
        config: {
          provider: "ksef",
          nip: "2234567895",
          taxpayerSize: "standard",
        },
        secret: "ksef-token-0001",
      }),
      einvoiceDeliveryEndpoints.connect.response,
    );
    expect(connected.data).toMatchObject({
      provider: "ksef",
      channel: "ksef",
      status: "ACTIVE",
      accountName: "NIP 2234567895",
    });

    const document = await issuedDocument(lab, "PLN");
    const sent = await parsedBody(
      await finance("POST", `/documents/${document.id}/einvoice-delivery`, {
        channel: "ksef",
      }),
      einvoiceDeliveryEndpoints.sendDocument.response,
    );
    const [submitted] = sent.data.transmissions;
    expect(submitted).toMatchObject({
      channel: "ksef",
      status: "SUBMITTED",
      providerReference: "SES-1/INV-1",
      format: "ksef-fa3",
    });
    expect(submitted?.verificationUrl).toMatch(
      /^https:\/\/qr-demo\.ksef\.mf\.gov\.pl\/invoice\/2234567895\/\d{2}-\d{2}-\d{4}\/[A-Za-z0-9_-]{43}$/,
    );
    const [stored] = await db.select().from(einvoiceTransmission);
    expect(stored?.payload).toContain("<RodzajFaktury>VAT</RodzajFaktury>");
    expect(stored?.payload).toContain(`<P_2>${document.number}</P_2>`);

    processed = true;
    await processScheduledEInvoiceDelivery({
      env: ENV,
      now: new Date(Date.now() + 5 * 60_000),
    });
    const after = await parsedBody(
      await finance("GET", `/documents/${document.id}/einvoice-delivery`),
      einvoiceDeliveryEndpoints.getDocumentDelivery.response,
    );
    expect(after.data.transmissions[0]).toMatchObject({
      status: "CLEARED",
      clearanceNumber: KSEF_NUMBER,
      hasReceipt: true,
    });
    const receipt = await delivery(
      "GET",
      `/transmissions/${submitted?.id}/receipt`,
    );
    expect(receipt.status).toBe(200);
    expect(await receipt.text()).toBe("<Potwierdzenie>UPO</Potwierdzenie>");
    expect(receipt.headers.get("content-disposition")).toContain("UPO-");

    const voided = await finance("POST", `/documents/${document.id}/void`, {
      reason: "Erro",
    });
    expect(voided.status).toBe(409);

    const history = await db
      .select({ action: financialAuditLog.action })
      .from(financialAuditLog)
      .where(
        and(
          eq(financialAuditLog.entityType, "document"),
          eq(financialAuditLog.entityId, String(document.id)),
        ),
      );
    expect(history.map((entry) => entry.action)).toEqual(
      expect.arrayContaining([
        "document.einvoice_queued",
        "document.einvoice_submitted",
        "document.einvoice_cleared",
      ]),
    );
  });

  it("stamps a Mexican CFDI with the unit's CSD, issues the payment complement, and follows a cancellation to the SAT's answer", async () => {
    const lab = await seedLab("MX");
    loginAs({ userId: lab.userId, organizationId: lab.orgId });
    const csd = testCsd();
    let satState = "Vigente";
    let stamps = 0;
    const authority = fakeAuthority([
      {
        match: (url) => url.endsWith("/management/v2/api/users/balance"),
        reply: {
          json: {
            data: { stampsBalance: 100, isUnlimited: false },
            status: "success",
          },
        },
      },
      {
        match: (url) => url.endsWith("/cfdi33/stamp/v4"),
        get reply() {
          stamps += 1;
          const uuid =
            stamps === 1
              ? "e710e588-269d-421e-81c3-2b77f58c31aa"
              : "a29c3936-89a6-4bfd-ac82-b41da2c51aa4";
          return {
            json: {
              data: {
                uuid,
                cfdi: `<cfdi:Comprobante TipoDeComprobante="${stamps === 1 ? "I" : "P"}"><cfdi:Complemento><tfd:TimbreFiscalDigital UUID="${uuid.toUpperCase()}" FechaTimbrado="2026-12-14T10:14:30" RfcProvCertif="SPR190613I52" SelloCFD="abcdefghIJKLMNOP" NoCertificadoSAT="30001000000500003456" SelloSAT="sat"/></cfdi:Complemento></cfdi:Comprobante>`,
                fechaTimbrado: "2026-12-14T10:14:30",
                selloCFDI: "abcdefghIJKLMNOP",
              },
              status: "success",
            },
          };
        },
      },
      {
        match: (url) => url.endsWith("/cfdi33/cancel/csd"),
        reply: {
          json: {
            data: {
              acuse:
                '<Acuse><Folios xmlns="http://cancelacfd.sat.gob.mx"><UUID>E710E588</UUID><EstatusUUID>201</EstatusUUID></Folios></Acuse>',
            },
            status: "success",
          },
        },
      },
      {
        match: (url) => url.includes("ConsultaCFDIService.svc"),
        get reply() {
          return {
            text: `<s:Envelope><s:Body><ConsultaResponse><ConsultaResult><a:CodigoEstatus>S - Comprobante obtenido satisfactoriamente.</a:CodigoEstatus><a:EsCancelable>Cancelable con aceptación</a:EsCancelable><a:Estado>${satState}</a:Estado><a:EstatusCancelacion>${satState === "Cancelado" ? "Cancelado con aceptación" : "En proceso"}</a:EstatusCancelacion></ConsultaResult></ConsultaResponse></s:Body></s:Envelope>`,
          };
        },
      },
    ]);
    setDeliveryFetchForTests(authority.fetcher);
    const config = {
      provider: "sw_sapien",
      authMode: "token",
      rfc: "EKU9003173C9",
      issuerName: "ESCUELA KEMPER URGATE",
      taxRegime: "601",
      expeditionPostalCode: "42501",
      productCode: "81141504",
      unitCode: "E48",
      series: null,
      timeZone: "America/Mexico_City",
    };
    const refused = await delivery("POST", "/connections", {
      unitId: lab.unitId,
      environment: "sandbox",
      config,
      secret: "sw-token-0001",
      csd: {
        certificateBase64: csd.certificateBase64,
        keyBase64: csd.keyBase64,
        password: "wrong",
      },
    });
    expect(refused.status).toBe(422);
    const connected = await parsedBody(
      await delivery("POST", "/connections", {
        unitId: lab.unitId,
        environment: "sandbox",
        config,
        secret: "sw-token-0001",
        csd: {
          certificateBase64: csd.certificateBase64,
          keyBase64: csd.keyBase64,
          password: csd.password,
        },
      }),
      einvoiceDeliveryEndpoints.connect.response,
    );
    expect(connected.data.csd).toMatchObject({
      certificateNumber: "30001000000500003416",
    });
    const [connection] = await db.select().from(einvoiceConnection);
    expect(connection?.csdEncryptedKey).toBeTruthy();
    expect(connection?.csdEncryptedKey).not.toContain(
      csd.keyBase64.slice(0, 40),
    );
    expect(connection?.csdEncryptedPassword).not.toContain(csd.password);

    const document = await issuedDocument(lab, "MXN");
    const missing = await finance(
      "POST",
      `/documents/${document.id}/einvoice-delivery`,
      { channel: "cfdi" },
    );
    expect(missing.status).toBe(400);
    const sent = await parsedBody(
      await finance("POST", `/documents/${document.id}/einvoice-delivery`, {
        channel: "cfdi",
        options: {
          kind: "cfdi",
          receiverTaxRegime: "601",
          use: "G03",
          paymentMethod: "PPD",
          paymentForm: "99",
        },
      }),
      einvoiceDeliveryEndpoints.sendDocument.response,
    );
    const [stamped] = sent.data.transmissions;
    expect(stamped).toMatchObject({
      channel: "cfdi",
      status: "CLEARED",
      clearanceNumber: "E710E588-269D-421E-81C3-2B77F58C31AA",
      hasReceipt: true,
    });
    const stampCall = authority.calls.find((entry) =>
      entry.url.endsWith("/cfdi33/stamp/v4"),
    );
    expect(stampCall?.body).toContain('NoCertificado="30001000000500003416"');
    expect(stampCall?.body).toContain('MetodoPago="PPD"');
    const [row] = await db.select().from(einvoiceTransmission);
    expect(row?.payload).toContain("<cfdi:Comprobante");
    expect(row?.verificationUrl).toContain(
      "id=E710E588-269D-421E-81C3-2B77F58C31AA",
    );

    const [installment] = await db
      .select({ id: receivableInstallment.id })
      .from(receivableInstallment)
      .where(eq(receivableInstallment.documentId, document.id));
    if (!installment) throw new Error("no installment");
    const [receipt] = await db
      .insert(paymentReceipt)
      .values({
        organizationId: lab.orgId,
        installmentId: installment.id,
        recordedBy: lab.userId,
        receivedAt: new Date("2026-12-20T18:00:00.000Z"),
        amountCents: 10_000,
        paymentMethod: "BANK_TRANSFER",
      })
      .returning({ id: paymentReceipt.id });
    const withPayments = await parsedBody(
      await finance(
        "POST",
        `/documents/${document.id}/einvoice-delivery/payments/${receipt?.id}`,
        { paymentForm: "03" },
      ),
      einvoiceDeliveryEndpoints.sendPaymentComplement.response,
    );
    expect(withPayments.data.payments[0]?.transmissions[0]).toMatchObject({
      subject: "payment",
      status: "CLEARED",
      format: "cfdi-4.0-pagos-2.0",
    });
    const paymentStamp = authority.calls.filter((entry) =>
      entry.url.endsWith("/cfdi33/stamp/v4"),
    )[1];
    expect(paymentStamp?.body).toContain('TipoDeComprobante="P"');
    expect(paymentStamp?.body).toContain(
      'IdDocumento="E710E588-269D-421E-81C3-2B77F58C31AA"',
    );

    const blocked = await finance("POST", `/documents/${document.id}/void`, {
      reason: "Erro",
    });
    expect(blocked.status).toBe(409);

    const cancelled = await parsedBody(
      await delivery("POST", `/transmissions/${stamped?.id}/cancel`, {
        reason: "02",
        replacement: null,
      }),
      einvoiceDeliveryEndpoints.cancelTransmission.response,
    );
    expect(cancelled.data).toMatchObject({
      status: "CANCEL_REQUESTED",
      cancelReason: "02",
    });
    const cancelCall = authority.calls.find((entry) =>
      entry.url.endsWith("/cfdi33/cancel/csd"),
    );
    expect(JSON.parse(cancelCall?.body ?? "{}")).toMatchObject({
      uuid: "e710e588-269d-421e-81c3-2b77f58c31aa",
      motivo: "02",
      password: csd.password,
      b64Key: csd.keyBase64,
    });

    satState = "Cancelado";
    await processScheduledEInvoiceDelivery({
      env: ENV,
      now: new Date(Date.now() + 15 * 60_000),
    });
    const [settled] = await db
      .select({ status: einvoiceTransmission.status })
      .from(einvoiceTransmission)
      .where(eq(einvoiceTransmission.id, stamped?.id ?? 0));
    expect(settled?.status).toBe("CANCELLED");
  });

  it("only owners and admins manage the connections", async () => {
    const technician = await seedLab("MX", "technician");
    loginAs({ userId: technician.userId, organizationId: technician.orgId });
    const response = await delivery("POST", "/connections", {
      unitId: technician.unitId,
      environment: "sandbox",
      config: { provider: "ksef", nip: "2234567895", taxpayerSize: "standard" },
      secret: "ksef-token-0001",
    });
    expect(response.status).toBe(403);
    const list = await delivery("GET", "/connections");
    expect(list.status).toBe(403);
  });
});
