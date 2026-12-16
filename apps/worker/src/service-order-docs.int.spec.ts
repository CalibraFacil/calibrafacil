import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { eq, sql } from "drizzle-orm";
import {
  customer,
  legalMetrologyAuthorization,
  organization,
  serviceOrderIntakeDocument,
} from "@calibra-facil/db/schema";
import type { Env } from "@calibra-facil/jobs-core";
import { db, truncateAll } from "../test/integration/db";
import { makeTestEnv } from "../test/integration/env";
import { seedOrg } from "../test/integration/seed";
import {
  seedDeliveryDocument,
  seedIntakeDocument,
  seedQuote,
  seedServiceOrder,
  seedTag,
} from "../test/integration/seed-service-order";

const FAKE_PDF_BYTES = new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d]);

vi.mock("@calibra-facil/notifications", () => ({
  notify: vi.fn(async () => {}),
}));

import { processBackgroundJob } from "@calibra-facil/jobs-core";

function toRows(result: unknown): unknown[] {
  if (result && typeof result === "object" && "rows" in result) {
    const inner = Reflect.get(result, "rows");
    return Array.isArray(inner) ? inner : [];
  }
  return Array.isArray(result) ? result : [];
}

function field(row: unknown, key: string): unknown {
  return row && typeof row === "object" && key in row
    ? Reflect.get(row, key)
    : undefined;
}

function asString(value: unknown): string {
  return typeof value === "string" ? value : String(value ?? "");
}

async function intakeDocRow(documentId: number) {
  const result = await db.execute(
    sql`SELECT pdf_r2_key, issued_at, issued_by_user_id
        FROM service_order_intake_document WHERE id = ${documentId}`,
  );
  const row = toRows(result)[0];
  return {
    pdf_r2_key: field(row, "pdf_r2_key"),
    issued_at: field(row, "issued_at"),
    issued_by_user_id: field(row, "issued_by_user_id"),
  };
}

async function tagRow(tagId: number) {
  const result = await db.execute(
    sql`SELECT pdf_r2_key, printed_at, printed_by_user_id
        FROM service_order_tag WHERE id = ${tagId}`,
  );
  const row = toRows(result)[0];
  return {
    pdf_r2_key: field(row, "pdf_r2_key"),
    printed_at: field(row, "printed_at"),
    printed_by_user_id: field(row, "printed_by_user_id"),
  };
}

async function quoteRow(quoteId: number) {
  const result = await db.execute(
    sql`SELECT pdf_r2_key FROM service_order_quote WHERE id = ${quoteId}`,
  );
  const row = toRows(result)[0];
  return { pdf_r2_key: field(row, "pdf_r2_key") };
}

async function deliveryDocRow(documentId: number) {
  const result = await db.execute(
    sql`SELECT pdf_r2_key, issued_at, issued_by_user_id
        FROM service_order_delivery_document WHERE id = ${documentId}`,
  );
  const row = toRows(result)[0];
  return {
    pdf_r2_key: field(row, "pdf_r2_key"),
    issued_at: field(row, "issued_at"),
    issued_by_user_id: field(row, "issued_by_user_id"),
  };
}

function installFetchRecorder(): { htmlBodies: string[] } {
  const htmlBodies: string[] = [];
  vi.spyOn(globalThis, "fetch").mockImplementation(async (_url, init) => {
    const body = init?.body;
    if (body instanceof FormData) {
      const filePart = body.get("files");
      if (filePart instanceof Blob) {
        htmlBodies.push(await filePart.text());
      }
    }
    const buffer = new ArrayBuffer(FAKE_PDF_BYTES.byteLength);
    new Uint8Array(buffer).set(FAKE_PDF_BYTES);
    return new Response(buffer, {
      status: 200,
      headers: { "content-type": "application/pdf" },
    });
  });
  return { htmlBodies };
}

function makeRecordingEnv(): { env: Env; putKeys: string[] } {
  const base = makeTestEnv({ GOTENBERG_URL: "http://gotenberg.test" });
  const putKeys: string[] = [];
  const certificates = base.CERTIFICATES_BUCKET;
  const recording: Env = {
    ...base,
    CERTIFICATES_BUCKET: {
      get: (key) => certificates.get(key),
      put: (key, body, options) => {
        putKeys.push(key);
        return certificates.put(key, body, options);
      },
    },
  };
  return { env: recording, putKeys };
}

beforeEach(async () => {
  await truncateAll();
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe("processDocumentMessage / SERVICE_ORDER_* handlers (worker real-DB integration)", () => {
  it("happy-path INTAKE: renders the SO's own data + persists pdf_r2_key/issued_at/issued_by", async () => {
    const { env, putKeys } = makeRecordingEnv();
    const { htmlBodies } = installFetchRecorder();
    const org = await seedOrg({ orgId: "org-1", userId: "user-org-1" });
    const so = await seedServiceOrder({
      organizationId: org.orgId,
      unitId: org.unitId,
      userId: org.userId,
      serviceOrderNumber: "OS-2026-0001",
      customerName: "Cliente Intake",
      assetName: "Balança Intake",
    });
    const intake = await seedIntakeDocument({
      serviceOrderId: so.serviceOrderId,
      serviceOrderNumber: so.serviceOrderNumber,
    });

    await processBackgroundJob(env, {
      type: "SERVICE_ORDER_INTAKE_DOCUMENT",
      serviceOrderId: so.serviceOrderId,
      documentId: intake.documentId,
      userId: org.userId,
    });

    const after = await intakeDocRow(intake.documentId);
    expect(after.pdf_r2_key).toBeTruthy();
    expect(after.issued_at).toBeTruthy();
    expect(after.issued_by_user_id).toBe(org.userId);

    const key = asString(after.pdf_r2_key);
    expect(key).toContain(`org/${org.orgId}-${org.orgId}/`);
    expect(key).toContain("/2026/01/");
    expect(key).toMatch(/intake-v\d+\.pdf$/);
    expect(putKeys).toContain(key);

    expect(htmlBodies).toHaveLength(1);
    expect(htmlBodies[0]).toContain("Cliente Intake");
    expect(htmlBodies[0]).toContain("Balança Intake");
    expect(htmlBodies[0]).toContain("OS-2026-0001");
  });

  it("happy-path TAG: persists pdf_r2_key/printed_at/printed_by on the tag", async () => {
    const { env, putKeys } = makeRecordingEnv();
    const { htmlBodies } = installFetchRecorder();
    const org = await seedOrg({ orgId: "org-1", userId: "user-org-1" });
    const so = await seedServiceOrder({
      organizationId: org.orgId,
      unitId: org.unitId,
      userId: org.userId,
      serviceOrderNumber: "OS-2026-0002",
      customerName: "Cliente Tag",
      assetName: "Balança Tag",
    });
    const tag = await seedTag({
      serviceOrderId: so.serviceOrderId,
      serviceOrderNumber: so.serviceOrderNumber,
    });

    await processBackgroundJob(env, {
      type: "SERVICE_ORDER_TAG",
      serviceOrderId: so.serviceOrderId,
      tagId: tag.tagId,
      userId: org.userId,
    });

    const after = await tagRow(tag.tagId);
    expect(after.pdf_r2_key).toBeTruthy();
    expect(after.printed_at).toBeTruthy();
    expect(after.printed_by_user_id).toBe(org.userId);

    const key = asString(after.pdf_r2_key);
    expect(key).toContain(`org/${org.orgId}-${org.orgId}/`);
    expect(key).toMatch(/tag-.*\.pdf$/);
    expect(putKeys).toContain(key);

    expect(htmlBodies[0]).toContain("Cliente Tag");
    expect(htmlBodies[0]).toContain("Balança Tag");
  });

  it("happy-path QUOTE: persists pdf_r2_key on the quote", async () => {
    const { env, putKeys } = makeRecordingEnv();
    const { htmlBodies } = installFetchRecorder();
    const org = await seedOrg({ orgId: "org-1", userId: "user-org-1" });
    const so = await seedServiceOrder({
      organizationId: org.orgId,
      unitId: org.unitId,
      userId: org.userId,
      serviceOrderNumber: "OS-2026-0003",
      customerName: "Cliente Quote",
      assetName: "Balança Quote",
    });
    const quote = await seedQuote({
      serviceOrderId: so.serviceOrderId,
      serviceOrderNumber: so.serviceOrderNumber,
      userId: org.userId,
    });

    await processBackgroundJob(env, {
      type: "SERVICE_ORDER_QUOTE",
      serviceOrderId: so.serviceOrderId,
      quoteId: quote.quoteId,
      userId: org.userId,
    });

    const after = await quoteRow(quote.quoteId);
    expect(after.pdf_r2_key).toBeTruthy();
    const key = asString(after.pdf_r2_key);
    expect(key).toContain(`org/${org.orgId}-${org.orgId}/`);
    expect(key).toMatch(/quotes\/.*-v\d+\.pdf$/);
    expect(putKeys).toContain(key);

    expect(htmlBodies[0]).toContain("Cliente Quote");
  });

  it("happy-path DELIVERY: persists pdf_r2_key/issued_at/issued_by on the delivery document", async () => {
    const { env, putKeys } = makeRecordingEnv();
    const { htmlBodies } = installFetchRecorder();
    const org = await seedOrg({ orgId: "org-1", userId: "user-org-1" });
    const so = await seedServiceOrder({
      organizationId: org.orgId,
      unitId: org.unitId,
      userId: org.userId,
      serviceOrderNumber: "OS-2026-0004",
      customerName: "Cliente Delivery",
      assetName: "Balança Delivery",
    });
    const delivery = await seedDeliveryDocument({
      serviceOrderId: so.serviceOrderId,
      serviceOrderNumber: so.serviceOrderNumber,
      userId: org.userId,
    });

    await processBackgroundJob(env, {
      type: "SERVICE_ORDER_DELIVERY_RECEIPT",
      serviceOrderId: so.serviceOrderId,
      documentId: delivery.documentId,
      userId: org.userId,
    });

    const after = await deliveryDocRow(delivery.documentId);
    expect(after.pdf_r2_key).toBeTruthy();
    expect(after.issued_at).toBeTruthy();
    expect(after.issued_by_user_id).toBe(org.userId);

    const key = asString(after.pdf_r2_key);
    expect(key).toContain(`org/${org.orgId}-${org.orgId}/`);
    expect(key).toMatch(/delivery-v\d+\.pdf$/);
    expect(putKeys).toContain(key);

    expect(htmlBodies[0]).toContain("Cliente Delivery");
  });

  it("DELIVERY renders the lab's permissionária authorization (nº/UF) in the header", async () => {
    const { env } = makeRecordingEnv();
    const { htmlBodies } = installFetchRecorder();
    const org = await seedOrg({ orgId: "org-1", userId: "user-org-1" });
    await db.insert(legalMetrologyAuthorization).values({
      organizationId: org.orgId,
      kind: "BR_PERMISSIONARIA",
      authority: "Inmetro",
      number: "0123",
      region: "BR-RS",
    });
    const so = await seedServiceOrder({
      organizationId: org.orgId,
      unitId: org.unitId,
      userId: org.userId,
      serviceOrderNumber: "OS-2026-0005",
      customerName: "Cliente Permissionaria",
      assetName: "Balança Permissionaria",
    });
    const delivery = await seedDeliveryDocument({
      serviceOrderId: so.serviceOrderId,
      serviceOrderNumber: so.serviceOrderNumber,
      userId: org.userId,
    });

    await processBackgroundJob(env, {
      type: "SERVICE_ORDER_DELIVERY_RECEIPT",
      serviceOrderId: so.serviceOrderId,
      documentId: delivery.documentId,
      userId: org.userId,
    });

    expect(htmlBodies[0]).toContain("Autorização RBMLQ-I nº 0123/RS");
  });

  it("REQ-WSOD-002 INTAKE persists the EXACT R2 put key onto the intake row (write integrity)", async () => {
    const { env, putKeys } = makeRecordingEnv();
    installFetchRecorder();
    const org = await seedOrg({ orgId: "org-1", userId: "user-org-1" });
    const so = await seedServiceOrder({
      organizationId: org.orgId,
      unitId: org.unitId,
      userId: org.userId,
      serviceOrderNumber: "OS-2026-0005",
      customerName: "Cliente Write",
      assetName: "Balança Write",
    });
    const intake = await seedIntakeDocument({
      serviceOrderId: so.serviceOrderId,
      serviceOrderNumber: so.serviceOrderNumber,
    });

    await processBackgroundJob(env, {
      type: "SERVICE_ORDER_INTAKE_DOCUMENT",
      serviceOrderId: so.serviceOrderId,
      documentId: intake.documentId,
      userId: org.userId,
    });

    expect(putKeys).toHaveLength(1);
    const after = await intakeDocRow(intake.documentId);
    expect(asString(after.pdf_r2_key)).toBe(putKeys[0]);
  });

  it("REQ-WSOD-001 [HIGH RISK] resolves + renders ONLY the target SO's own org data (no cross-tenant leak)", async () => {
    const { env, putKeys } = makeRecordingEnv();
    const { htmlBodies } = installFetchRecorder();

    const orgA = await seedOrg({ orgId: "org-A", userId: "user-A" });
    const soA = await seedServiceOrder({
      organizationId: orgA.orgId,
      unitId: orgA.unitId,
      userId: orgA.userId,
      serviceOrderNumber: "OS-A-0001",
      customerName: "Cliente Alpha",
      assetName: "Balanca Alpha",
    });
    const intakeA = await seedIntakeDocument({
      serviceOrderId: soA.serviceOrderId,
      serviceOrderNumber: soA.serviceOrderNumber,
    });

    const orgB = await seedOrg({ orgId: "org-B", userId: "user-B" });
    const soB = await seedServiceOrder({
      organizationId: orgB.orgId,
      unitId: orgB.unitId,
      userId: orgB.userId,
      serviceOrderNumber: "OS-B-0001",
      customerName: "Cliente Beta",
      assetName: "Balanca Beta",
    });
    const intakeB = await seedIntakeDocument({
      serviceOrderId: soB.serviceOrderId,
      serviceOrderNumber: soB.serviceOrderNumber,
    });

    await processBackgroundJob(env, {
      type: "SERVICE_ORDER_INTAKE_DOCUMENT",
      serviceOrderId: soA.serviceOrderId,
      documentId: intakeA.documentId,
      userId: orgA.userId,
    });

    expect(htmlBodies).toHaveLength(1);
    const html = asString(htmlBodies[0]);
    expect(html).toContain("Cliente Alpha");
    expect(html).toContain("Balanca Alpha");
    expect(html).toContain("OS-A-0001");
    expect(html).not.toContain("Cliente Beta");
    expect(html).not.toContain("Balanca Beta");
    expect(html).not.toContain("OS-B-0001");

    const afterA = await intakeDocRow(intakeA.documentId);
    const keyA = asString(afterA.pdf_r2_key);
    expect(keyA).toContain("org/org-a-org-A/");
    expect(keyA).not.toContain("org-B");
    expect(keyA).not.toContain("org-b");
    expect(keyA).not.toContain("Beta");
    expect(putKeys).toEqual([keyA]);

    const afterB = await intakeDocRow(intakeB.documentId);
    expect(afterB.pdf_r2_key).toBeNull();
    expect(afterB.issued_at).toBeNull();
    expect(afterB.issued_by_user_id).toBeNull();
  });
});

describe("service-order documents in the customer's or the laboratory's language", () => {
  it("prints a quote in the customer's certificate language and a Brazilian lab's in pt-BR", async () => {
    const env = makeTestEnv({ GOTENBERG_URL: "http://gotenberg.test" });
    const { htmlBodies } = installFetchRecorder();
    const org = await seedOrg({ orgId: "org-1", userId: "user-org-1" });
    const english = await seedServiceOrder({
      organizationId: org.orgId,
      unitId: org.unitId,
      userId: org.userId,
      serviceOrderNumber: "OS-2026-0101",
      customerName: "Customer English",
      assetName: "Balance",
    });
    await db
      .update(customer)
      .set({ certificateLanguage: "fr-CA+en" })
      .where(eq(customer.id, english.customerId));
    const brazilian = await seedServiceOrder({
      organizationId: org.orgId,
      unitId: org.unitId,
      userId: org.userId,
      serviceOrderNumber: "OS-2026-0102",
      customerName: "Cliente Brasil",
      assetName: "Balança",
    });
    for (const so of [english, brazilian]) {
      const quote = await seedQuote({
        serviceOrderId: so.serviceOrderId,
        serviceOrderNumber: so.serviceOrderNumber,
        userId: org.userId,
      });
      await processBackgroundJob(env, {
        type: "SERVICE_ORDER_QUOTE",
        serviceOrderId: so.serviceOrderId,
        quoteId: quote.quoteId,
        userId: org.userId,
      });
    }

    expect(htmlBodies).toHaveLength(2);
    expect(htmlBodies[0]).toContain('<html lang="fr-CA">');
    expect(htmlBodies[0]).toContain("Soumission de bon de travail");
    expect(htmlBodies[1]).toContain('<html lang="pt-BR">');
    expect(htmlBodies[1]).toContain("Orçamento de Ordem de Serviço");
  });

  it("prints a German laboratory's tag in German when the customer chose no language", async () => {
    const env = makeTestEnv({ GOTENBERG_URL: "http://gotenberg.test" });
    const { htmlBodies } = installFetchRecorder();
    const org = await seedOrg({ orgId: "org-de", userId: "user-org-de" });
    await db
      .update(organization)
      .set({ country: "DE" })
      .where(eq(organization.id, org.orgId));
    const so = await seedServiceOrder({
      organizationId: org.orgId,
      unitId: org.unitId,
      userId: org.userId,
      serviceOrderNumber: "SA-2026-0001",
      customerName: "Musterwerk GmbH",
      assetName: "Waage",
    });
    const tag = await seedTag({
      serviceOrderId: so.serviceOrderId,
      serviceOrderNumber: so.serviceOrderNumber,
    });

    await processBackgroundJob(env, {
      type: "SERVICE_ORDER_TAG",
      serviceOrderId: so.serviceOrderId,
      tagId: tag.tagId,
      userId: org.userId,
    });

    expect(htmlBodies).toHaveLength(1);
    expect(htmlBodies[0]).toContain('<html lang="de">');
    expect(htmlBodies[0]).toContain("Kunde");
    expect(htmlBodies[0]).not.toContain("Cliente");
  });

  it("stores a re-issued intake document under its own version, leaving the first PDF as issued", async () => {
    const { env, putKeys } = makeRecordingEnv();
    installFetchRecorder();
    const org = await seedOrg({ orgId: "org-1", userId: "user-org-1" });
    const so = await seedServiceOrder({
      organizationId: org.orgId,
      unitId: org.unitId,
      userId: org.userId,
      serviceOrderNumber: "OS-2026-0103",
      customerName: "Cliente Reemissão",
      assetName: "Balança",
    });
    const first = await seedIntakeDocument({
      serviceOrderId: so.serviceOrderId,
      serviceOrderNumber: so.serviceOrderNumber,
    });
    const [second] = await db
      .insert(serviceOrderIntakeDocument)
      .values({
        organizationId: org.orgId,
        serviceOrderId: so.serviceOrderId,
        documentNumber: `${so.serviceOrderNumber}/REC`,
        version: 2,
        type: "combined",
      })
      .returning();
    if (!second) throw new Error("second intake document was not seeded");

    for (const documentId of [first.documentId, second.id]) {
      await processBackgroundJob(env, {
        type: "SERVICE_ORDER_INTAKE_DOCUMENT",
        serviceOrderId: so.serviceOrderId,
        documentId,
        userId: org.userId,
      });
    }

    expect(putKeys).toHaveLength(2);
    expect(putKeys[0]).toMatch(/intake-v1\.pdf$/);
    expect(putKeys[1]).toMatch(/intake-v2\.pdf$/);
    expect(asString((await intakeDocRow(first.documentId)).pdf_r2_key)).toBe(
      putKeys[0],
    );
    expect(asString((await intakeDocRow(second.id)).pdf_r2_key)).toBe(
      putKeys[1],
    );
  });
});
