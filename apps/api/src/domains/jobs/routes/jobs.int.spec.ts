import { insertJobs } from "../../../../test/integration/job-fixtures";
import { changeJobBeforeNextTransaction } from "../../../../test/integration/job-cas";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { jobsRouter } from "./jobs";
import {
  compileMethodDraft,
  fingerprintJson,
  createMethodExecutionEngine,
} from "@calibra-facil/method-definition";
import {
  METHOD_ENGINE_OPTIONS,
  normalizeEngineOptions,
} from "@calibra-facil/math-engine";
import { db } from "@calibra-facil/db";
import {
  accreditedScopeLine,
  authorizedSignatory,
  calibrationJob,
  certificateInput,
  jobAuditLog,
  organization,
  assetType,
  asset,
  customer,
  service,
  member,
  referenceStandard,
  user,
} from "@calibra-facil/db/schema";
import {
  addCalendarDays,
  calendarDateKey,
  labToday,
} from "@calibra-facil/shared";
import { eq, sql } from "drizzle-orm";
import { loginAs, logout } from "../../../../test/integration/setup";
import { truncateAll } from "../../../../test/integration/db";
import { seedOrg } from "../../../../test/integration/seed";
import { seedExtraMember } from "../../../../test/integration/tenant-refs";
import { withStatusRepair } from "../../../../test/integration/state-fixtures";

vi.mock("../../../lib/background-jobs", () => ({
  enqueueBackgroundJob: vi.fn().mockResolvedValue({ messageId: "test-noop" }),
}));

vi.mock("@calibra-facil/notifications", () => ({
  notify: vi.fn().mockResolvedValue(undefined),
}));

const JSON_HEADERS = { "content-type": "application/json" };

async function seedClientOrg(clientOrgId: string): Promise<void> {
  await withStatusRepair((tx) =>
    tx.insert(organization).values({
      id: clientOrgId,
      name: `Client ${clientOrgId}`,
      slug: clientOrgId,
      createdAt: new Date("2026-01-01T00:00:00.000Z"),
      type: "CLIENT",
      status: "ACTIVE",
    }),
  );
}

async function seedCustomer(params: {
  labOrgId: string;
  clientOrgId: string;
}): Promise<number> {
  await seedClientOrg(params.clientOrgId);
  const [row] = await db
    .insert(customer)
    .values({
      name: `Customer of ${params.labOrgId}`,
      labOrganizationId: params.labOrgId,
      authOrganizationId: params.clientOrgId,
    })
    .returning({ id: customer.id });
  if (!row) throw new Error("seedCustomer: insert failed");
  return row.id;
}

async function seedAssetType(slug: string): Promise<number> {
  const [row] = await db
    .insert(assetType)
    .values({
      name: `Asset Type ${slug}`,
      slug,
      definition: [],
    })
    .returning({ id: assetType.id });
  if (!row) throw new Error("seedAssetType: insert failed");
  return row.id;
}

async function seedAsset(params: {
  unitId: number;
  customerId: number;
  assetTypeId: number;
  tag: string;
}): Promise<number> {
  const [row] = await withStatusRepair((tx) =>
    tx
      .insert(asset)
      .values({
        unitId: params.unitId,
        customerId: params.customerId,
        labOrganizationId: sql`(select "lab_organization_id" from "customer" where "id" = ${params.customerId})`,
        assetTypeId: params.assetTypeId,
        name: "Test Instrument",
        serialNumber: `SN-${params.tag}`,
        tag: params.tag,
      })
      .returning({ id: asset.id }),
  );
  if (!row) throw new Error("seedAsset: insert failed");
  return row.id;
}

async function seedService(params: {
  organizationId: string;
  unitId: number;
}): Promise<number> {
  const [row] = await db
    .insert(service)
    .values({
      organizationId: params.organizationId,
      unitId: params.unitId,
      name: `Service ${params.organizationId}-${params.unitId}`,
      isActive: true,
    })
    .returning({ id: service.id });
  if (!row) throw new Error("seedService: insert failed");
  return row.id;
}

function minimalMethodSnapshot() {
  return {
    methodId: 1,
    methodName: "Test Method",
    methodVersion: 1,
    dataFields: [],
    variableBindings: [],
    formulas: [],
    measurementModels: [],
    validations: [],
    uncertaintyParams: [],
  } satisfies Record<string, unknown>;
}

type JobStatus =
  | "DRAFT"
  | "IN_PROGRESS"
  | "REVIEW"
  | "APPROVED"
  | "REJECTED"
  | "GENERATING_PDF"
  | "CANCELED"
  | "SUPERSEDED";

async function seedJob(params: {
  jobId: string;
  organizationId: string;
  unitId: number;
  customerId: number;
  assetId: number;
  serviceId: number;
  createdBy: string;
  technicianId?: string | null;
  status?: JobStatus;
  results?: Record<string, unknown>;
  performedAt?: Date;
  methodSnapshot?: typeof calibrationJob.$inferInsert.methodSnapshot;
}): Promise<number> {
  const status: JobStatus = params.status ?? "DRAFT";
  const [row] = await insertJobs({
    jobId: params.jobId,
    organizationId: params.organizationId,
    unitId: params.unitId,
    customerId: params.customerId,
    assetId: params.assetId,
    serviceId: params.serviceId,
    createdBy: params.createdBy,
    technicianId: params.technicianId ?? null,
    status,
    methodSnapshot: params.methodSnapshot ?? minimalMethodSnapshot(),
    certificateName: params.jobId,
    results: params.results,
    performedAt: params.performedAt,
  });
  if (!row) throw new Error("seedJob: insert failed");
  return row.id;
}

async function seedJobFixture(params: {
  orgId: string;
  userId: string;
  role?: "owner" | "admin" | "technician" | "operator" | "member";
  tagSuffix?: string;
}) {
  const org = await seedOrg({
    orgId: params.orgId,
    userId: params.userId,
    role: params.role ?? "admin",
  });

  const customerId = await seedCustomer({
    labOrgId: params.orgId,
    clientOrgId: `client-${params.orgId}`,
  });

  const tagSuffix = params.tagSuffix ?? params.orgId;
  const assetTypeId = await seedAssetType(`at-${tagSuffix}`);

  const assetId = await seedAsset({
    unitId: org.unitId,
    customerId,
    assetTypeId,
    tag: `TAG-${tagSuffix}`,
  });

  const serviceId = await seedService({
    organizationId: params.orgId,
    unitId: org.unitId,
  });

  return { ...org, customerId, assetTypeId, assetId, serviceId };
}

describe("jobsRouter — calibration approval workflow (ISO/IEC 17025)", () => {
  beforeEach(async () => {
    await truncateAll();
  });

  it("REQ-JOB-001: approve org B's REVIEW job as org A admin → not actionable; DB job stays REVIEW", async () => {
    const orgA = await seedJobFixture({
      orgId: "org-a",
      userId: "user-a",
      tagSuffix: "a",
    });
    const orgB = await seedJobFixture({
      orgId: "org-b",
      userId: "user-b",
      tagSuffix: "b",
    });

    const jobBId = await seedJob({
      jobId: "JOB-B-001",
      organizationId: "org-b",
      unitId: orgB.unitId,
      customerId: orgB.customerId,
      assetId: orgB.assetId,
      serviceId: orgB.serviceId,
      createdBy: orgB.userId,
      status: "REVIEW",
    });

    loginAs({ userId: orgA.userId, organizationId: orgA.orgId });
    const res = await jobsRouter.request(`/${jobBId}/approve`, {
      method: "POST",
      headers: JSON_HEADERS,
      body: JSON.stringify({ reason: "Cross-tenant approve attempt" }),
    });

    expect(res.status).toBe(404);

    const [row] = await db
      .select({ status: calibrationJob.status })
      .from(calibrationJob)
      .where(eq(calibrationJob.id, jobBId));
    expect(row?.status).toBe("REVIEW");
  });

  it("REQ-JOB-002: distinct admin approves REVIEW job → 2xx + status GENERATING_PDF + approvedBy set; DRAFT → 400; APPROVED → 400", async () => {
    const fixture = await seedJobFixture({
      orgId: "org-a",
      userId: "user-a",
      tagSuffix: "a",
    });

    const approverUserId = "user-a-approver";
    await db.insert(user).values({
      id: approverUserId,
      name: "Second Admin",
      email: `${approverUserId}@lab.test`,
    });
    await db.insert(member).values({
      id: `member-${approverUserId}`,
      organizationId: "org-a",
      userId: approverUserId,
      role: "admin",
      createdAt: new Date("2026-01-01T00:00:00.000Z"),
    });

    const reviewJobId = await seedJob({
      jobId: "JOB-REVIEW-001",
      organizationId: "org-a",
      unitId: fixture.unitId,
      customerId: fixture.customerId,
      assetId: fixture.assetId,
      serviceId: fixture.serviceId,
      createdBy: fixture.userId,
      technicianId: fixture.userId,
      status: "REVIEW",
    });

    loginAs({ userId: approverUserId, organizationId: "org-a" });
    const approveRes = await jobsRouter.request(`/${reviewJobId}/approve`, {
      method: "POST",
      headers: JSON_HEADERS,
      body: JSON.stringify({ reason: "Looks good" }),
    });

    expect(approveRes.status).toBe(200);
    const approveBody = await approveRes.json();
    expect(approveBody.data.status).toBe("GENERATING_PDF");
    expect(approveBody.data.approvedBy).toBe(approverUserId);

    const [approvedRow] = await db
      .select({
        status: calibrationJob.status,
        approvedBy: calibrationJob.approvedBy,
      })
      .from(calibrationJob)
      .where(eq(calibrationJob.id, reviewJobId));
    expect(approvedRow?.status).toBe("GENERATING_PDF");
    expect(approvedRow?.approvedBy).toBe(approverUserId);

    const draftJobId = await seedJob({
      jobId: "JOB-DRAFT-002",
      organizationId: "org-a",
      unitId: fixture.unitId,
      customerId: fixture.customerId,
      assetId: fixture.assetId,
      serviceId: fixture.serviceId,
      createdBy: fixture.userId,
      status: "DRAFT",
    });

    const draftApproveRes = await jobsRouter.request(`/${draftJobId}/approve`, {
      method: "POST",
      headers: JSON_HEADERS,
      body: JSON.stringify({}),
    });
    expect(draftApproveRes.status).toBe(400);

    const [draftRow] = await db
      .select({ status: calibrationJob.status })
      .from(calibrationJob)
      .where(eq(calibrationJob.id, draftJobId));
    expect(draftRow?.status).toBe("DRAFT");

    const approvedJobId = await seedJob({
      jobId: "JOB-APPROVED-003",
      organizationId: "org-a",
      unitId: fixture.unitId,
      customerId: fixture.customerId,
      assetId: fixture.assetId,
      serviceId: fixture.serviceId,
      createdBy: fixture.userId,
      status: "APPROVED",
    });

    const alreadyApprovedRes = await jobsRouter.request(
      `/${approvedJobId}/approve`,
      {
        method: "POST",
        headers: JSON_HEADERS,
        body: JSON.stringify({}),
      },
    );
    expect(alreadyApprovedRes.status).toBe(400);

    const [approvedJobRow] = await db
      .select({ status: calibrationJob.status })
      .from(calibrationJob)
      .where(eq(calibrationJob.id, approvedJobId));
    expect(approvedJobRow?.status).toBe("APPROVED");
  });

  it("approval advances asset last_calibration_date + derives next from the customer interval", async () => {
    const fixture = await seedJobFixture({
      orgId: "org-a",
      userId: "user-a",
      tagSuffix: "a",
    });

    await db
      .update(asset)
      .set({
        calibrationIntervalMonths: 12,
        lastCalibrationDate: new Date("2025-06-10T00:00:00.000Z"),
        nextCalibrationDate: new Date("2026-06-10T00:00:00.000Z"),
      })
      .where(eq(asset.id, fixture.assetId));

    const approverUserId = "user-a-approver";
    await db.insert(user).values({
      id: approverUserId,
      name: "Second Admin",
      email: `${approverUserId}@lab.test`,
    });
    await db.insert(member).values({
      id: `member-${approverUserId}`,
      organizationId: "org-a",
      userId: approverUserId,
      role: "admin",
      createdAt: new Date("2026-01-01T00:00:00.000Z"),
    });

    const reviewJobId = await seedJob({
      jobId: "JOB-ADVANCE-001",
      organizationId: "org-a",
      unitId: fixture.unitId,
      customerId: fixture.customerId,
      assetId: fixture.assetId,
      serviceId: fixture.serviceId,
      createdBy: fixture.userId,
      technicianId: fixture.userId,
      status: "REVIEW",
      performedAt: new Date("2026-06-10T00:00:00.000Z"),
    });

    loginAs({ userId: approverUserId, organizationId: "org-a" });
    const approveRes = await jobsRouter.request(`/${reviewJobId}/approve`, {
      method: "POST",
      headers: JSON_HEADERS,
      body: JSON.stringify({ reason: "Looks good" }),
    });
    expect(approveRes.status).toBe(200);

    const [assetRow] = await db
      .select({
        lastCalibrationDate: asset.lastCalibrationDate,
        nextCalibrationDate: asset.nextCalibrationDate,
      })
      .from(asset)
      .where(eq(asset.id, fixture.assetId));
    expect(assetRow?.lastCalibrationDate?.toISOString()).toBe(
      "2026-06-10T00:00:00.000Z",
    );
    expect(assetRow?.nextCalibrationDate?.toISOString()).toBe(
      "2027-06-10T00:00:00.000Z",
    );
  });

  it("REQ-RELIA-011: approval persists as_found_conformity + as_found_margins from results", async () => {
    const fixture = await seedJobFixture({
      orgId: "org-a",
      userId: "user-a",
      tagSuffix: "a",
    });

    const approverUserId = "user-a-approver";
    await db.insert(user).values({
      id: approverUserId,
      name: "Second Admin",
      email: `${approverUserId}@lab.test`,
    });
    await db.insert(member).values({
      id: `member-${approverUserId}`,
      organizationId: "org-a",
      userId: approverUserId,
      role: "admin",
      createdAt: new Date("2026-01-01T00:00:00.000Z"),
    });

    const reviewJobId = await seedJob({
      jobId: "JOB-RELIA-001",
      organizationId: "org-a",
      unitId: fixture.unitId,
      customerId: fixture.customerId,
      assetId: fixture.assetId,
      serviceId: fixture.serviceId,
      createdBy: fixture.userId,
      technicianId: fixture.userId,
      status: "REVIEW",
      results: { margem_conformidade_antes: [0.5, -0.1, 0.3] },
    });

    loginAs({ userId: approverUserId, organizationId: "org-a" });
    const res = await jobsRouter.request(`/${reviewJobId}/approve`, {
      method: "POST",
      headers: JSON_HEADERS,
      body: JSON.stringify({ reason: "ok" }),
    });
    expect(res.status).toBe(200);

    const [row] = await db
      .select({
        asFoundConformity: calibrationJob.asFoundConformity,
        asFoundMargins: calibrationJob.asFoundMargins,
      })
      .from(calibrationJob)
      .where(eq(calibrationJob.id, reviewJobId));
    expect(row?.asFoundConformity).toBe("NON_CONFORMING");
    expect(row?.asFoundMargins).toEqual([0.5, -0.1, 0.3]);
  });

  it("REQ-JOB-003: reject REVIEW job → 200 + REJECTED; reject DRAFT job → 400", async () => {
    const fixture = await seedJobFixture({
      orgId: "org-a",
      userId: "user-a",
      tagSuffix: "a",
    });

    loginAs({ userId: fixture.userId, organizationId: "org-a" });

    const reviewJobId = await seedJob({
      jobId: "JOB-REJ-REVIEW-001",
      organizationId: "org-a",
      unitId: fixture.unitId,
      customerId: fixture.customerId,
      assetId: fixture.assetId,
      serviceId: fixture.serviceId,
      createdBy: fixture.userId,
      status: "REVIEW",
    });

    const rejectRes = await jobsRouter.request(`/${reviewJobId}/reject`, {
      method: "POST",
      headers: JSON_HEADERS,
      body: JSON.stringify({ reason: "Erros no procedimento" }),
    });

    expect(rejectRes.status).toBe(200);
    const rejectBody = await rejectRes.json();
    expect(rejectBody.data.status).toBe("REJECTED");

    const [rejectedRow] = await db
      .select({ status: calibrationJob.status })
      .from(calibrationJob)
      .where(eq(calibrationJob.id, reviewJobId));
    expect(rejectedRow?.status).toBe("REJECTED");

    const draftJobId = await seedJob({
      jobId: "JOB-REJ-DRAFT-002",
      organizationId: "org-a",
      unitId: fixture.unitId,
      customerId: fixture.customerId,
      assetId: fixture.assetId,
      serviceId: fixture.serviceId,
      createdBy: fixture.userId,
      status: "DRAFT",
    });

    const draftRejectRes = await jobsRouter.request(`/${draftJobId}/reject`, {
      method: "POST",
      headers: JSON_HEADERS,
      body: JSON.stringify({ reason: "Should be blocked" }),
    });
    expect(draftRejectRes.status).toBe(400);

    const [draftRow] = await db
      .select({ status: calibrationJob.status })
      .from(calibrationJob)
      .where(eq(calibrationJob.id, draftJobId));
    expect(draftRow?.status).toBe("DRAFT");
  });

  it("REQ-JOB-004: technician → 403 on approve; operator → 403; member → 403; DB job stays REVIEW", async () => {
    const admin = await seedJobFixture({
      orgId: "org-a",
      userId: "user-admin",
      tagSuffix: "a",
    });

    const reviewJobId = await seedJob({
      jobId: "JOB-RBAC-001",
      organizationId: "org-a",
      unitId: admin.unitId,
      customerId: admin.customerId,
      assetId: admin.assetId,
      serviceId: admin.serviceId,
      createdBy: admin.userId,
      status: "REVIEW",
    });

    const restrictedRoles = [
      { userId: "user-tech", role: "technician" },
      { userId: "user-op", role: "operator" },
      { userId: "user-mem", role: "member" },
    ] as const;

    for (const { userId, role } of restrictedRoles) {
      await db.insert(user).values({
        id: userId,
        name: `User ${userId}`,
        email: `${userId}@lab.test`,
      });
      await db.insert(member).values({
        id: `member-${userId}`,
        organizationId: "org-a",
        userId,
        role,
        createdAt: new Date("2026-01-01T00:00:00.000Z"),
      });
    }

    for (const { userId } of restrictedRoles) {
      loginAs({ userId, organizationId: "org-a" });
      const res = await jobsRouter.request(`/${reviewJobId}/approve`, {
        method: "POST",
        headers: JSON_HEADERS,
        body: JSON.stringify({}),
      });
      expect(res.status, `Expected 403 for ${userId}`).toBe(403);
    }

    const [row] = await db
      .select({ status: calibrationJob.status })
      .from(calibrationJob)
      .where(eq(calibrationJob.id, reviewJobId));
    expect(row?.status).toBe("REVIEW");
  });

  it("REQ-JOB-005: four-eyes — self-approve blocked when alternate admin exists; approved by distinct admin; solo-lab exempt", async () => {
    const userA = "user-a-four";
    const userB = "user-b-four";

    const orgA = await seedJobFixture({
      orgId: "org-four",
      userId: userA,
      tagSuffix: "four",
    });

    await db.insert(user).values({
      id: userB,
      name: "Second Admin",
      email: `${userB}@lab.test`,
    });
    await db.insert(member).values({
      id: `member-${userB}`,
      organizationId: "org-four",
      userId: userB,
      role: "admin",
      createdAt: new Date("2026-01-01T00:00:00.000Z"),
    });

    const fourEyesJobId = await seedJob({
      jobId: "JOB-FOUR-001",
      organizationId: "org-four",
      unitId: orgA.unitId,
      customerId: orgA.customerId,
      assetId: orgA.assetId,
      serviceId: orgA.serviceId,
      createdBy: userA,
      technicianId: userA,
      status: "REVIEW",
    });

    loginAs({ userId: userA, organizationId: "org-four" });
    const selfApproveRes = await jobsRouter.request(
      `/${fourEyesJobId}/approve`,
      {
        method: "POST",
        headers: JSON_HEADERS,
        body: JSON.stringify({}),
      },
    );
    expect(selfApproveRes.status).toBe(403);
    const selfApproveBody = await selfApproveRes.json();
    expect(selfApproveBody.code).toBe("self_approval_blocked");

    const [blockedRow] = await db
      .select({ status: calibrationJob.status })
      .from(calibrationJob)
      .where(eq(calibrationJob.id, fourEyesJobId));
    expect(blockedRow?.status).toBe("REVIEW");

    loginAs({ userId: userB, organizationId: "org-four" });
    const distinctApproveRes = await jobsRouter.request(
      `/${fourEyesJobId}/approve`,
      {
        method: "POST",
        headers: JSON_HEADERS,
        body: JSON.stringify({ reason: "Reviewed by alternate admin" }),
      },
    );
    expect(distinctApproveRes.status).toBe(200);
    const distinctApproveBody = await distinctApproveRes.json();
    expect(distinctApproveBody.data.status).toBe("GENERATING_PDF");
    expect(distinctApproveBody.data.approvedBy).toBe(userB);

    const soloUserId = "user-solo";
    const orgSolo = await seedJobFixture({
      orgId: "org-solo",
      userId: soloUserId,
      tagSuffix: "solo",
    });

    const soloJobId = await seedJob({
      jobId: "JOB-SOLO-001",
      organizationId: "org-solo",
      unitId: orgSolo.unitId,
      customerId: orgSolo.customerId,
      assetId: orgSolo.assetId,
      serviceId: orgSolo.serviceId,
      createdBy: soloUserId,
      technicianId: soloUserId,
      status: "REVIEW",
    });

    loginAs({ userId: soloUserId, organizationId: "org-solo" });
    const soloApproveRes = await jobsRouter.request(`/${soloJobId}/approve`, {
      method: "POST",
      headers: JSON_HEADERS,
      body: JSON.stringify({}),
    });
    expect(soloApproveRes.status).toBe(200);
    const soloBody = await soloApproveRes.json();
    expect(soloBody.data.status).toBe("GENERATING_PDF");
    expect(soloBody.data.approvedBy).toBe(soloUserId);
  });

  it("REQ-JOB-006: DELETE an APPROVED job → 400 + DB row still present+APPROVED", async () => {
    const fixture = await seedJobFixture({
      orgId: "org-a",
      userId: "user-a",
      tagSuffix: "a",
    });

    loginAs({ userId: fixture.userId, organizationId: "org-a" });

    const approvedJobId = await seedJob({
      jobId: "JOB-IMMUTABLE-001",
      organizationId: "org-a",
      unitId: fixture.unitId,
      customerId: fixture.customerId,
      assetId: fixture.assetId,
      serviceId: fixture.serviceId,
      createdBy: fixture.userId,
      status: "APPROVED",
    });

    const deleteRes = await jobsRouter.request(`/${approvedJobId}`, {
      method: "DELETE",
      headers: JSON_HEADERS,
      body: JSON.stringify({ reason: "Attempting to delete approved job" }),
    });
    expect(deleteRes.status).toBe(400);

    const [rowAfterDelete] = await db
      .select({ status: calibrationJob.status })
      .from(calibrationJob)
      .where(eq(calibrationJob.id, approvedJobId));
    expect(rowAfterDelete).toBeDefined();
    expect(rowAfterDelete?.status).toBe("APPROVED");
  });

  it("REQ-JOB-007: GET / returns only org A's jobs — exact count; cross-tenant GET /:id → not found", async () => {
    const orgA = await seedJobFixture({
      orgId: "org-a",
      userId: "user-a",
      tagSuffix: "a",
    });
    const orgB = await seedJobFixture({
      orgId: "org-b",
      userId: "user-b",
      tagSuffix: "b",
    });

    await seedJob({
      jobId: "JOB-A-001",
      organizationId: "org-a",
      unitId: orgA.unitId,
      customerId: orgA.customerId,
      assetId: orgA.assetId,
      serviceId: orgA.serviceId,
      createdBy: orgA.userId,
      status: "DRAFT",
    });
    await seedJob({
      jobId: "JOB-A-002",
      organizationId: "org-a",
      unitId: orgA.unitId,
      customerId: orgA.customerId,
      assetId: orgA.assetId,
      serviceId: orgA.serviceId,
      createdBy: orgA.userId,
      status: "REVIEW",
    });
    const jobBDbId = await seedJob({
      jobId: "JOB-B-001",
      organizationId: "org-b",
      unitId: orgB.unitId,
      customerId: orgB.customerId,
      assetId: orgB.assetId,
      serviceId: orgB.serviceId,
      createdBy: orgB.userId,
      status: "DRAFT",
    });

    loginAs({ userId: orgA.userId, organizationId: "org-a" });

    const listRes = await jobsRouter.request("/", { headers: JSON_HEADERS });
    expect(listRes.status).toBe(200);
    const listBody = await listRes.json();
    expect(listBody.pagination.total).toBe(2);
    const jobIds = listBody.data.map((j: { jobId: string }) => j.jobId);
    expect(jobIds).toContain("JOB-A-001");
    expect(jobIds).toContain("JOB-A-002");
    expect(jobIds).not.toContain("JOB-B-001");

    const getRes = await jobsRouter.request(`/${jobBDbId}`, {
      headers: JSON_HEADERS,
    });
    expect(getRes.status).toBe(404);
  });

  it("REQ-JOB-008: unauthenticated approve request → 401", async () => {
    logout();
    const res = await jobsRouter.request("/some-job-id/approve", {
      method: "POST",
      headers: JSON_HEADERS,
      body: JSON.stringify({}),
    });
    expect(res.status).toBe(401);
  });
});

function scopeGuardMethodSnapshot(
  options: {
    unresolvableSecondTable?: boolean;
  } = {},
) {
  const secondTable = options.unresolvableSecondTable === true;
  return {
    methodId: 1,
    methodName: "Massa - Balanças",
    methodVersion: 1,
    dataFields: [
      {
        key: "pontos_indicacao",
        label: "Pontos de indicação",
        type: "table",
        columns: [
          { key: "carga_nominal", label: "Carga", type: "number", unit: "g" },
        ],
      },
      ...(secondTable
        ? [
            {
              key: "pontos_extra",
              label: "Pontos extra",
              type: "table",
              columns: [
                {
                  key: "carga_nominal",
                  label: "Carga",
                  type: "number",
                  unit: "g",
                },
              ],
            },
          ]
        : []),
    ],
    variableBindings: [],
    formulas: [
      {
        outputKey: "incerteza_expandida_apos",
        expression: "1",
        unit: "g",
        scope: { kind: "table_row", tableKey: "pontos_indicacao" },
        reporting: {
          role: "expanded_uncertainty",
          group: "calibration_result",
        },
      },
      {
        outputKey: "fator_k_apos",
        expression: "1",
        scope: { kind: "table_row", tableKey: "pontos_indicacao" },
        reporting: { role: "coverage_factor", group: "uncertainty_budget" },
      },
      ...(secondTable
        ? [
            {
              outputKey: "incerteza_expandida_extra_apos",
              expression: "1",
              unit: "m",
              scope: { kind: "table_row", tableKey: "pontos_extra" },
              reporting: {
                role: "expanded_uncertainty",
                group: "calibration_result",
              },
            },
            {
              outputKey: "fator_k_extra_apos",
              expression: "1",
              scope: { kind: "table_row", tableKey: "pontos_extra" },
              reporting: {
                role: "coverage_factor",
                group: "uncertainty_budget",
              },
            },
          ]
        : []),
    ],
    measurementModels: [],
    validations: [],
    uncertaintyParams: [],
    accreditedScope: true,
  } satisfies Record<string, unknown>;
}

async function seedScopeGuardWorld(params: {
  orgId: string;
  userId: string;
  tagSuffix: string;
  enforcementMode: "warn" | "enforce" | null;
  reportedU: number;
  point?: number;
  withScopeLines?: boolean;
  rowWithoutUncertainty?: boolean;
  unresolvableSecondTable?: boolean;
  accreditationActive?: boolean;
}) {
  const fixture = await seedJobFixture({
    orgId: params.orgId,
    userId: params.userId,
    tagSuffix: params.tagSuffix,
  });

  await db
    .update(organization)
    .set({
      accreditationActive: params.accreditationActive ?? true,
      accreditationNumber: "1234",
      accreditationBodyCode: "cgcre",
      scopeEnforcementMode: params.enforcementMode,
    })
    .where(eq(organization.id, params.orgId));
  const maker = `${params.userId}-maker`;
  await seedExtraMember({
    orgId: params.orgId,
    userId: maker,
    role: "technician",
    unitId: fixture.unitId,
    unitRole: "technician",
  });
  if (params.accreditationActive !== false) {
    await withStatusRepair((tx) =>
      tx.insert(authorizedSignatory).values({
        organizationId: params.orgId,
        userId: params.userId,
        assetTypeId: null,
        status: "ACTIVE",
        authorizedBy: params.userId,
      }),
    );
  }
  if (params.withScopeLines !== false) {
    await db.insert(accreditedScopeLine).values({
      organizationId: params.orgId,
      unitId: fixture.unitId,
      quantityKind: "mass",
      rangeMin: 0,
      rangeMax: 500,
      rangeUnit: "g",
      cmcType: "fixed",
      cmcA: 0.01,
      cmcUnit: "g",
      updatedBy: params.userId,
    });
  }

  const [job] = await insertJobs({
    jobId: `JOB-${params.tagSuffix}`,
    organizationId: params.orgId,
    unitId: fixture.unitId,
    customerId: fixture.customerId,
    assetId: fixture.assetId,
    serviceId: fixture.serviceId,
    createdBy: maker,
    technicianId: maker,
    submittedBy: maker,
    status: "REVIEW",
    methodSnapshot: scopeGuardMethodSnapshot({
      unresolvableSecondTable: params.unresolvableSecondTable === true,
    }),
    certificateName: `JOB-${params.tagSuffix}`,
    data: {
      pontos_indicacao: [
        { carga_nominal: params.point ?? 100 },
        ...(params.rowWithoutUncertainty ? [{ carga_nominal: 200 }] : []),
      ],
      ...(params.unresolvableSecondTable
        ? { pontos_extra: [{ carga_nominal: 200 }] }
        : {}),
    },
    results: {
      incerteza_expandida_apos: [params.reportedU],
      fator_k_apos: [2],
      ...(params.unresolvableSecondTable
        ? { incerteza_expandida_extra_apos: [0.02], fator_k_extra_apos: [2] }
        : {}),
    },
    performedAt: new Date("2026-07-01T12:00:00.000Z"),
  });
  if (!job) throw new Error("seedScopeGuardWorld: job insert failed");

  return { ...fixture, jobId: job.id };
}

describe("jobsRouter — accredited-scope (CMC) guard at approval (#427 Phase 1)", () => {
  beforeEach(async () => {
    await truncateAll();
  });

  it("REQ-CMC-010: enforce mode blocks U-below-CMC approval with 422 scope_violation", async () => {
    const world = await seedScopeGuardWorld({
      orgId: "org-cmc-block",
      userId: "user-cmc-block",
      tagSuffix: "cmc-block",
      enforcementMode: "enforce",
      reportedU: 0.002,
    });

    loginAs({ userId: "user-cmc-block", organizationId: "org-cmc-block" });
    const res = await jobsRouter.request(`/${world.jobId}/approve`, {
      method: "POST",
      headers: JSON_HEADERS,
      body: JSON.stringify({}),
    });

    expect(res.status).toBe(422);
    const body = await res.json();
    expect(body.code).toBe("scope_violation");
    expect(body.scopeCompliance.status).toBe("U_BELOW_CMC");

    const [row] = await db
      .select({ status: calibrationJob.status })
      .from(calibrationJob)
      .where(eq(calibrationJob.id, world.jobId));
    expect(row?.status).toBe("REVIEW");
  });

  it("REQ-CMC-011: documented override approves WITHOUT the seal and freezes the justification", async () => {
    const world = await seedScopeGuardWorld({
      orgId: "org-cmc-override",
      userId: "user-cmc-override",
      tagSuffix: "cmc-override",
      enforcementMode: "enforce",
      reportedU: 0.002,
    });

    loginAs({
      userId: "user-cmc-override",
      organizationId: "org-cmc-override",
    });
    const res = await jobsRouter.request(`/${world.jobId}/approve`, {
      method: "POST",
      headers: JSON_HEADERS,
      body: JSON.stringify({
        scopeOverrideJustification:
          "Cliente aceitou emissão sem selo; ponto fora da capacidade declarada.",
      }),
    });

    expect(res.status).toBe(200);
    const [row] = await db
      .select({
        status: calibrationJob.status,
        scopeComplianceStatus: calibrationJob.scopeComplianceStatus,
        scopeOverrideJustification: calibrationJob.scopeOverrideJustification,
      })
      .from(calibrationJob)
      .where(eq(calibrationJob.id, world.jobId));
    expect(row?.status).toBe("GENERATING_PDF");
    expect(row?.scopeComplianceStatus).toBe("U_BELOW_CMC");
    expect(row?.scopeOverrideJustification).toContain("sem selo");
  });

  it("REQ-CMC-012: warn mode approves the violation and stamps the classification without an override", async () => {
    const world = await seedScopeGuardWorld({
      orgId: "org-cmc-warn",
      userId: "user-cmc-warn",
      tagSuffix: "cmc-warn",
      enforcementMode: "warn",
      reportedU: 0.002,
    });

    loginAs({ userId: "user-cmc-warn", organizationId: "org-cmc-warn" });
    const res = await jobsRouter.request(`/${world.jobId}/approve`, {
      method: "POST",
      headers: JSON_HEADERS,
      body: JSON.stringify({ scopeOverrideJustification: "não se aplica" }),
    });

    expect(res.status).toBe(200);
    const [row] = await db
      .select({
        status: calibrationJob.status,
        scopeComplianceStatus: calibrationJob.scopeComplianceStatus,
        scopeOverrideJustification: calibrationJob.scopeOverrideJustification,
      })
      .from(calibrationJob)
      .where(eq(calibrationJob.id, world.jobId));
    expect(row?.status).toBe("GENERATING_PDF");
    expect(row?.scopeComplianceStatus).toBe("U_BELOW_CMC");
    expect(row?.scopeOverrideJustification).toBeNull();
  });

  it("REQ-CMC-013: enforce mode approves a passing U and stamps PASS", async () => {
    const world = await seedScopeGuardWorld({
      orgId: "org-cmc-pass",
      userId: "user-cmc-pass",
      tagSuffix: "cmc-pass",
      enforcementMode: "enforce",
      reportedU: 0.02,
    });

    loginAs({ userId: "user-cmc-pass", organizationId: "org-cmc-pass" });
    const res = await jobsRouter.request(`/${world.jobId}/approve`, {
      method: "POST",
      headers: JSON_HEADERS,
      body: JSON.stringify({}),
    });

    expect(res.status).toBe(200);
    const [row] = await db
      .select({
        scopeComplianceStatus: calibrationJob.scopeComplianceStatus,
        scopeOverrideJustification: calibrationJob.scopeOverrideJustification,
      })
      .from(calibrationJob)
      .where(eq(calibrationJob.id, world.jobId));
    expect(row?.scopeComplianceStatus).toBe("PASS");
    expect(row?.scopeOverrideJustification).toBeNull();
  });
});

async function frozenSealOf(jobId: number) {
  const [row] = await db
    .select({ input: certificateInput.input })
    .from(certificateInput)
    .where(eq(certificateInput.jobId, jobId));
  const seal: unknown = row?.input?.seal;
  return seal;
}

async function approveAs(userId: string, orgId: string, jobId: number) {
  loginAs({ userId, organizationId: orgId });
  return jobsRouter.request(`/${jobId}/approve`, {
    method: "POST",
    headers: JSON_HEADERS,
    body: JSON.stringify({}),
  });
}

describe("jobsRouter — accreditation seal from the scope verdict (Q42)", () => {
  beforeEach(async () => {
    await truncateAll();
  });

  it("REQ-SEAL-001 [HIGH RISK]: a PASS freezes the certificate WITH the seal and the evaluation it rests on", async () => {
    const world = await seedScopeGuardWorld({
      orgId: "org-seal-pass",
      userId: "user-seal-pass",
      tagSuffix: "seal-pass",
      enforcementMode: "warn",
      reportedU: 0.02,
    });

    const res = await approveAs("user-seal-pass", "org-seal-pass", world.jobId);

    expect(res.status).toBe(200);
    expect(await frozenSealOf(world.jobId)).toMatchObject({
      accredited: true,
      withheldReason: null,
      scopeEvaluation: { status: "PASS", findings: [] },
    });
  });

  it("REQ-SEAL-002 [HIGH RISK]: U below CMC approved in warn mode is frozen WITHOUT the seal", async () => {
    const world = await seedScopeGuardWorld({
      orgId: "org-seal-cmc",
      userId: "user-seal-cmc",
      tagSuffix: "seal-cmc",
      enforcementMode: "warn",
      reportedU: 0.002,
    });

    const res = await approveAs("user-seal-cmc", "org-seal-cmc", world.jobId);

    expect(res.status).toBe(200);
    expect(await frozenSealOf(world.jobId)).toMatchObject({
      accredited: false,
      withheldReason: "scope_u_below_cmc",
      scopeEvaluation: { status: "U_BELOW_CMC" },
    });
  });

  it("REQ-SEAL-003 [HIGH RISK]: a point outside the scope approved in warn mode is frozen WITHOUT the seal", async () => {
    const world = await seedScopeGuardWorld({
      orgId: "org-seal-oos",
      userId: "user-seal-oos",
      tagSuffix: "seal-oos",
      enforcementMode: "warn",
      reportedU: 0.02,
      point: 600,
    });

    const res = await approveAs("user-seal-oos", "org-seal-oos", world.jobId);

    expect(res.status).toBe(200);
    expect(await frozenSealOf(world.jobId)).toMatchObject({
      accredited: false,
      withheldReason: "scope_out_of_scope",
      scopeEvaluation: { status: "OUT_OF_SCOPE" },
    });
  });

  it("REQ-SEAL-004 [HIGH RISK]: a partially evaluated job is NOT a PASS and is frozen WITHOUT the seal", async () => {
    const world = await seedScopeGuardWorld({
      orgId: "org-seal-partial",
      userId: "user-seal-partial",
      tagSuffix: "seal-partial",
      enforcementMode: "warn",
      reportedU: 0.02,
      unresolvableSecondTable: true,
    });

    const res = await approveAs(
      "user-seal-partial",
      "org-seal-partial",
      world.jobId,
    );

    expect(res.status).toBe(200);
    const [job] = await db
      .select({
        status: calibrationJob.scopeComplianceStatus,
        findings: calibrationJob.scopeComplianceFindings,
      })
      .from(calibrationJob)
      .where(eq(calibrationJob.id, world.jobId));
    expect(job?.status).toBe("PARTIALLY_EVALUATED");
    expect(job?.findings?.map((finding) => finding.kind)).toEqual([
      "not_evaluated",
    ]);
    expect(await frozenSealOf(world.jobId)).toMatchObject({
      accredited: false,
      withheldReason: "scope_partially_evaluated",
      scopeEvaluation: { status: "PARTIALLY_EVALUATED" },
    });
  });

  it("REQ-SEAL-008 [HIGH RISK] (Q52): a row with a measurement point but no uncertainty is 'sem incerteza', not a silent PASS: partially evaluated, no seal", async () => {
    const world = await seedScopeGuardWorld({
      orgId: "org-seal-nou",
      userId: "user-seal-nou",
      tagSuffix: "seal-nou",
      enforcementMode: "warn",
      reportedU: 0.02,
      rowWithoutUncertainty: true,
    });

    const res = await approveAs("user-seal-nou", "org-seal-nou", world.jobId);

    expect(res.status).toBe(200);
    const [job] = await db
      .select({
        status: calibrationJob.scopeComplianceStatus,
        findings: calibrationJob.scopeComplianceFindings,
      })
      .from(calibrationJob)
      .where(eq(calibrationJob.id, world.jobId));
    expect(job?.status).toBe("PARTIALLY_EVALUATED");
    expect(job?.findings?.[0]?.message).toContain("sem incerteza");
    expect(await frozenSealOf(world.jobId)).toMatchObject({
      accredited: false,
      withheldReason: "scope_partially_evaluated",
    });
  });

  it("REQ-SEAL-005 [HIGH RISK]: a unit with no scope lines gets NO_SCOPE_LINES, never a PASS, and no seal", async () => {
    const world = await seedScopeGuardWorld({
      orgId: "org-seal-nolines",
      userId: "user-seal-nolines",
      tagSuffix: "seal-nolines",
      enforcementMode: "warn",
      reportedU: 0.02,
      withScopeLines: false,
    });

    const res = await approveAs(
      "user-seal-nolines",
      "org-seal-nolines",
      world.jobId,
    );

    expect(res.status).toBe(200);
    const [job] = await db
      .select({ status: calibrationJob.scopeComplianceStatus })
      .from(calibrationJob)
      .where(eq(calibrationJob.id, world.jobId));
    expect(job?.status).toBe("NO_SCOPE_LINES");
    expect(await frozenSealOf(world.jobId)).toMatchObject({
      accredited: false,
      withheldReason: "scope_no_scope_lines",
    });
  });

  it("REQ-SEAL-005: no scope lines does not block an enforce-mode approval (only an adverse verdict does); it just issues unsealed", async () => {
    const world = await seedScopeGuardWorld({
      orgId: "org-seal-nolines-enf",
      userId: "user-seal-nolines-enf",
      tagSuffix: "seal-nolines-enf",
      enforcementMode: "enforce",
      reportedU: 0.02,
      withScopeLines: false,
    });

    const res = await approveAs(
      "user-seal-nolines-enf",
      "org-seal-nolines-enf",
      world.jobId,
    );

    expect(res.status).toBe(200);
    expect(await frozenSealOf(world.jobId)).toMatchObject({
      accredited: false,
      withheldReason: "scope_no_scope_lines",
    });
  });

  it("REQ-SEAL-006: enforce mode blocks an out-of-scope approval with 422 scope_violation and freezes nothing", async () => {
    const world = await seedScopeGuardWorld({
      orgId: "org-seal-block",
      userId: "user-seal-block",
      tagSuffix: "seal-block",
      enforcementMode: "enforce",
      reportedU: 0.02,
      point: 600,
    });

    const res = await approveAs(
      "user-seal-block",
      "org-seal-block",
      world.jobId,
    );

    expect(res.status).toBe(422);
    expect((await res.json()).scopeCompliance.status).toBe("OUT_OF_SCOPE");
    expect(await frozenSealOf(world.jobId)).toBeUndefined();
  });

  it("REQ-ENF-001 [HIGH RISK]: a lab that never chose a mode is ENFORCED while accredited: an adverse result is blocked", async () => {
    const world = await seedScopeGuardWorld({
      orgId: "org-enf-default",
      userId: "user-enf-default",
      tagSuffix: "enf-default",
      enforcementMode: null,
      reportedU: 0.002,
    });

    const res = await approveAs(
      "user-enf-default",
      "org-enf-default",
      world.jobId,
    );

    expect(res.status).toBe(422);
    expect((await res.json()).code).toBe("scope_violation");
    expect(await frozenSealOf(world.jobId)).toBeUndefined();
  });

  it("REQ-ENF-002 [HIGH RISK]: an EXPLICIT 'warn' is never overridden by the default: the adverse result is approved, unsealed", async () => {
    const world = await seedScopeGuardWorld({
      orgId: "org-enf-warn",
      userId: "user-enf-warn",
      tagSuffix: "enf-warn",
      enforcementMode: "warn",
      reportedU: 0.002,
    });

    const res = await approveAs("user-enf-warn", "org-enf-warn", world.jobId);

    expect(res.status).toBe(200);
    expect(await frozenSealOf(world.jobId)).toMatchObject({
      accredited: false,
      withheldReason: "scope_u_below_cmc",
    });
  });

  it("REQ-ENF-003: a lab that never chose and is NOT accredited keeps the warn default (nothing to guard)", async () => {
    const world = await seedScopeGuardWorld({
      orgId: "org-enf-plain",
      userId: "user-enf-plain",
      tagSuffix: "enf-plain",
      enforcementMode: null,
      reportedU: 0.002,
      accreditationActive: false,
    });

    const res = await approveAs("user-enf-plain", "org-enf-plain", world.jobId);

    expect(res.status).toBe(200);
    expect(await frozenSealOf(world.jobId)).toMatchObject({
      accredited: false,
      withheldReason: "lab_accreditation_inactive",
    });
  });

  it("REQ-SEAL-007: the job detail carries the frozen decision and the reason the seal was withheld", async () => {
    const world = await seedScopeGuardWorld({
      orgId: "org-seal-detail",
      userId: "user-seal-detail",
      tagSuffix: "seal-detail",
      enforcementMode: "warn",
      reportedU: 0.002,
    });
    expect(
      (await approveAs("user-seal-detail", "org-seal-detail", world.jobId))
        .status,
    ).toBe(200);

    loginAs({ userId: "user-seal-detail", organizationId: "org-seal-detail" });
    const res = await jobsRouter.request(`/${world.jobId}`, {
      headers: JSON_HEADERS,
    });

    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.accreditationSeal).toMatchObject({
      accredited: false,
      withheldReason: "scope_u_below_cmc",
    });
    expect(body).not.toHaveProperty("frozenSeal");
  });

  it("REQ-SEAL-007: a job that is not approved yet has no frozen decision", async () => {
    const world = await seedScopeGuardWorld({
      orgId: "org-seal-open",
      userId: "user-seal-open",
      tagSuffix: "seal-open",
      enforcementMode: "warn",
      reportedU: 0.02,
    });

    loginAs({ userId: "user-seal-open", organizationId: "org-seal-open" });
    const res = await jobsRouter.request(`/${world.jobId}`, {
      headers: JSON_HEADERS,
    });

    expect(res.status).toBe(200);
    expect((await res.json()).accreditationSeal).toBeNull();
  });
});

function executableMethodSnapshot() {
  const normalizedOptions = normalizeEngineOptions(METHOD_ENGINE_OPTIONS);
  const engine = createMethodExecutionEngine();
  const engineVersion = normalizedOptions.engineVersion;
  const optionsFingerprint = fingerprintJson(
    normalizedOptions,
    "engine-options",
  );
  const compiled = compileMethodDraft(
    {
      id: "erro_indicacao",
      version: 1,
      status: "draft",
      name: "Erro de indicação",
      inputs: [
        {
          kind: "scalar",
          key: "indication",
          label: "Indicação",
          unit: "g",
          required: true,
        },
        {
          kind: "scalar",
          key: "reference",
          label: "Referência",
          unit: "g",
          required: true,
        },
      ],
      formulas: [
        {
          key: "error",
          label: "Erro",
          expression: "indication - reference",
          outputUnit: "g",
          outputKind: "error",
          required: true,
        },
      ],
    },
    {
      engine,
      engineMetadata: {
        packageName: "@calibra-facil/math-engine",
        version: engineVersion,
        optionsFingerprint,
      },
    },
  );
  if (!compiled.ok) {
    throw new Error(
      `executableMethodSnapshot: ${JSON.stringify(compiled.diagnostics)}`,
    );
  }
  return {
    ...minimalMethodSnapshot(),
    compiledMethod: compiled.method,
    methodFingerprint: compiled.method.methodFingerprint,
    engineVersion,
    engineOptionsFingerprint: optionsFingerprint,
    normalizedMethodJson: compiled.method.normalizedMethodJson,
  };
}

async function statusOf(id: number) {
  const [row] = await db
    .select({ status: calibrationJob.status })
    .from(calibrationJob)
    .where(eq(calibrationJob.id, id));
  return row?.status;
}

async function auditActions(id: number) {
  const rows = await db
    .select({ action: jobAuditLog.action })
    .from(jobAuditLog)
    .where(eq(jobAuditLog.jobId, id));
  return rows.map((row) => row.action);
}

function changeStatusBeforeNextTransaction(id: number, status: JobStatus) {
  changeJobBeforeNextTransaction(id, { status });
}

describe("jobsRouter — status guards (cancel allow-list, compare-and-set)", () => {
  beforeEach(async () => {
    await truncateAll();
  });

  async function seedFixtureJob(
    status: JobStatus,
    jobId: string,
    methodSnapshot?: Parameters<typeof seedJob>[0]["methodSnapshot"],
  ) {
    const fixture = await seedJobFixture({
      orgId: "org-g",
      userId: "user-g",
      tagSuffix: "g",
    });
    loginAs({ userId: fixture.userId, organizationId: "org-g" });
    const id = await seedJob({
      jobId,
      organizationId: "org-g",
      unitId: fixture.unitId,
      customerId: fixture.customerId,
      assetId: fixture.assetId,
      serviceId: fixture.serviceId,
      createdBy: fixture.userId,
      status,
      methodSnapshot,
    });
    return { fixture, id };
  }

  function cancel(id: number) {
    return jobsRouter.request(`/${id}`, {
      method: "DELETE",
      headers: JSON_HEADERS,
      body: JSON.stringify({ reason: "Cancelamento de teste" }),
    });
  }

  it("REQ-JOBST-001 [HIGH RISK]: cancel a GENERATING_PDF job (approval in progress) → 400; DB stays GENERATING_PDF; no cancel audit", async () => {
    const { id } = await seedFixtureJob("GENERATING_PDF", "JOB-GEN-001");

    const res = await cancel(id);

    expect(res.status).toBe(400);
    expect(await statusOf(id)).toBe("GENERATING_PDF");
    expect(await auditActions(id)).not.toContain("cancel");
  });

  it("REQ-JOBST-002: cancel a SUPERSEDED job → 400; DB stays SUPERSEDED", async () => {
    const { id } = await seedFixtureJob("SUPERSEDED", "JOB-SUP-001");

    const res = await cancel(id);

    expect(res.status).toBe(400);
    expect(await statusOf(id)).toBe("SUPERSEDED");
  });

  it("REQ-JOBST-003: cancel an already CANCELED job → 400", async () => {
    const { id } = await seedFixtureJob("CANCELED", "JOB-CAN-001");

    expect((await cancel(id)).status).toBe(400);
    expect(await auditActions(id)).not.toContain("cancel");
  });

  it.each(["DRAFT", "IN_PROGRESS", "REVIEW", "REJECTED"] as const)(
    "REQ-JOBST-004: cancel a %s job is still allowed → 200 + CANCELED + cancel audit",
    async (status) => {
      const { id } = await seedFixtureJob(status, `JOB-OK-${status}`);

      const res = await cancel(id);

      expect(res.status).toBe(200);
      expect(await statusOf(id)).toBe("CANCELED");
      expect(await auditActions(id)).toContain("cancel");
    },
  );

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("REQ-JOBST-005 [HIGH RISK]: cancel loses to a transition that lands between its read and its write → 409; the other actor's status stands; no cancel audit row", async () => {
    const { id } = await seedFixtureJob("REVIEW", "JOB-CAS-CANCEL-001");
    changeStatusBeforeNextTransaction(id, "REJECTED");

    const res = await cancel(id);

    expect(res.status).toBe(409);
    const body = await res.json();
    expect(body.code).toBe("job_status_conflict");
    expect(body.currentStatus).toBe("REJECTED");
    expect(await statusOf(id)).toBe("REJECTED");
    expect(await auditActions(id)).not.toContain("cancel");
  });

  it("REQ-DE-3: a lost status compare-and-set keeps its 409 + pt-BR error text and gains details alongside the legacy code/currentStatus", async () => {
    const { id } = await seedFixtureJob("REVIEW", "JOB-DE3-CAS-001");
    changeStatusBeforeNextTransaction(id, "REJECTED");

    const res = await cancel(id);

    expect(res.status).toBe(409);
    expect(await res.json()).toEqual({
      error:
        "O status do job mudou durante a operacao. Recarregue e tente novamente.",
      code: "job_status_conflict",
      currentStatus: "REJECTED",
      details: { currentStatus: "REJECTED" },
    });
  });

  it.each([
    [
      "GENERATING_PDF",
      "Nao e possivel cancelar um job com status GENERATING_PDF.",
    ],
    ["CANCELED", "Job ja foi cancelado"],
    [
      "APPROVED",
      "Nao e possivel cancelar um job aprovado. Jobs aprovados sao imutaveis para conformidade ISO 17025.",
    ],
  ] as const)(
    "REQ-DE-3: cancel a %s job keeps its 400 + error text and gains code job_not_cancelable",
    async (status, expectedError) => {
      const { id } = await seedFixtureJob(status, `JOB-DE3-${status}`);

      const res = await cancel(id);

      expect(res.status).toBe(400);
      expect(await res.json()).toEqual({
        error: expectedError,
        code: "job_not_cancelable",
      });
    },
  );

  it("REQ-JOBST-005b [HIGH RISK]: reject loses to a cancel that lands between its read and its write → 409; job stays CANCELED; no reject audit row", async () => {
    const { id } = await seedFixtureJob("REVIEW", "JOB-CAS-REJECT-001");
    changeStatusBeforeNextTransaction(id, "CANCELED");

    const res = await jobsRouter.request(`/${id}/reject`, {
      method: "POST",
      headers: JSON_HEADERS,
      body: JSON.stringify({ reason: "Erros no procedimento" }),
    });

    expect(res.status).toBe(409);
    expect(await statusOf(id)).toBe("CANCELED");
    expect(await auditActions(id)).not.toContain("reject");
    const [row] = await db
      .select({ rejectedBy: calibrationJob.rejectedBy })
      .from(calibrationJob)
      .where(eq(calibrationJob.id, id));
    expect(row?.rejectedBy).toBeNull();
  });

  it("REQ-JOBST-008 [HIGH RISK]: submit loses to an approval that lands between its read and its write → 409; job stays GENERATING_PDF; submitted data not written; no submit audit row", async () => {
    const { id } = await seedFixtureJob(
      "IN_PROGRESS",
      "JOB-CAS-SUBMIT-001",
      executableMethodSnapshot(),
    );
    changeStatusBeforeNextTransaction(id, "GENERATING_PDF");

    const res = await jobsRouter.request(`/${id}/submit`, {
      method: "POST",
      headers: JSON_HEADERS,
      body: JSON.stringify({
        calibrationLocation: { type: "lab", addressText: "Laboratório" },
        data: { indication: "10", reference: "9", marcador: "submit-perdido" },
      }),
    });

    expect(res.status).toBe(409);
    expect(await statusOf(id)).toBe("GENERATING_PDF");
    expect(await auditActions(id)).not.toContain("submit");
    const [row] = await db
      .select({ data: calibrationJob.data })
      .from(calibrationJob)
      .where(eq(calibrationJob.id, id));
    expect(JSON.stringify(row?.data ?? null)).not.toContain("submit-perdido");
  });

  it("REQ-JOBST-009 [HIGH RISK]: execute (worksheet save) loses to a cancel that lands between its read and its write → 409; job stays CANCELED; data not written; no execute audit row", async () => {
    const { id } = await seedFixtureJob(
      "DRAFT",
      "JOB-CAS-EXEC-001",
      executableMethodSnapshot(),
    );
    changeStatusBeforeNextTransaction(id, "CANCELED");

    const res = await jobsRouter.request(`/${id}/execute`, {
      method: "POST",
      headers: JSON_HEADERS,
      body: JSON.stringify({
        data: { indication: "10", reference: "9", marcador: "execute-perdido" },
      }),
    });

    expect(res.status).toBe(409);
    expect(await statusOf(id)).toBe("CANCELED");
    expect(await auditActions(id)).not.toContain("execute");
    const [row] = await db
      .select({ data: calibrationJob.data })
      .from(calibrationJob)
      .where(eq(calibrationJob.id, id));
    expect(JSON.stringify(row?.data ?? null)).not.toContain("execute-perdido");
  });

  it("REQ-JOBST-010: control — with no interleaved change, execute saves (200 + IN_PROGRESS + execute audit row), so the 409s above come from the guard and not the payload", async () => {
    const { id } = await seedFixtureJob(
      "DRAFT",
      "JOB-CAS-CTRL-001",
      executableMethodSnapshot(),
    );

    const res = await jobsRouter.request(`/${id}/execute`, {
      method: "POST",
      headers: JSON_HEADERS,
      body: JSON.stringify({
        data: { indication: "10", reference: "9", marcador: "execute-ok" },
      }),
    });

    expect(res.status).toBe(200);
    expect(await statusOf(id)).toBe("IN_PROGRESS");
    expect(await auditActions(id)).toContain("execute");
  });

  it("REQ-JOBST-011: control — with no interleaved change, submit moves an IN_PROGRESS job to REVIEW with its submit audit row", async () => {
    const { id } = await seedFixtureJob(
      "IN_PROGRESS",
      "JOB-CAS-CTRL-002",
      executableMethodSnapshot(),
    );

    const res = await jobsRouter.request(`/${id}/submit`, {
      method: "POST",
      headers: JSON_HEADERS,
      body: JSON.stringify({
        calibrationLocation: { type: "lab", addressText: "Laboratório" },
        data: { indication: "10", reference: "9", marcador: "submit-ok" },
      }),
    });

    expect(res.status).toBe(200);
    expect(await statusOf(id)).toBe("REVIEW");
    expect(await auditActions(id)).toContain("submit");
  });

  it("REQ-JOBST-006 [HIGH RISK]: concurrent amend of one APPROVED job → exactly one amendment is created", async () => {
    const { id, fixture } = await seedFixtureJob("APPROVED", "JOB-AMEND-001");

    const amend = () =>
      jobsRouter.request(`/${id}/amend`, {
        method: "POST",
        headers: JSON_HEADERS,
        body: JSON.stringify({ reason: "Correcao do valor de referencia" }),
      });
    const [first, second] = await Promise.all([amend(), amend()]);

    expect([first.status, second.status].toSorted()).toEqual([201, 409]);

    const amendments = await db
      .select({ id: calibrationJob.id, status: calibrationJob.status })
      .from(calibrationJob)
      .where(eq(calibrationJob.supersedesId, id));
    expect(amendments).toHaveLength(1);
    expect(amendments[0]?.status).toBe("DRAFT");
    expect(await statusOf(id)).toBe("APPROVED");
    const startedAudits = (await auditActions(id)).filter(
      (action) => action === "amendment_started",
    );
    expect(startedAudits).toHaveLength(1);
    expect(fixture.unitId).toBeGreaterThan(0);
  });

  it("REQ-JOBST-007: the database refuses a second job superseding the same original (partial unique index)", async () => {
    const { id, fixture } = await seedFixtureJob("APPROVED", "JOB-UNIQ-001");

    const insertAmendment = (jobId: string) =>
      db.insert(calibrationJob).values({
        jobId,
        organizationId: "org-g",
        unitId: fixture.unitId,
        customerId: fixture.customerId,
        assetId: fixture.assetId,
        serviceId: fixture.serviceId,
        createdBy: fixture.userId,
        status: "DRAFT",
        methodSnapshot: minimalMethodSnapshot(),
        supersedesId: id,
      });

    await insertAmendment("JOB-UNIQ-002");
    await expect(insertAmendment("JOB-UNIQ-003")).rejects.toThrow();
  });
});

describe("jobsRouter — reference standard validity at the performed date (REQ-CAL-004, Q12)", () => {
  beforeEach(async () => {
    await truncateAll();
  });

  const validThrough = addCalendarDays(labToday(), -3);
  const validThroughKey = calendarDateKey(validThrough);
  const lastEvening = new Date(`${validThroughKey}T23:30:00-03:00`);
  const nextMorning = new Date(
    `${calendarDateKey(addCalendarDays(validThrough, 1))}T00:10:00-03:00`,
  );

  async function seedJobWithStandard(status: "DRAFT" | "IN_PROGRESS") {
    const fixture = await seedJobFixture({
      orgId: "org-q12",
      userId: "user-q12",
      tagSuffix: "q12",
    });
    loginAs({ userId: fixture.userId, organizationId: "org-q12" });
    const id = await seedJob({
      jobId: `JOB-Q12-${status}`,
      organizationId: "org-q12",
      unitId: fixture.unitId,
      customerId: fixture.customerId,
      assetId: fixture.assetId,
      serviceId: fixture.serviceId,
      createdBy: fixture.userId,
      status,
      methodSnapshot: executableMethodSnapshot(),
    });
    const [standard] = await withStatusRepair((tx) =>
      tx
        .insert(referenceStandard)
        .values({
          organizationId: "org-q12",
          unitId: fixture.unitId,
          createdBy: fixture.userId,
          name: "Massa Padrao",
          kind: "generic_scalar",
          serialNumber: "SN-Q12",
          certificateNumber: "CERT-Q12",
          calibrationDate: new Date("2025-01-10T15:00:00.000Z"),
          nextCalibrationDate: validThrough,
          coverageFactor: 2,
          distribution: "normal",
          status: "ACTIVE",
          referenceValue: 1,
          uncertainty: 0.01,
        })
        .returning({ id: referenceStandard.id }),
    );
    return { id, standardId: standard?.id ?? 0 };
  }

  function submit(
    id: number,
    standardId: number,
    performedAt: Date,
    backdateReason?: string,
  ) {
    return jobsRouter.request(`/${id}/submit`, {
      method: "POST",
      headers: JSON_HEADERS,
      body: JSON.stringify({
        calibrationLocation: { type: "lab", addressText: "Laboratório" },
        data: { indication: "10", reference: "9" },
        selectedStandardIds: [standardId],
        performedAt: performedAt.toISOString(),
        ...(backdateReason ? { backdateReason } : {}),
      }),
    });
  }

  function submitWithoutStandardsOrDate(id: number, backdateReason?: string) {
    return jobsRouter.request(`/${id}/submit`, {
      method: "POST",
      headers: JSON_HEADERS,
      body: JSON.stringify({
        calibrationLocation: { type: "lab", addressText: "Laboratório" },
        data: { indication: "10", reference: "9" },
        ...(backdateReason ? { backdateReason } : {}),
      }),
    });
  }

  function execute(id: number, standardId: number, performedAt: Date) {
    return jobsRouter.request(`/${id}/execute`, {
      method: "POST",
      headers: JSON_HEADERS,
      body: JSON.stringify({
        data: { indication: "10", reference: "9" },
        selectedStandardIds: [standardId],
        performedAt: performedAt.toISOString(),
      }),
    });
  }

  it("REQ-CAL-004 [HIGH RISK]: submit accepts the standard for work performed on its last valid day at 23:30 in Sao Paulo", async () => {
    const { id, standardId } = await seedJobWithStandard("IN_PROGRESS");

    const res = await submit(
      id,
      standardId,
      lastEvening,
      "Lancamento tardio do dia da execucao",
    );

    expect(res.status).toBe(200);
    expect(await statusOf(id)).toBe("REVIEW");
    const [row] = await db
      .select({ standardsSnapshot: calibrationJob.standardsSnapshot })
      .from(calibrationJob)
      .where(eq(calibrationJob.id, id));
    expect(row?.standardsSnapshot?.map((standard) => standard.id)).toEqual([
      standardId,
    ]);
  });

  it("REQ-CAL-004 [HIGH RISK] A1: the verifier's bypass is refused at submit (execute back-dated, then submit with no standards and no date)", async () => {
    const { id, standardId } = await seedJobWithStandard("DRAFT");

    const thirtyDaysBack = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);
    expect((await execute(id, standardId, thirtyDaysBack)).status).toBe(200);

    const res = await submitWithoutStandardsOrDate(id);

    expect(res.status).toBe(400);
    expect((await res.json()).error).toContain("certificado vencido");
    expect(await statusOf(id)).toBe("IN_PROGRESS");
    expect(await auditActions(id)).not.toContain("submit");
  });

  it("REQ-CAL-004 A1: a standard of the saved snapshot is re-judged at submit even when it is valid on the day it was saved", async () => {
    const { id, standardId } = await seedJobWithStandard("DRAFT");
    expect((await execute(id, standardId, lastEvening)).status).toBe(200);

    const without = await jobsRouter.request(`/${id}/submit`, {
      method: "POST",
      headers: JSON_HEADERS,
      body: JSON.stringify({
        calibrationLocation: { type: "lab", addressText: "Laboratório" },
        data: { indication: "10", reference: "9" },
        performedAt: lastEvening.toISOString(),
      }),
    });
    expect(without.status).toBe(400);
    expect((await without.json()).error).toContain("justific");
    expect(await statusOf(id)).toBe("IN_PROGRESS");
  });

  it("REQ-CAL-004 A2: a standard that expired after the performed date needs a written reason even within 7 days, and the audit row records the judgement", async () => {
    const { id, standardId } = await seedJobWithStandard("IN_PROGRESS");

    const refused = await submit(id, standardId, lastEvening);
    expect(refused.status).toBe(400);
    const message: string = (await refused.json()).error;
    expect(message).toContain("Massa Padrao");
    expect(message).toContain("venceu apos a data de execucao");
    expect(message).toContain("justific");
    expect(await statusOf(id)).toBe("IN_PROGRESS");

    const accepted = await submit(
      id,
      standardId,
      lastEvening,
      "Registro do dia da calibracao",
    );
    expect(accepted.status).toBe(200);

    const auditRows = await db
      .select({
        action: jobAuditLog.action,
        reason: jobAuditLog.reason,
        changes: jobAuditLog.changes,
      })
      .from(jobAuditLog)
      .where(eq(jobAuditLog.jobId, id));
    const row = auditRows.find((entry) => entry.action === "submit");
    expect(row?.reason).toContain("Registro do dia da calibracao");
    expect(row?.reason).toContain("Massa Padrao");
    expect(row?.reason).toContain("julgados na data de execucao");
    expect(JSON.stringify(row?.changes)).toContain("standardsJudgedAt");
  });

  it("REQ-CAL-004 A2: a standard still valid today needs no reason within 7 days", async () => {
    const { id, standardId } = await seedJobWithStandard("IN_PROGRESS");
    await db
      .update(referenceStandard)
      .set({ nextCalibrationDate: addCalendarDays(labToday(), 90) })
      .where(eq(referenceStandard.id, standardId));

    const res = await submit(
      id,
      standardId,
      new Date(Date.now() - 24 * 60 * 60 * 1000),
    );

    expect(res.status).toBe(200);
  });

  it("REQ-CAL-004 [HIGH RISK]: submit refuses the standard for work performed at 00:10 the day after, and the job stays IN_PROGRESS", async () => {
    const { id, standardId } = await seedJobWithStandard("IN_PROGRESS");

    const res = await submit(id, standardId, nextMorning);

    expect(res.status).toBe(400);
    expect((await res.json()).error).toContain("certificado vencido");
    expect(await statusOf(id)).toBe("IN_PROGRESS");
    expect(await auditActions(id)).not.toContain("submit");
  });

  it("REQ-CAL-004: a worksheet save (execute) judges the standard by the same performed day", async () => {
    const { id, standardId } = await seedJobWithStandard("DRAFT");

    const refused = await execute(id, standardId, nextMorning);
    expect(refused.status).toBe(400);
    expect(await statusOf(id)).toBe("DRAFT");

    const accepted = await execute(id, standardId, lastEvening);
    expect(accepted.status).toBe(200);
    expect(await statusOf(id)).toBe("IN_PROGRESS");
  });

  it("REQ-SJ-1: a standard named twice in selectedStandardIds is snapshotted once", async () => {
    const { id, standardId } = await seedJobWithStandard("DRAFT");

    const res = await jobsRouter.request(`/${id}/execute`, {
      method: "POST",
      headers: JSON_HEADERS,
      body: JSON.stringify({
        data: { indication: "10", reference: "9" },
        selectedStandardIds: [standardId, standardId],
        performedAt: lastEvening.toISOString(),
      }),
    });

    expect(res.status).toBe(200);
    const [row] = await db
      .select({ standardsSnapshot: calibrationJob.standardsSnapshot })
      .from(calibrationJob)
      .where(eq(calibrationJob.id, id));
    expect(row?.standardsSnapshot?.map((standard) => standard.id)).toEqual([
      standardId,
    ]);
  });

  it("REQ-CAL-004: a draft keeps judging the standard by the performed date it already saved, not by today", async () => {
    const { id, standardId } = await seedJobWithStandard("DRAFT");
    expect((await execute(id, standardId, lastEvening)).status).toBe(200);

    const res = await jobsRouter.request(`/${id}/execute`, {
      method: "POST",
      headers: JSON_HEADERS,
      body: JSON.stringify({
        data: { indication: "10", reference: "9" },
        selectedStandardIds: [standardId],
      }),
    });

    expect(res.status).toBe(200);
  });
});
