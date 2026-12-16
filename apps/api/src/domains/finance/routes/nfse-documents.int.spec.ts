import { beforeEach, describe, expect, it, vi } from "vitest";
import { db } from "@calibra-facil/db";
import {
  customer,
  financialAuditLog,
  nfseDocument,
  nfseDocumentLine,
} from "@calibra-facil/db/schema";
import { eq } from "drizzle-orm";
import { loginAs } from "../../../../test/integration/setup";
import { truncateAll } from "../../../../test/integration/db";
import {
  seedBillingLab,
  type BillingLab,
} from "../../../../test/integration/billing-fixtures";
import {
  LAB_CNPJ,
  NFSE_FIXTURE_ACCESS_KEY,
  OTHER_CNPJ,
  memoryNfseStore,
  nfseFixtureXml,
  seedIssuedBillingDocument,
  setOrganizationCnpj,
} from "../../../../test/integration/nfse-fixtures";
import { withStatusRepair } from "../../../../test/integration/state-fixtures";

type MemoryStore = {
  objects: Map<string, Uint8Array>;
  store: import("../nfse/storage").NfseObjectStore;
};

const memory = vi.hoisted(() => {
  const holder: { current: MemoryStore | null } = { current: null };
  return holder;
});

vi.mock("../nfse/storage", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../nfse/storage")>()),
  nfseObjectStore: () => {
    if (!memory.current) throw new Error("no store");
    return memory.current.store;
  },
}));

import { financeRouter } from "./index";
import { setCustomerTaxId } from "../../../../test/integration/seed";

async function call(
  target: BillingLab,
  path: string,
  init: { method?: string; body?: unknown } = {},
) {
  const res = await financeRouter.request(
    `/nfse${path}`,
    {
      method: init.method ?? "GET",
      headers: {
        "content-type": "application/json",
        "x-active-unit-id": String(target.unitId),
      },
      ...(init.body === undefined ? {} : { body: JSON.stringify(init.body) }),
    },
    {},
  );
  const text = await res.text();
  return { status: res.status, body: text ? JSON.parse(text) : null };
}

async function seedLab(
  orgId = "org-a",
  role: "admin" | "technician" = "admin",
) {
  const seeded = await seedBillingLab(orgId, role);
  await setOrganizationCnpj(seeded.orgId, LAB_CNPJ);
  loginAs({ userId: seeded.userId, organizationId: seeded.orgId });
  return seeded;
}

const xmlBase64 = () =>
  Buffer.from(nfseFixtureXml(), "utf8").toString("base64");

beforeEach(async () => {
  await truncateAll();
  vi.stubEnv("BACKGROUND_JOBS_MODE", "queue");
  memory.current = memoryNfseStore();
});

describe("linking an NFS-e issued elsewhere", () => {
  it("REQ-NFSE-LINK-1: by access key alone, the note is recorded as authorised and unverified", async () => {
    const a = await seedLab();
    const document = await seedIssuedBillingDocument(a);
    const linked = await call(a, "/documents/link", {
      method: "POST",
      body: {
        billingDocumentId: document.id,
        accessKey: `NFS ${NFSE_FIXTURE_ACCESS_KEY.slice(0, 25)} ${NFSE_FIXTURE_ACCESS_KEY.slice(25)}`,
      },
    });
    expect(linked.status).toBe(201);
    expect(linked.body.warnings).toEqual(["not_verified"]);
    expect(linked.body.data).toMatchObject({
      billingDocumentId: document.id,
      source: "linked",
      status: "AUTHORIZED",
      accessKey: NFSE_FIXTURE_ACCESS_KEY,
      nfseNumber: "12",
      dpsSeries: 1,
      environment: null,
      hasXml: false,
      hasPdf: false,
      verifiedAt: null,
      consultUrl: null,
      lines: [],
    });

    const listed = await call(a, `/documents?billingDocumentId=${document.id}`);
    expect(listed.status).toBe(200);
    expect(listed.body.data).toHaveLength(1);
    const audit = await db
      .select({ action: financialAuditLog.action })
      .from(financialAuditLog)
      .where(eq(financialAuditLog.entityType, "nfse_document"));
    expect(audit.map((row) => row.action)).toEqual(["nfse.linked"]);
    expect(memory.current?.objects.size).toBe(0);
  });

  it("REQ-NFSE-LINK-2: with the XML, the record carries the note's own data and the file is stored", async () => {
    const a = await seedLab();
    const document = await seedIssuedBillingDocument(a);
    await setCustomerTaxId(a.orgId, a.customerId, "45.997.418/0001-53");

    const linked = await call(a, "/documents/link", {
      method: "POST",
      body: { billingDocumentId: document.id, xmlBase64: xmlBase64() },
    });
    expect(linked.status).toBe(201);
    expect(linked.body.warnings).toEqual([
      "not_verified",
      "signature_not_verified",
    ]);
    expect(linked.body.data.signatureVerified).toBe(false);
    expect(linked.body.data).toMatchObject({
      accessKey: NFSE_FIXTURE_ACCESS_KEY,
      nfseNumber: "12",
      dpsSeries: 1,
      dpsNumber: 5,
      environment: "restricted_production",
      nationalTaxCode: "170901",
      serviceAmountCents: 45_000,
      netAmountCents: 45_000,
      customerTaxId: "45997418000153",
      customerName: "CLIENTE FIXTURE SA",
      hasXml: true,
      hasPdf: false,
    });
    expect(linked.body.data.issuedAt).toBe("2026-12-10T17:32:07.000Z");
    expect(linked.body.data.competenceDate).toBe("2026-12-09T00:00:00.000Z");

    const [row] = await db.select().from(nfseDocument);
    expect(row?.xmlSha256).toMatch(/^[0-9a-f]{64}$/);
    const stored = memory.current?.objects.get(row?.xmlObjectKey ?? "");
    expect(Buffer.from(stored ?? []).toString("utf8")).toBe(nfseFixtureXml());
    expect(row?.xmlObjectKey).toContain(`/nfse/${NFSE_FIXTURE_ACCESS_KEY}/`);

    const file = await call(a, `/documents/${row?.id}/files/xml`);
    expect(file.status).toBe(200);
    expect(file.body.fileName).toBe(`nfse-${NFSE_FIXTURE_ACCESS_KEY}.xml`);
    expect(file.body.url).toContain("https://storage.test/");
    const noPdf = await call(a, `/documents/${row?.id}/files/pdf`);
    expect(noPdf.status).toBe(404);
    expect(noPdf.body.code).toBe("nfse_file_not_available");
  });

  it("REQ-NFSE-LINK-2: a different customer or amount is a warning, not a refusal, and a PDF is kept with the note", async () => {
    const a = await seedLab();
    const document = await seedIssuedBillingDocument(a, [
      { description: "Calibração", totalCents: 99_900 },
    ]);
    const pdf = Buffer.from("%PDF-1.7\n% fixture\n", "latin1");
    const linked = await call(a, "/documents/link", {
      method: "POST",
      body: {
        billingDocumentId: document.id,
        accessKey: NFSE_FIXTURE_ACCESS_KEY,
        xmlBase64: xmlBase64(),
        pdfBase64: pdf.toString("base64"),
      },
    });
    expect(linked.status).toBe(201);
    expect(linked.body.warnings).toEqual([
      "customer_differs",
      "amount_differs",
      "not_verified",
      "signature_not_verified",
    ]);
    expect(linked.body.data.hasPdf).toBe(true);
    expect(memory.current?.objects.size).toBe(2);
  });

  it("REQ-NFSE-LINK-3: refuses a draft or void billing document, a malformed key, a foreign note and a file that is not an NFS-e", async () => {
    const a = await seedLab();
    const issued = await seedIssuedBillingDocument(a);
    const draft = await seedIssuedBillingDocument(a, undefined, "DRAFT");
    const foreignKey = NFSE_FIXTURE_ACCESS_KEY.replace(LAB_CNPJ, OTHER_CNPJ);

    const cases: Array<[unknown, number, string]> = [
      [
        { billingDocumentId: draft.id, accessKey: NFSE_FIXTURE_ACCESS_KEY },
        409,
        "nfse_billing_document_not_issued",
      ],
      [
        { billingDocumentId: issued.id, accessKey: "1234" },
        400,
        "nfse_access_key_invalid",
      ],
      [
        { billingDocumentId: issued.id, accessKey: foreignKey },
        400,
        "nfse_other_emitter",
      ],
      [
        {
          billingDocumentId: issued.id,
          accessKey: NFSE_FIXTURE_ACCESS_KEY.replace("5A7K3", "5A7K4"),
          xmlBase64: xmlBase64(),
        },
        400,
        "nfse_access_key_mismatch",
      ],
      [
        {
          billingDocumentId: issued.id,
          xmlBase64: Buffer.from("<nfeProc/>").toString("base64"),
        },
        400,
        "nfse_xml_invalid",
      ],
      [
        {
          billingDocumentId: issued.id,
          accessKey: NFSE_FIXTURE_ACCESS_KEY,
          pdfBase64: Buffer.from("not a pdf").toString("base64"),
        },
        400,
        "nfse_pdf_invalid",
      ],
    ];
    for (const [body, status, code] of cases) {
      const res = await call(a, "/documents/link", { method: "POST", body });
      expect(res.status, code).toBe(status);
      expect(res.body.code).toBe(code);
    }
    const empty = await call(a, "/documents/link", {
      method: "POST",
      body: { billingDocumentId: issued.id },
    });
    expect(empty.status).toBe(400);
    expect(await db.select().from(nfseDocument)).toHaveLength(0);
    expect(memory.current?.objects.size).toBe(0);
  });

  it("REQ-NFSE-LINK-3: the same note cannot be linked twice in a laboratory", async () => {
    const a = await seedLab();
    const first = await seedIssuedBillingDocument(a);
    const second = await seedIssuedBillingDocument(a);
    const body = { accessKey: NFSE_FIXTURE_ACCESS_KEY };
    expect(
      (
        await call(a, "/documents/link", {
          method: "POST",
          body: { ...body, billingDocumentId: first.id },
        })
      ).status,
    ).toBe(201);
    const again = await call(a, "/documents/link", {
      method: "POST",
      body: { ...body, billingDocumentId: second.id },
    });
    expect(again.status).toBe(409);
    expect(again.body.code).toBe("nfse_already_linked");
    expect(await db.select().from(nfseDocument)).toHaveLength(1);
  });

  it("REQ-NFSE-LINK-3: a technician neither reads nor links", async () => {
    const a = await seedLab("org-a", "technician");
    const document = await seedIssuedBillingDocument(a);
    expect(
      (await call(a, `/documents?billingDocumentId=${document.id}`)).status,
    ).toBe(403);
    const linked = await call(a, "/documents/link", {
      method: "POST",
      body: {
        billingDocumentId: document.id,
        accessKey: NFSE_FIXTURE_ACCESS_KEY,
      },
    });
    expect(linked.status).toBe(403);
  });

  it("REQ-NFSE-LINK-4: unlinking removes the record and its files, and leaves an audit row", async () => {
    const a = await seedLab();
    const document = await seedIssuedBillingDocument(a);
    const linked = await call(a, "/documents/link", {
      method: "POST",
      body: { billingDocumentId: document.id, xmlBase64: xmlBase64() },
    });
    expect(memory.current?.objects.size).toBe(1);

    const removed = await call(a, `/documents/${linked.body.data.id}`, {
      method: "DELETE",
    });
    expect(removed.status).toBe(204);
    expect(await db.select().from(nfseDocument)).toHaveLength(0);
    expect(memory.current?.objects.size).toBe(0);
    const audit = await db
      .select({ action: financialAuditLog.action })
      .from(financialAuditLog)
      .where(eq(financialAuditLog.entityType, "nfse_document"));
    expect(audit.map((row) => row.action)).toEqual([
      "nfse.linked",
      "nfse.unlinked",
    ]);
    const relinked = await call(a, "/documents/link", {
      method: "POST",
      body: {
        billingDocumentId: document.id,
        accessKey: NFSE_FIXTURE_ACCESS_KEY,
      },
    });
    expect(relinked.status).toBe(201);
  });

  it("REQ-NFSE-LINK-4: a note sent or authorised by this system cannot be removed", async () => {
    const a = await seedLab();
    const document = await seedIssuedBillingDocument(a);
    const [issued] = await withStatusRepair((tx) =>
      tx
        .insert(nfseDocument)
        .values({
          organizationId: a.orgId,
          unitId: a.unitId,
          billingDocumentId: document.id,
          source: "issued",
          status: "SENT",
          createdBy: a.userId,
        })
        .returning({ id: nfseDocument.id }),
    );
    const removed = await call(a, `/documents/${issued?.id}`, {
      method: "DELETE",
    });
    expect(removed.status).toBe(409);
    expect(removed.body.code).toBe("nfse_not_removable");
    expect(await db.select().from(nfseDocument)).toHaveLength(1);
  });

  it.each([
    ["DRAFT", "production", "rascunho"],
    ["SENT", "production", "aguardando"],
    ["AUTHORIZED", "production", "autorizada"],
  ] as const)(
    "REQ-NFSE-LINK-5: an outside note is not linked while this system's own note is %s",
    async (status, environment, word) => {
      const a = await seedLab();
      const document = await seedIssuedBillingDocument(a);
      await withStatusRepair((tx) =>
        tx.insert(nfseDocument).values({
          organizationId: a.orgId,
          unitId: a.unitId,
          billingDocumentId: document.id,
          source: "issued",
          status,
          environment,
          createdBy: a.userId,
        }),
      );
      for (const body of [
        { accessKey: NFSE_FIXTURE_ACCESS_KEY },
        { xmlBase64: Buffer.from(nfseFixtureXml(), "utf8").toString("base64") },
      ]) {
        const refused = await call(a, "/documents/link", {
          method: "POST",
          body: { billingDocumentId: document.id, ...body },
        });
        expect(refused.status).toBe(409);
        expect(refused.body.code).toBe("nfse_issue_in_progress");
        expect(refused.body.error).toContain(word);
      }
      expect(await db.select().from(nfseDocument)).toHaveLength(1);
    },
  );

  it("REQ-NFSE-LINK-5: a rejected, a canceled and a test note of this system do not stop a link", async () => {
    const a = await seedLab();
    const document = await seedIssuedBillingDocument(a);
    await withStatusRepair((tx) =>
      tx.insert(nfseDocument).values(
        (
          [
            ["REJECTED", "production"],
            ["CANCELED", "production"],
            ["AUTHORIZED", "restricted_production"],
          ] as const
        ).map(([status, environment]) => ({
          organizationId: a.orgId,
          unitId: a.unitId,
          billingDocumentId: document.id,
          source: "issued" as const,
          status,
          environment,
          createdBy: a.userId,
        })),
      ),
    );
    const linked = await call(a, "/documents/link", {
      method: "POST",
      body: {
        billingDocumentId: document.id,
        accessKey: NFSE_FIXTURE_ACCESS_KEY,
      },
    });
    expect(linked.status).toBe(201);
  });
});

describe("what the database itself refuses", () => {
  async function insertRecord(
    a: BillingLab,
    billingDocumentId: number,
    status: "DRAFT" | "AUTHORIZED",
  ) {
    const [row] = await db
      .insert(nfseDocument)
      .values({
        organizationId: a.orgId,
        unitId: a.unitId,
        billingDocumentId,
        source: status === "DRAFT" ? "issued" : "linked",
        status,
        createdBy: a.userId,
      })
      .returning({ id: nfseDocument.id });
    if (!row) throw new Error("insert failed");
    return row.id;
  }

  it("REQ-NFSE-SM: a record is born a draft or authorised, and only moves along the machine", async () => {
    const a = await seedLab();
    const document = await seedIssuedBillingDocument(a);
    await expect(
      db.insert(nfseDocument).values({
        organizationId: a.orgId,
        unitId: a.unitId,
        billingDocumentId: document.id,
        source: "issued",
        status: "SENT",
        createdBy: a.userId,
      }),
    ).rejects.toThrow();

    const draft = await insertRecord(a, document.id, "DRAFT");
    await expect(
      db
        .update(nfseDocument)
        .set({ status: "AUTHORIZED" })
        .where(eq(nfseDocument.id, draft)),
    ).rejects.toThrow();
    await db
      .update(nfseDocument)
      .set({ status: "SENT" })
      .where(eq(nfseDocument.id, draft));
    await db
      .update(nfseDocument)
      .set({ status: "REJECTED" })
      .where(eq(nfseDocument.id, draft));
    await expect(
      db
        .update(nfseDocument)
        .set({ status: "SENT" })
        .where(eq(nfseDocument.id, draft)),
    ).rejects.toThrow();

    const authorized = await insertRecord(a, document.id, "AUTHORIZED");
    await expect(
      db
        .update(nfseDocument)
        .set({ status: "DRAFT" })
        .where(eq(nfseDocument.id, authorized)),
    ).rejects.toThrow();
    await db
      .update(nfseDocument)
      .set({ status: "CANCELED" })
      .where(eq(nfseDocument.id, authorized));
    await expect(
      db
        .update(nfseDocument)
        .set({ status: "AUTHORIZED" })
        .where(eq(nfseDocument.id, authorized)),
    ).rejects.toThrow();
  });

  it("REQ-NFSE-LINE: a billing line belongs to one live note; a released line can be invoiced again", async () => {
    const a = await seedLab();
    const document = await seedIssuedBillingDocument(a);
    const [itemId] = document.itemIds;
    if (itemId === undefined) throw new Error("no item");
    const first = await insertRecord(a, document.id, "DRAFT");
    const second = await insertRecord(a, document.id, "DRAFT");
    const line = (nfseDocumentId: number) => ({
      organizationId: a.orgId,
      nfseDocumentId,
      billingDocumentItemId: itemId,
      amountCents: 45_000,
    });

    await db.insert(nfseDocumentLine).values(line(first));
    await expect(
      db.insert(nfseDocumentLine).values(line(second)),
    ).rejects.toThrow();

    await db
      .update(nfseDocumentLine)
      .set({ releasedAt: new Date() })
      .where(eq(nfseDocumentLine.nfseDocumentId, first));
    await db.insert(nfseDocumentLine).values(line(second));
    expect(await db.select().from(nfseDocumentLine)).toHaveLength(2);
  });

  it("REQ-NFSE-LAB: laboratory B's billing document and records are out of reach of laboratory A", async () => {
    const b = await seedBillingLab("org-b");
    await setOrganizationCnpj(b.orgId, LAB_CNPJ);
    const bDocument = await seedIssuedBillingDocument(b);
    loginAs({ userId: b.userId, organizationId: b.orgId });
    const bLinked = await call(b, "/documents/link", {
      method: "POST",
      body: { billingDocumentId: bDocument.id, xmlBase64: xmlBase64() },
    });
    expect(bLinked.status).toBe(201);

    const a = await seedLab();
    expect(
      (await call(a, `/documents?billingDocumentId=${bDocument.id}`)).status,
    ).toBe(404);
    const link = await call(a, "/documents/link", {
      method: "POST",
      body: {
        billingDocumentId: bDocument.id,
        accessKey: NFSE_FIXTURE_ACCESS_KEY,
      },
    });
    expect(link.status).toBe(404);
    expect(
      (await call(a, `/documents/${bLinked.body.data.id}/files/xml`)).status,
    ).toBe(404);
    expect(
      (
        await call(a, `/documents/${bLinked.body.data.id}`, {
          method: "DELETE",
        })
      ).status,
    ).toBe(404);

    const aDocument = await seedIssuedBillingDocument(a);
    const own = await call(a, "/documents/link", {
      method: "POST",
      body: {
        billingDocumentId: aDocument.id,
        accessKey: NFSE_FIXTURE_ACCESS_KEY,
      },
    });
    expect(own.status).toBe(201);
    const rows = await db.select().from(nfseDocument);
    expect(rows.map((row) => row.organizationId).toSorted()).toEqual([
      a.orgId,
      b.orgId,
    ]);
  });
});
