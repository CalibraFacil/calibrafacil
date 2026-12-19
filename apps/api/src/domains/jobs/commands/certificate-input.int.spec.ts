import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  CERTIFICATE_LAYOUT_VERSION,
  canonicalJson,
} from "@calibra-facil/certificate-data";
import { db } from "@calibra-facil/db";
import {
  asset,
  assetType,
  authorizedSignatory,
  calibrationJob,
  certificateInput,
  customer,
  jobAuditLog,
  laboratoryAccreditation,
  member,
  organization,
  organizationEventLog,
  organizationUnit,
  referenceStandard,
  service,
  user,
} from "@calibra-facil/db/schema";
import {
  buildOrganizationLogoUrl,
  organizationLogoKey,
} from "@calibra-facil/shared/storage-keys";
import { createHash } from "node:crypto";
import { and, eq, sql } from "drizzle-orm";
import { loginPerRequestHeader } from "../../../../test/integration/setup";
import { truncateAll } from "../../../../test/integration/db";
import { outsideApplication } from "../../../../test/integration/app-role-mode";
import {
  insertJob,
  setJobStatus,
} from "../../../../test/integration/job-fixtures";
import {
  seedOrg,
  setCustomerTaxId,
  setOrganizationCnpj,
  setUnitCnpj,
  setLabAccreditation,
} from "../../../../test/integration/seed";
import { jobsRouter } from "../routes/jobs";
import { certificateLanguageRouter } from "../../org/routes/certificate-language";
import { withStatusRepair } from "../../../../test/integration/state-fixtures";
import { isRecord } from "@calibra-facil/shared/record";
import { certifiableMethodSnapshot } from "../../../../test/integration/certifiable-job";

const mocks = vi.hoisted(() => ({
  enqueue: vi.fn(),
  stageFails: { value: false },
  readImage: vi.fn(),
}));

vi.mock("../../../lib/background-jobs", () => ({
  enqueueBackgroundJob: mocks.enqueue,
}));

vi.mock("../../../lib/background-job-outbox", async (importOriginal) => {
  const actual =
    await importOriginal<typeof import("../../../lib/background-job-outbox")>();
  return {
    ...actual,
    stageBackgroundJob: vi.fn(
      async (...args: Parameters<typeof actual.stageBackgroundJob>) => {
        if (mocks.stageFails.value) throw new Error("queue unavailable");
        return actual.stageBackgroundJob(...args);
      },
    ),
  };
});

vi.mock("../certificates/certificate-input-images", () => ({
  readCertificateImage: mocks.readImage,
}));

vi.mock("@calibra-facil/notifications", () => ({
  notify: vi.fn().mockResolvedValue(undefined),
}));

const JSON_HEADERS = { "content-type": "application/json" };
const ORG = "org-a";
const MAKER = "user-maker";
const CHECKER = "user-checker";
const LOGO_KEY = organizationLogoKey({
  org: { id: ORG, slug: ORG },
  timestamp: 1_760_000_000_000,
  uniqueId: "logo-1",
}).key;
const LOGO_BYTES = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 1, 2, 3]);

function dataUrl(bytes: Uint8Array, type: string) {
  return `data:${type};base64,${Buffer.from(bytes).toString("base64")}`;
}

function sha256Of(value: unknown) {
  return createHash("sha256").update(canonicalJson(value)).digest("hex");
}

function field(value: unknown, key: string): unknown {
  return isRecord(value) ? value[key] : undefined;
}

type Fixture = Awaited<ReturnType<typeof seedFixture>>;

async function seedFixture() {
  const org = await seedOrg({ orgId: ORG, userId: MAKER, role: "admin" });
  await db.insert(user).values({
    id: CHECKER,
    name: "Ana Aprovadora",
    email: "checker@lab.test",
  });
  await db.insert(member).values({
    id: `member-${CHECKER}`,
    organizationId: ORG,
    userId: CHECKER,
    role: "admin",
    createdAt: new Date("2026-01-01T00:00:00.000Z"),
  });
  await withStatusRepair((tx) =>
    tx.insert(referenceStandard).values({
      id: 11,
      organizationId: ORG,
      unitId: org.unitId,
      createdBy: MAKER,
      name: "Massa padrão 1 kg",
      kind: "generic_scalar",
      serialNumber: "SN-STD-11",
      certificateNumber: "RBC-777",
      calibrationDate: new Date("2025-12-01T00:00:00.000Z"),
      nextCalibrationDate: new Date("2027-12-01T00:00:00.000Z"),
      coverageFactor: 2,
      distribution: "normal",
      status: "ACTIVE",
      referenceValue: 1,
      uncertainty: 0.001,
    }),
  );
  await withStatusRepair((tx) =>
    tx.insert(authorizedSignatory).values({
      organizationId: ORG,
      userId: CHECKER,
      assetTypeId: null,
      status: "ACTIVE",
      authorizedBy: MAKER,
    }),
  );
  await db
    .update(organization)
    .set({
      name: "Laboratório Um",
      city: "Curitiba",
      subdivision: "BR-PR",
      technicalManagerName: "Maria Responsável",
      technicalManagerTitle: "Gerente Técnica",
      logo: buildOrganizationLogoUrl(LOGO_KEY, "https://api.example.com"),
    })
    .where(eq(organization.id, ORG));
  await setOrganizationCnpj(ORG, "12345678000199");
  await setLabAccreditation(ORG, {
    number: "0123",
    bodyCode: "cgcre",
    bodyName: "Cgcre",
    active: true,
    validFrom: new Date("2025-01-01T00:00:00.000Z"),
    validUntil: new Date("2099-12-31T00:00:00.000Z"),
  });

  const [cust] = await db
    .insert(customer)
    .values({
      name: "Cliente SA",
      labOrganizationId: ORG,
    })
    .returning({ id: customer.id });
  if (cust) await setCustomerTaxId(ORG, cust.id, "98765432000100");
  const [type] = await db
    .insert(assetType)
    .values({ name: "AT", slug: "at-a", definition: [] })
    .returning({ id: assetType.id });
  if (!cust || !type) throw new Error("seed failed");
  const [ast] = await withStatusRepair((tx) =>
    tx
      .insert(asset)
      .values({
        unitId: org.unitId,
        customerId: cust.id,
        labOrganizationId: sql`(select "lab_organization_id" from "customer" where "id" = ${cust.id})`,
        assetTypeId: type.id,
        name: "Balança Analítica",
        serialNumber: "SN-1",
        tag: "TAG-1",
        manufacturer: "Fabricante",
        model: "MOD-100",
      })
      .returning({ id: asset.id }),
  );
  const [svc] = await db
    .insert(service)
    .values({
      organizationId: ORG,
      unitId: org.unitId,
      name: "Service",
      isActive: true,
    })
    .returning({ id: service.id });
  if (!ast || !svc) throw new Error("seed failed");
  return {
    unitId: org.unitId,
    customerId: cust.id,
    assetId: ast.id,
    serviceId: svc.id,
  };
}

async function seedReviewJob(
  fixture: Fixture,
  overrides: Partial<typeof calibrationJob.$inferInsert> = {},
): Promise<number> {
  const row = await insertJob({
    jobId: `CAL-2026-${Math.floor(Math.random() * 1e6)}`,
    organizationId: ORG,
    unitId: fixture.unitId,
    customerId: fixture.customerId,
    assetId: fixture.assetId,
    serviceId: fixture.serviceId,
    createdBy: MAKER,
    technicianId: MAKER,
    status: "REVIEW",
    performedAt: new Date("2026-03-09T09:00:00.000Z"),
    methodSnapshot: {
      methodId: 1,
      methodName: "Calibração de balança",
      methodVersion: 2,
      accreditedScope: true,
      engineVersion: "1.4.0",
      dataFields: certifiableMethodSnapshot().dataFields,
      variableBindings: [],
      formulas: certifiableMethodSnapshot().formulas,
      measurementModels: [],
      validations: [],
      uncertaintyParams: [],
    },
    data: { pontos: [{ nominal: "500" }] },
    results: {
      erro: ["-0.52"],
      u_c: ["0.06"],
      u_expandida: ["0.12"],
      fator_k: ["2"],
      nu_eff: ["Infinity"],
      __compiledExecution: {
        coverage: { kind: "factor", factor: "2", probability: "0.9545" },
        engine: {
          engineVersion: "1.4.0",
          contractVersion: "1.0",
          moduleSha256: "0".repeat(64),
          moduleVerified: true,
        },
        resultFingerprint: "cf-sha256:result",
        measurementModelResults: [],
      },
    },
    standardsSnapshot: [
      {
        id: 11,
        name: "Massa padrão 1 kg",
        certificateNumber: "RBC-777",
        calibratedBy: "Laboratório RBC",
        calibrationDate: new Date("2025-12-01T00:00:00.000Z"),
        nextCalibrationDate: new Date("2027-12-01T00:00:00.000Z"),
        uncertainty: 0.001,
        uncertaintyUnit: "g",
        coverageFactor: 2,
        distribution: "normal",
        drift: null,
        certifiedValues: null,
      },
    ],
    certificateName: "cert",
    ...overrides,
  });
  return row.id;
}

async function approve(jobId: number, userId = CHECKER) {
  loginPerRequestHeader(ORG);
  return jobsRouter.request(`/${jobId}/approve`, {
    method: "POST",
    headers: { ...JSON_HEADERS, "x-test-user-id": userId },
    body: JSON.stringify({ outsideScopeConfirmed: true }),
  });
}

async function frozenRows(jobId: number) {
  return db
    .select()
    .from(certificateInput)
    .where(
      and(
        eq(certificateInput.jobId, jobId),
        eq(certificateInput.organizationId, ORG),
      ),
    );
}

async function jobStatus(jobId: number) {
  const [row] = await db
    .select({ status: calibrationJob.status })
    .from(calibrationJob)
    .where(
      and(eq(calibrationJob.id, jobId), eq(calibrationJob.organizationId, ORG)),
    );
  return row?.status;
}

async function approveAuditRows(jobId: number) {
  const rows = await db
    .select({ action: jobAuditLog.action, changes: jobAuditLog.changes })
    .from(jobAuditLog)
    .where(
      and(eq(jobAuditLog.jobId, jobId), eq(jobAuditLog.organizationId, ORG)),
    );
  return rows.filter((row) => row.action === "approve");
}

async function expectTriggerRefusal(run: () => Promise<unknown>) {
  const error = await run().then(
    () => null,
    (caught: unknown) => caught,
  );
  expect(error, "the database must refuse the write").not.toBeNull();
  const cause = field(error, "cause");
  const message = `${error instanceof Error ? error.message : ""} ${
    cause instanceof Error ? cause.message : ""
  }`;
  expect(message).toMatch(/certificate_input|immutable/);
}

beforeEach(async () => {
  await truncateAll();
  mocks.enqueue.mockReset();
  mocks.enqueue.mockResolvedValue({ messageId: "test-noop" });
  mocks.stageFails.value = false;
  mocks.readImage.mockReset();
  mocks.readImage.mockImplementation(async (key: string) => {
    if (key === LOGO_KEY) return LOGO_BYTES;
    return null;
  });
});

describe("REQ-CIN-1: approval freezes the certificate input", () => {
  it("REQ-CIN-1 [HIGH RISK] persists the frozen document with everything the renderer needs, and records its sha256 on the approve audit row", async () => {
    const fixture = await seedFixture();
    const jobId = await seedReviewJob(fixture);

    const response = await approve(jobId);
    expect(response.status).toBe(200);

    const rows = await frozenRows(jobId);
    expect(rows).toHaveLength(1);
    const [row] = rows;
    if (!row) throw new Error("no frozen row");
    expect(row.organizationId).toBe(ORG);
    expect(row.schemaVersion).toBe(1);
    expect(row.layoutKey).toBe("calibration-certificate-fixed");
    expect(row.engineVersion).toBe("1.4.0");
    expect(row.engineModuleSha256).toBe("0".repeat(64));
    expect(row.engineModuleVerified).toBe(true);

    const input = row.input;
    const job = field(input, "job");
    expect(field(job, "lab")).toMatchObject({
      name: "Laboratório Um",
      cnpj: "12.345.678/0001-99",
      accreditationNumber: "0123",
      accreditationBody: "Cgcre",
      accreditationActive: true,
      city: "Curitiba",
      technicalManagerTitle: "Gerente Técnica",
      logo: dataUrl(LOGO_BYTES, "image/png"),
    });
    expect(field(job, "approverName")).toBe("Ana Aprovadora");
    expect(job).not.toHaveProperty("approverSignatureUrl");
    expect(field(job, "customer")).toMatchObject({
      name: "Cliente SA",
      taxId: "98.765.432/0001-00",
    });
    expect(field(job, "asset")).toMatchObject({
      name: "Balança Analítica",
      serialNumber: "SN-1",
      tag: "TAG-1",
    });
    expect(field(job, "results")).toMatchObject({
      erro: ["-0.52"],
      u_expandida: ["0.12"],
      fator_k: ["2"],
    });
    expect(field(job, "standardsSnapshot")).toMatchObject([
      { certificateNumber: "RBC-777", calibratedBy: "Laboratório RBC" },
    ]);
    expect(field(job, "methodSnapshot")).toMatchObject({
      methodName: "Calibração de balança",
      methodVersion: 2,
    });
    const [approved] = await db
      .select({ approvedAt: calibrationJob.approvedAt })
      .from(calibrationJob)
      .where(
        and(
          eq(calibrationJob.id, jobId),
          eq(calibrationJob.organizationId, ORG),
        ),
      );
    expect(field(input, "seal")).toEqual({
      accredited: false,
      evaluatedAt: approved?.approvedAt?.toISOString(),
      withheldReason: "scope_no_scope_lines",
      scopeEvaluation: expect.objectContaining({
        status: "NO_SCOPE_LINES",
        findings: [],
      }),
      verdict: "outside",
      outsidePointsMarked: false,
    });
    expect(field(job, "approvedAt")).toBe(approved?.approvedAt?.toISOString());

    expect(row.sha256).toBe(sha256Of(input));
    const audit = await approveAuditRows(jobId);
    expect(audit).toHaveLength(1);
    expect(field(audit[0]?.changes, "certificateInputSha256")).toBe(row.sha256);
  });

  it("REQ-CIN-1 [HIGH RISK] a failure after the freeze rolls back the status, the frozen input and the audit row together", async () => {
    const fixture = await seedFixture();
    const jobId = await seedReviewJob(fixture);
    mocks.stageFails.value = true;

    const response = await approve(jobId);

    expect(response.status).toBe(500);
    expect(await jobStatus(jobId)).toBe("REVIEW");
    expect(await frozenRows(jobId)).toHaveLength(0);
    expect(await approveAuditRows(jobId)).toHaveLength(0);
  });

  it("REQ-CIN-1 [HIGH RISK] an image storage failure aborts the approval instead of freezing a certificate without its image", async () => {
    const fixture = await seedFixture();
    const jobId = await seedReviewJob(fixture);
    mocks.readImage.mockRejectedValue(new Error("storage down"));

    const response = await approve(jobId);

    expect(response.status).toBe(500);
    expect(await jobStatus(jobId)).toBe("REVIEW");
    expect(await frozenRows(jobId)).toHaveLength(0);
  });

  it("REQ-CIN-1 [HIGH RISK] the images are read from storage BEFORE the approval transaction: the job row is not locked while storage is called", async () => {
    const fixture = await seedFixture();
    const jobId = await seedReviewJob(fixture);
    const lockedDuringRead: boolean[] = [];
    mocks.readImage.mockImplementation(async (key: string) => {
      try {
        await outsideApplication(() =>
          db.transaction((tx) =>
            tx.execute(
              sql`select id from calibration_job where id = ${jobId} for share nowait`,
            ),
          ),
        );
        lockedDuringRead.push(false);
      } catch {
        lockedDuringRead.push(true);
      }
      return key === LOGO_KEY ? LOGO_BYTES : null;
    });

    expect((await approve(jobId)).status).toBe(200);

    expect(lockedDuringRead).toEqual([false]);
  });

  it("REQ-CIN-1 [HIGH RISK] a logo replaced between the storage read and the lock is a retryable conflict: nothing frozen, the retry freezes the new one", async () => {
    const fixture = await seedFixture();
    const jobId = await seedReviewJob(fixture);
    const newKey = organizationLogoKey({
      org: { id: ORG, slug: ORG },
      timestamp: 1_770_000_000_000,
      uniqueId: "logo-2",
    }).key;
    const newBytes = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 4, 4, 4]);
    let replaced = false;
    mocks.readImage.mockImplementation(async (key: string) => {
      if (key === LOGO_KEY && !replaced) {
        replaced = true;
        await db
          .update(organization)
          .set({
            logo: buildOrganizationLogoUrl(newKey, "https://api.example.com"),
          })
          .where(eq(organization.id, ORG));
        return LOGO_BYTES;
      }
      if (key === newKey) return newBytes;
      return key === LOGO_KEY ? LOGO_BYTES : null;
    });

    const conflict = await approve(jobId);

    expect(conflict.status).toBe(409);
    expect(await jobStatus(jobId)).toBe("REVIEW");
    expect(await frozenRows(jobId)).toHaveLength(0);
    expect(await approveAuditRows(jobId)).toHaveLength(0);

    expect((await approve(jobId)).status).toBe(200);
    const [row] = await frozenRows(jobId);
    expect(field(field(field(row?.input, "job"), "lab"), "logo")).toBe(
      dataUrl(newBytes, "image/png"),
    );
  });

  it("REQ-CIN-1 an image that no object backs is frozen as absent (logo kept as stored), like the render did before", async () => {
    const fixture = await seedFixture();
    const jobId = await seedReviewJob(fixture);
    mocks.readImage.mockResolvedValue(null);

    expect((await approve(jobId)).status).toBe(200);

    const [row] = await frozenRows(jobId);
    const job = field(row?.input, "job");
    expect(field(field(job, "lab"), "logo")).toBe(
      buildOrganizationLogoUrl(LOGO_KEY, "https://api.example.com"),
    );
  });

  it("REQ-CIN-1 a lab whose accreditation vigência has ended at approval is frozen without the seal", async () => {
    const fixture = await seedFixture();
    await setLabAccreditation(ORG, {
      validUntil: new Date("2026-01-31T00:00:00.000Z"),
    });
    const jobId = await seedReviewJob(fixture);

    expect((await approve(jobId)).status).toBe(200);

    const [row] = await frozenRows(jobId);
    expect(field(field(row?.input, "seal"), "accredited")).toBe(false);
  });

  it("REQ-CIN-1 [HIGH RISK] an approval reverted after a failed dispatch leaves no frozen input behind, and the retry freezes a fresh one", async () => {
    const fixture = await seedFixture();
    const jobId = await seedReviewJob(fixture);
    mocks.enqueue.mockRejectedValueOnce(new Error("queue down"));

    const failed = await approve(jobId);
    expect(failed.status).not.toBe(200);
    expect(await jobStatus(jobId)).toBe("REVIEW");
    expect(await frozenRows(jobId)).toHaveLength(0);

    await db
      .update(organization)
      .set({ name: "Laboratório Renomeado" })
      .where(eq(organization.id, ORG));
    expect((await approve(jobId)).status).toBe(200);
    const rows = await frozenRows(jobId);
    expect(rows).toHaveLength(1);
    expect(field(field(field(rows[0]?.input, "job"), "lab"), "name")).toBe(
      "Laboratório Renomeado",
    );
  });

  it("REQ-CIN-1 a job rejected after a render failure and approved again replaces its stale frozen input", async () => {
    const fixture = await seedFixture();
    const jobId = await seedReviewJob(fixture);
    expect((await approve(jobId)).status).toBe(200);
    const [first] = await frozenRows(jobId);

    await setJobStatus(jobId, "REVIEW");
    await db
      .update(organization)
      .set({ name: "Laboratório Renomeado" })
      .where(eq(organization.id, ORG));

    expect((await approve(jobId)).status).toBe(200);

    const rows = await frozenRows(jobId);
    expect(rows).toHaveLength(1);
    expect(rows[0]?.sha256).not.toBe(first?.sha256);
    expect(field(field(field(rows[0]?.input, "job"), "lab"), "name")).toBe(
      "Laboratório Renomeado",
    );
  });
});

describe("roadmap 2 C1/C2: the content decisions are frozen at approval", () => {
  async function assetTypeIdOf(fixture: Fixture): Promise<number> {
    const [row] = await db
      .select({ assetTypeId: asset.assetTypeId })
      .from(asset)
      .where(eq(asset.id, fixture.assetId));
    if (!row) throw new Error("asset missing");
    return row.assetTypeId;
  }

  async function frozenJob(jobId: number): Promise<unknown> {
    const [row] = await frozenRows(jobId);
    return field(row?.input, "job");
  }

  it("REQ-C1-2 [HIGH RISK] the signatory is the approver's authorized-signatory record, with ITS title, not the lab profile's technical-manager title", async () => {
    const fixture = await seedFixture();
    const assetTypeId = await assetTypeIdOf(fixture);
    await db
      .update(authorizedSignatory)
      .set({ title: "Signatário Autorizado (geral)" })
      .where(eq(authorizedSignatory.userId, CHECKER));
    await withStatusRepair((tx) =>
      tx.insert(authorizedSignatory).values({
        organizationId: ORG,
        userId: CHECKER,
        assetTypeId,
        title: "Signatária Autorizada — Massa",
        authorizedBy: MAKER,
      }),
    );
    const jobId = await seedReviewJob(fixture);

    expect((await approve(jobId)).status).toBe(200);

    const job = await frozenJob(jobId);
    expect(field(job, "signatory")).toMatchObject({
      name: "Ana Aprovadora",
      title: "Signatária Autorizada — Massa",
      assetTypeId,
    });
    expect(field(field(job, "lab"), "technicalManagerTitle")).toBe(
      "Gerente Técnica",
    );
    expect(field(field(job, "signatory"), "title")).not.toBe("Gerente Técnica");
  });

  it("REQ-C1-2 the frozen title does not follow a later edit of the record", async () => {
    const fixture = await seedFixture();
    await db
      .update(authorizedSignatory)
      .set({ title: "Título na aprovação" })
      .where(eq(authorizedSignatory.userId, CHECKER));
    const jobId = await seedReviewJob(fixture);
    expect((await approve(jobId)).status).toBe(200);

    await db
      .update(authorizedSignatory)
      .set({ title: "Título alterado depois" })
      .where(eq(authorizedSignatory.organizationId, ORG));

    expect(field(field(await frozenJob(jobId), "signatory"), "title")).toBe(
      "Título na aprovação",
    );
  });

  it("REQ-C1-2 an org with no signatory roster freezes no signatory (name only on the certificate, never the manager's title)", async () => {
    const fixture = await seedFixture();
    await db
      .delete(authorizedSignatory)
      .where(eq(authorizedSignatory.organizationId, ORG));
    await setLabAccreditation(ORG, { active: false });
    const jobId = await seedReviewJob(fixture);
    expect((await approve(jobId)).status).toBe(200);
    expect(field(await frozenJob(jobId), "signatory")).toBeNull();
  });

  it("REQ-C1-2 an approver without a record is refused when the org keeps a roster (existing gate)", async () => {
    const fixture = await seedFixture();
    await db
      .delete(authorizedSignatory)
      .where(eq(authorizedSignatory.userId, CHECKER));
    await withStatusRepair((tx) =>
      tx.insert(authorizedSignatory).values({
        organizationId: ORG,
        userId: MAKER,
        assetTypeId: null,
        authorizedBy: MAKER,
      }),
    );
    const jobId = await seedReviewJob(fixture);
    const response = await approve(jobId);
    expect(response.status).not.toBe(200);
    expect(await frozenRows(jobId)).toHaveLength(0);
  });

  it("REQ-C2-1 the calibrating body is the organization when the unit declares no CNPJ of its own", async () => {
    const fixture = await seedFixture();
    const jobId = await seedReviewJob(fixture);
    expect((await approve(jobId)).status).toBe(200);
    expect(field(await frozenJob(jobId), "calibratingBody")).toMatchObject({
      source: "organization",
      unitId: fixture.unitId,
      legalName: "Laboratório Um",
      cnpj: "12345678000199",
      city: "Curitiba",
      state: "PR",
    });
  });

  it("REQ-C2-1 [HIGH RISK] a unit that declares its own CNPJ is the calibrating body: its legal name, CNPJ and address are frozen", async () => {
    const fixture = await seedFixture();
    await db
      .update(organizationUnit)
      .set({
        legalName: "Laboratório Um Filial Sul Ltda",
        street: "Av. da Filial",
        number: "200",
        city: "Pelotas",
        subdivision: "BR-RS",
      })
      .where(eq(organizationUnit.id, fixture.unitId));
    await setUnitCnpj(ORG, fixture.unitId, "98765432000155");
    const jobId = await seedReviewJob(fixture);
    expect((await approve(jobId)).status).toBe(200);

    expect(field(await frozenJob(jobId), "calibratingBody")).toMatchObject({
      source: "unit",
      unitId: fixture.unitId,
      legalName: "Laboratório Um Filial Sul Ltda",
      cnpj: "98765432000155",
      street: "Av. da Filial",
      city: "Pelotas",
      state: "RS",
    });

    await db
      .update(organizationUnit)
      .set({ city: "Outra cidade" })
      .where(eq(organizationUnit.id, fixture.unitId));
    expect(
      field(field(await frozenJob(jobId), "calibratingBody"), "city"),
    ).toBe("Pelotas");
  });

  it("REQ-C2-2 [HIGH RISK] traceability is frozen as NOT verified when the provider is only named (free text)", async () => {
    const fixture = await seedFixture();
    const jobId = await seedReviewJob(fixture);
    expect((await approve(jobId)).status).toBe(200);
    expect(field(await frozenJob(jobId), "traceability")).toMatchObject({
      verified: false,
      providers: [],
      failures: [{ standardId: 11, reason: "provider_not_accredited" }],
    });
  });

  it("REQ-C2-2 [HIGH RISK] traceability is frozen as verified when every standard has an accredited, MRA-recognised provider and a certificate valid on the calibration day", async () => {
    const fixture = await seedFixture();
    const jobId = await seedReviewJob(fixture, {
      standardsSnapshot: [
        {
          id: 11,
          name: "Massa padrão 1 kg",
          certificateNumber: "RBC-777",
          calibratedBy: "Laboratório RBC",
          calibrationProvider: {
            accreditationNumber: "CAL 0123",
            mraRecognized: true,
          },
          calibrationDate: new Date("2025-12-01T00:00:00.000Z"),
          nextCalibrationDate: new Date("2027-12-01T00:00:00.000Z"),
          uncertainty: 0.001,
          uncertaintyUnit: "g",
          coverageFactor: 2,
          distribution: "normal",
          drift: null,
          certifiedValues: null,
        },
      ],
    });
    expect((await approve(jobId)).status).toBe(200);
    expect(field(await frozenJob(jobId), "traceability")).toMatchObject({
      verified: true,
      providers: [{ name: "Laboratório RBC", accreditationNumber: "CAL 0123" }],
      failures: [],
    });
  });

  it("REQ-C2-2 an expired standard certificate on the calibration day is not verified", async () => {
    const fixture = await seedFixture();
    const jobId = await seedReviewJob(fixture, {
      standardsSnapshot: [
        {
          id: 11,
          name: "Massa padrão 1 kg",
          certificateNumber: "RBC-777",
          calibratedBy: "Laboratório RBC",
          calibrationProvider: {
            accreditationNumber: "CAL 0123",
            mraRecognized: true,
          },
          calibrationDate: new Date("2024-01-01T00:00:00.000Z"),
          nextCalibrationDate: new Date("2026-01-01T00:00:00.000Z"),
          uncertainty: 0.001,
          uncertaintyUnit: "g",
          coverageFactor: 2,
          distribution: "normal",
          drift: null,
          certifiedValues: null,
        },
      ],
    });
    expect((await approve(jobId)).status).toBe(200);
    expect(
      field(field(await frozenJob(jobId), "traceability"), "verified"),
    ).toBe(false);
  });

  it("freezes the lab's accreditation row with its uploaded mark, the combined mark only once authorized, and the lab's paper", async () => {
    const fixture = await seedFixture();
    const markKey = "accreditation-marks/org-a/1/mark-1-a";
    const combinedKey = "accreditation-marks/org-a/1/combined-1-b";
    const markBytes = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 4, 4, 4]);
    const combinedBytes = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 5, 5, 5]);
    const previous = mocks.readImage.getMockImplementation();
    mocks.readImage.mockImplementation(async (key: string) =>
      key === markKey
        ? markBytes
        : key === combinedKey
          ? combinedBytes
          : previous?.(key),
    );
    const [row] = await db
      .update(laboratoryAccreditation)
      .set({
        bodyCode: "cgcre",
        bodyName: null,
        number: "0123",
        active: true,
        grantedAt: new Date("2019-03-14T00:00:00.000Z"),
        validFrom: new Date("2025-01-01T00:00:00.000Z"),
        validUntil: new Date("2099-12-31T00:00:00.000Z"),
        markImageKey: markKey,
        markImageContentType: "image/png",
        combinedMarkImageKey: combinedKey,
        combinedMarkImageContentType: "image/png",
        combinedMarkAuthorized: false,
        markOnLabels: true,
      })
      .where(eq(laboratoryAccreditation.organizationId, ORG))
      .returning({ id: laboratoryAccreditation.id });
    await db
      .update(organization)
      .set({ paperSize: "Letter" })
      .where(eq(organization.id, ORG));

    const jobId = await seedReviewJob(fixture);
    expect((await approve(jobId)).status).toBe(200);
    const [frozen] = await frozenRows(jobId);
    expect(field(frozen?.input, "paper")).toBe("Letter");
    const lab = field(field(frozen?.input, "job"), "lab");
    expect(field(lab, "accreditationNumber")).toBe("0123");
    expect(field(lab, "accreditations")).toEqual([
      {
        id: row?.id,
        bodyCode: "cgcre",
        bodyName: null,
        number: "0123",
        scopeLabel: null,
        grantedAt: "2019-03-14",
        validFrom: "2025-01-01",
        validUntil: "2099-12-31",
        markImage: dataUrl(markBytes, "image/png"),
        combinedMarkImage: null,
        markOnLabels: true,
      },
    ]);

    await db
      .update(laboratoryAccreditation)
      .set({ combinedMarkAuthorized: true })
      .where(eq(laboratoryAccreditation.organizationId, ORG));
    const second = await seedReviewJob(fixture);
    expect((await approve(second)).status).toBe(200);
    const [again] = await frozenRows(second);
    const accreditations = field(
      field(field(again?.input, "job"), "lab"),
      "accreditations",
    );
    expect(Array.isArray(accreditations) && accreditations[0]).toMatchObject({
      combinedMarkImage: dataUrl(combinedBytes, "image/png"),
    });
  });

  it("freezes the lab's signing profile, and for an ESIGN lab who signed, when and the intent shown", async () => {
    const fixture = await seedFixture();
    const brazilian = await seedReviewJob(fixture);
    expect((await approve(brazilian)).status).toBe(200);
    const [icp] = await frozenRows(brazilian);
    expect(field(icp?.input, "signing")).toEqual({ profile: "icp_brasil" });

    await db
      .update(organization)
      .set({ country: "US" })
      .where(eq(organization.id, ORG));
    const american = await seedReviewJob(fixture);
    expect((await approve(american)).status).toBe(200);
    const [esign] = await frozenRows(american);
    const signing = field(esign?.input, "signing");
    expect(signing).toMatchObject({
      profile: "esign_simple",
      electronicSignature: {
        signerUserId: CHECKER,
        intent: "approve_and_sign_v1",
      },
    });
    expect(field(field(signing, "electronicSignature"), "signerName")).toEqual(
      expect.any(String),
    );

    await db
      .update(organization)
      .set({ country: "DE", signingProfile: "eu_seal_qualified_certificate" })
      .where(eq(organization.id, ORG));
    const german = await seedReviewJob(fixture);
    expect((await approve(german)).status).toBe(200);
    const [seal] = await frozenRows(german);
    expect(field(seal?.input, "signing")).toEqual({
      profile: "eu_seal_qualified_certificate",
    });
    const [stillEsign] = await frozenRows(american);
    expect(field(stillEsign?.input, "signing")).toMatchObject({
      profile: "esign_simple",
    });
  });

  it("every new input is frozen under the layout that carries these rules", async () => {
    const fixture = await seedFixture();
    const jobId = await seedReviewJob(fixture);
    expect((await approve(jobId)).status).toBe(200);
    const [row] = await frozenRows(jobId);
    expect(row?.layoutVersion).toBe(CERTIFICATE_LAYOUT_VERSION);
    expect(field(field(row?.input, "layout"), "version")).toBe(
      CERTIFICATE_LAYOUT_VERSION,
    );
  });
});

describe("REQ-CIN-3: the frozen input is immutable after approval", () => {
  it("REQ-CIN-3 [HIGH RISK] the database refuses to change or delete the input of an approved job", async () => {
    const fixture = await seedFixture();
    const jobId = await seedReviewJob(fixture);
    expect((await approve(jobId)).status).toBe(200);
    const [before] = await frozenRows(jobId);

    await expectTriggerRefusal(() =>
      db
        .update(certificateInput)
        .set({ input: { tampered: true } })
        .where(eq(certificateInput.jobId, jobId)),
    );
    await expectTriggerRefusal(() =>
      db
        .update(certificateInput)
        .set({ sha256: "0".repeat(64) })
        .where(eq(certificateInput.jobId, jobId)),
    );
    await expectTriggerRefusal(() =>
      db.delete(certificateInput).where(eq(certificateInput.jobId, jobId)),
    );

    await setJobStatus(jobId, "APPROVED");
    await expectTriggerRefusal(() =>
      db
        .update(certificateInput)
        .set({ input: { tampered: true } })
        .where(eq(certificateInput.jobId, jobId)),
    );
    await expectTriggerRefusal(() =>
      db.delete(certificateInput).where(eq(certificateInput.jobId, jobId)),
    );

    const [after] = await frozenRows(jobId);
    expect(after?.input).toEqual(before?.input);
    expect(after?.sha256).toBe(before?.sha256);
  });

  it("REQ-CIN-3 the one allowed way out is the job being back in REVIEW (the approval did not complete)", async () => {
    const fixture = await seedFixture();
    const jobId = await seedReviewJob(fixture);
    expect((await approve(jobId)).status).toBe(200);

    await setJobStatus(jobId, "REVIEW");
    await db.delete(certificateInput).where(eq(certificateInput.jobId, jobId));

    expect(await frozenRows(jobId)).toHaveLength(0);
  });

  it("REQ-CIN-3 the seed escape hatch lifts the guard for one transaction only", async () => {
    const fixture = await seedFixture();
    const jobId = await seedReviewJob(fixture);
    expect((await approve(jobId)).status).toBe(200);

    await db.transaction(async (tx) => {
      await tx.execute(
        sql`select set_config('calibra.allow_audit_rewrite', 'on', true)`,
      );
      await tx
        .update(certificateInput)
        .set({ engineVersion: "rewritten" })
        .where(eq(certificateInput.jobId, jobId));
    });
    await expectTriggerRefusal(() =>
      db
        .update(certificateInput)
        .set({ engineVersion: "again" })
        .where(eq(certificateInput.jobId, jobId)),
    );
  });

  it("REQ-CIN-3 [HIGH RISK] an amendment is a new job with its own frozen input; the original's stays untouched", async () => {
    const fixture = await seedFixture();
    const originalId = await seedReviewJob(fixture);
    expect((await approve(originalId)).status).toBe(200);
    const [originalFrozen] = await frozenRows(originalId);

    await setJobStatus(originalId, "APPROVED");

    loginPerRequestHeader(ORG);
    const amend = await jobsRouter.request(`/${originalId}/amend`, {
      method: "POST",
      headers: { ...JSON_HEADERS, "x-test-user-id": MAKER },
      body: JSON.stringify({ reason: "Erro de digitação no cliente" }),
    });
    expect(amend.status).toBe(201);

    const [amended] = await db
      .select({ id: calibrationJob.id, jobId: calibrationJob.jobId })
      .from(calibrationJob)
      .where(
        and(
          eq(calibrationJob.supersedesId, originalId),
          eq(calibrationJob.organizationId, ORG),
        ),
      );
    if (!amended) throw new Error("no amendment created");
    expect(await frozenRows(amended.id)).toHaveLength(0);

    await setJobStatus(amended.id, "REVIEW");
    await db
      .update(customer)
      .set({ name: "Cliente SA (corrigido)" })
      .where(eq(customer.labOrganizationId, ORG));
    expect((await approve(amended.id)).status).toBe(200);

    const [amendedFrozen] = await frozenRows(amended.id);
    expect(amendedFrozen?.id).not.toBe(originalFrozen?.id);
    expect(amendedFrozen?.sha256).not.toBe(originalFrozen?.sha256);
    const job = field(amendedFrozen?.input, "job");
    expect(field(field(job, "customer"), "name")).toBe(
      "Cliente SA (corrigido)",
    );
    expect(field(job, "supersedesId")).toBe(originalId);
    expect(field(job, "amendmentReason")).toBe("Erro de digitação no cliente");
    expect(field(job, "amendmentNumber")).toBe(1);
    expect(field(job, "originalJobId")).toBeTruthy();

    const [originalAfter] = await frozenRows(originalId);
    expect(originalAfter?.input).toEqual(originalFrozen?.input);
    expect(
      field(field(field(originalAfter?.input, "job"), "customer"), "name"),
    ).toBe("Cliente SA");
  });
});

describe("REQ-CIN-5: certificate_input is a tenant row, 1:1 with its job", () => {
  it("REQ-CIN-5 carries the job's organization and allows one row per job", async () => {
    const fixture = await seedFixture();
    const jobId = await seedReviewJob(fixture);
    expect((await approve(jobId)).status).toBe(200);
    const [row] = await frozenRows(jobId);
    if (!row) throw new Error("no frozen row");

    expect(row.organizationId).toBe(ORG);
    await expect(
      db.insert(certificateInput).values({
        organizationId: row.organizationId,
        jobId,
        schemaVersion: row.schemaVersion,
        input: row.input,
        sha256: row.sha256,
        layoutKey: row.layoutKey,
        layoutVersion: row.layoutVersion,
      }),
    ).rejects.toThrow();
  });

  it("REQ-CIN-5 the composite (job_id, organization_id) key refuses a row that points at another tenant's job", async () => {
    const fixture = await seedFixture();
    const jobId = await seedReviewJob(fixture);
    await seedOrg({ orgId: "org-b", userId: "user-b" });

    await expect(
      db.insert(certificateInput).values({
        organizationId: "org-b",
        jobId,
        schemaVersion: 1,
        input: {},
        sha256: "0".repeat(64),
        layoutKey: "calibration-certificate-fixed",
        layoutVersion: "1.0.0",
      }),
    ).rejects.toThrow();
  });
});

describe("the certificate language is frozen at approval", () => {
  async function setLabLanguage(language: "pt-BR" | "en" | "fr-CA" | "es") {
    await db
      .update(organization)
      .set({ certificateLanguage: language })
      .where(eq(organization.id, ORG));
  }

  async function amendmentOf(originalId: number) {
    const [amended] = await db
      .select({
        id: calibrationJob.id,
        certificateLanguage: calibrationJob.certificateLanguage,
      })
      .from(calibrationJob)
      .where(
        and(
          eq(calibrationJob.supersedesId, originalId),
          eq(calibrationJob.organizationId, ORG),
        ),
      );
    if (!amended) throw new Error("no amendment created");
    return amended;
  }

  async function requestAmendment(originalId: number, body: object) {
    loginPerRequestHeader(ORG);
    return jobsRouter.request(`/${originalId}/amend`, {
      method: "POST",
      headers: { ...JSON_HEADERS, "x-test-user-id": MAKER },
      body: JSON.stringify(body),
    });
  }

  it("a laboratory that never chose issues in pt-BR, and says so in the input", async () => {
    const fixture = await seedFixture();
    const jobId = await seedReviewJob(fixture);
    expect((await approve(jobId)).status).toBe(200);
    const [row] = await frozenRows(jobId);
    expect(row?.language).toBe("pt-BR");
    expect(field(row?.input, "language")).toBe("pt-BR");
  });

  it("[HIGH RISK] approved under an English default, it stays English after the lab and the customer change their preference", async () => {
    const fixture = await seedFixture();
    await setLabLanguage("en");
    const jobId = await seedReviewJob(fixture);
    expect((await approve(jobId)).status).toBe(200);

    const [frozen] = await frozenRows(jobId);
    expect(frozen?.language).toBe("en");
    expect(field(frozen?.input, "language")).toBe("en");
    expect(frozen?.sha256).toBe(sha256Of(frozen?.input));

    await setLabLanguage("pt-BR");
    await db
      .update(customer)
      .set({ certificateLanguage: "es" })
      .where(eq(customer.id, fixture.customerId));

    const [after] = await frozenRows(jobId);
    expect(after?.language).toBe("en");
    expect(after?.input).toEqual(frozen?.input);
  });

  it("the customer's preference wins over the laboratory's default", async () => {
    const fixture = await seedFixture();
    await setLabLanguage("en");
    await db
      .update(customer)
      .set({ certificateLanguage: "fr-CA" })
      .where(eq(customer.id, fixture.customerId));
    const jobId = await seedReviewJob(fixture);
    expect((await approve(jobId)).status).toBe(200);
    const [frozen] = await frozenRows(jobId);
    expect(frozen?.language).toBe("fr-CA");
  });

  it("the job's own language wins over the customer's and the lab's", async () => {
    const fixture = await seedFixture();
    await setLabLanguage("en");
    await db
      .update(customer)
      .set({ certificateLanguage: "fr-CA" })
      .where(eq(customer.id, fixture.customerId));
    const jobId = await seedReviewJob(fixture, { certificateLanguage: "es" });
    expect((await approve(jobId)).status).toBe(200);
    const [frozen] = await frozenRows(jobId);
    expect(frozen?.language).toBe("es");
  });

  it("[HIGH RISK] an amendment keeps the language the original was ISSUED in, whatever the preferences say now", async () => {
    const fixture = await seedFixture();
    await setLabLanguage("en");
    const originalId = await seedReviewJob(fixture);
    expect((await approve(originalId)).status).toBe(200);
    await setJobStatus(originalId, "APPROVED");

    await setLabLanguage("pt-BR");
    await db
      .update(customer)
      .set({ certificateLanguage: "es" })
      .where(eq(customer.id, fixture.customerId));

    const amend = await requestAmendment(originalId, {
      reason: "Erro de digitação no número de série",
    });
    expect(amend.status).toBe(201);
    const amended = await amendmentOf(originalId);
    expect(amended.certificateLanguage).toBe("en");

    await setJobStatus(amended.id, "REVIEW");
    expect((await approve(amended.id)).status).toBe(200);
    const [amendedFrozen] = await frozenRows(amended.id);
    expect(amendedFrozen?.language).toBe("en");
  });

  it("an amendment that names another language is issued in it, and the event records the change", async () => {
    const fixture = await seedFixture();
    const originalId = await seedReviewJob(fixture);
    expect((await approve(originalId)).status).toBe(200);
    await setJobStatus(originalId, "APPROVED");

    const amend = await requestAmendment(originalId, {
      reason: "Cliente pediu o certificado em inglês",
      certificateLanguage: "en",
    });
    expect(amend.status).toBe(201);
    const amended = await amendmentOf(originalId);
    expect(amended.certificateLanguage).toBe("en");

    const [event] = await db
      .select({ changes: jobAuditLog.changes })
      .from(jobAuditLog)
      .where(
        and(
          eq(jobAuditLog.jobId, amended.id),
          eq(jobAuditLog.organizationId, ORG),
          eq(jobAuditLog.action, "create_amendment"),
        ),
      );
    expect(field(event?.changes, "certificateLanguage")).toBe("en");
    expect(field(event?.changes, "originalCertificateLanguage")).toBe("pt-BR");
  });

  it("an amendment refuses a language the platform does not issue in", async () => {
    const fixture = await seedFixture();
    const originalId = await seedReviewJob(fixture);
    expect((await approve(originalId)).status).toBe(200);
    await setJobStatus(originalId, "APPROVED");
    const amend = await requestAmendment(originalId, {
      reason: "Cliente pediu o certificado em italiano",
      certificateLanguage: "ja",
    });
    expect(amend.status).toBe(400);
  });

  it("the database refuses a language the platform does not issue in", async () => {
    await seedFixture();
    await expect(
      db.execute(
        sql`update "organization" set "certificate_language" = 'ja' where "id" = ${ORG}`,
      ),
    ).rejects.toThrow();
    await expect(
      db.execute(
        sql`update "customer" set "certificate_language" = 'fr' where "lab_organization_id" = ${ORG}`,
      ),
    ).rejects.toThrow();
  });
});

describe("the laboratory's default certificate language (settings)", () => {
  async function put(body: unknown, userId = MAKER) {
    loginPerRequestHeader(ORG);
    return certificateLanguageRouter.request("/", {
      method: "PUT",
      headers: { ...JSON_HEADERS, "x-test-user-id": userId },
      body: JSON.stringify(body),
    });
  }

  it("reads pt-BR until chosen, saves the choice and audits who changed it", async () => {
    await seedFixture();
    loginPerRequestHeader(ORG);
    const before = await certificateLanguageRouter.request("/", {
      headers: { "x-test-user-id": MAKER },
    });
    expect(before.status).toBe(200);
    expect(await before.json()).toEqual({ language: "pt-BR" });

    const saved = await put({ language: "fr-CA" });
    expect(saved.status).toBe(200);
    expect(await saved.json()).toEqual({ language: "fr-CA" });

    const [org] = await db
      .select({ language: organization.certificateLanguage })
      .from(organization)
      .where(eq(organization.id, ORG));
    expect(org?.language).toBe("fr-CA");

    const events = await db
      .select({
        action: organizationEventLog.action,
        details: organizationEventLog.details,
      })
      .from(organizationEventLog)
      .where(eq(organizationEventLog.organizationId, ORG));
    const event = events.find(
      (row) => row.action === "organization.certificate_language.updated",
    );
    expect(field(event?.details, "from")).toBe("pt-BR");
    expect(field(event?.details, "to")).toBe("fr-CA");
  });

  it("refuses a language the platform does not issue in", async () => {
    await seedFixture();
    expect((await put({ language: "ja" })).status).toBe(400);
  });
});
