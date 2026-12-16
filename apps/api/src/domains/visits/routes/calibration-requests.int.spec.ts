import { beforeEach, describe, expect, it, vi } from "vitest";
import { organizationOf } from "../../../../test/integration/organization-of";
import { calibrationRequestsRouter } from "./calibration-requests";
import { db } from "@calibra-facil/db";
import {
  calibrationRequest,
  calibrationRequestAuditLog,
  calibrationRequestItem,
  calibrationJob,
  calibrationVisit,
  customer,
  assetType,
  asset,
  service,
  calibrationMethod,
  user,
  member,
} from "@calibra-facil/db/schema";
import { eq, sql } from "drizzle-orm";
import { loginAs, logout } from "../../../../test/integration/setup";
import { truncateAll } from "../../../../test/integration/db";
import { seedOrg } from "../../../../test/integration/seed";
import { seedExtraMember } from "../../../../test/integration/tenant-refs";
import { ENGINE_VERSION } from "@calibra-facil/math-engine";
import { withStatusRepair } from "../../../../test/integration/state-fixtures";

const notify = vi.hoisted(() => vi.fn().mockResolvedValue(undefined));
vi.mock("@calibra-facil/notifications", () => ({ notify }));
vi.mock("../../../lib/runtime-env", () => ({
  createWorkerRuntimeEnv: vi.fn(() => ({})),
}));

const JSON_HEADERS = { "content-type": "application/json" };

type CalibrationRequestStatus =
  | "PENDING"
  | "UNDER_REVIEW"
  | "APPROVED"
  | "REJECTED"
  | "CONVERTED";

async function seedCustomer(params: { labOrgId: string }): Promise<number> {
  const [row] = await db
    .insert(customer)
    .values({
      name: `Customer of ${params.labOrgId}`,
      labOrganizationId: params.labOrgId,
    })
    .returning({ id: customer.id });
  if (!row) throw new Error("seedCustomer: insert failed");
  return row.id;
}

async function seedAssetType(slug: string): Promise<number> {
  const [row] = await db
    .insert(assetType)
    .values({ name: `Asset Type ${slug}`, slug, definition: [] })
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

async function seedPublishedMethod(params: {
  organizationId: string;
  assetTypeId: number;
  createdBy: string;
}): Promise<number> {
  const fingerprint = "test-fp-0000000000000001";
  const engineVersion = ENGINE_VERSION;
  const optionsFingerprint = "test-opts-fp-00000001";

  const [row] = await withStatusRepair((tx) =>
    tx
      .insert(calibrationMethod)
      .values({
        organizationId: params.organizationId,
        assetTypeId: params.assetTypeId,
        name: `Test Method ${params.organizationId}`,
        version: 1,
        status: "PUBLISHED",
        dataFields: [],
        variableBindings: [],
        formulas: [],
        measurementModels: [],
        validations: [],
        uncertaintyParams: [],
        methodFingerprint: fingerprint,
        compiledMethod: {
          methodFingerprint: fingerprint,
          normalizedMethodJson: "{}",
          engine: {
            version: engineVersion,
            optionsFingerprint,
          },
        },
        methodEngine: {
          version: engineVersion,
          optionsFingerprint,
        },
        publicationEvidence: { publishedAt: "2026-01-01T00:00:00.000Z" },
        createdBy: params.createdBy,
      })
      .returning({ id: calibrationMethod.id }),
  );
  if (!row) throw new Error("seedPublishedMethod: insert failed");
  return row.id;
}

async function seedService(params: {
  organizationId: string;
  unitId: number;
  methodId: number;
}): Promise<number> {
  const [row] = await db
    .insert(service)
    .values({
      organizationId: params.organizationId,
      unitId: params.unitId,
      name: `Service ${params.organizationId}-${params.unitId}`,
      methodId: params.methodId,
      isActive: true,
    })
    .returning({ id: service.id });
  if (!row) throw new Error("seedService: insert failed");
  return row.id;
}

async function seedRequest(params: {
  organizationId: string;
  unitId: number;
  customerId: number;
  assetId: number;
  submittedBy: string;
  status?: CalibrationRequestStatus;
}): Promise<{ requestId: number; itemId: number }> {
  const status = params.status ?? "PENDING";

  const [reqRow] = await withStatusRepair((tx) =>
    tx
      .insert(calibrationRequest)
      .values({
        organizationId: params.organizationId,
        unitId: params.unitId,
        customerId: params.customerId,
        status,
        deliveryMethod: "dropoff",
        submittedBy: params.submittedBy,
        submittedAt: new Date("2026-01-15T10:00:00.000Z"),
      })
      .returning({ id: calibrationRequest.id }),
  );
  if (!reqRow) throw new Error("seedRequest: request insert failed");

  const [itemRow] = await db
    .insert(calibrationRequestItem)
    .values({
      organizationId: organizationOf("calibration_request", reqRow.id),
      requestId: reqRow.id,
      assetId: params.assetId,
      convertedJobId: null,
    })
    .returning({ id: calibrationRequestItem.id });
  if (!itemRow) throw new Error("seedRequest: item insert failed");

  return { requestId: reqRow.id, itemId: itemRow.id };
}

async function seedRequestFixture(params: {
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
  });

  const tagSuffix = params.tagSuffix ?? params.orgId;
  const assetTypeId = await seedAssetType(`at-${tagSuffix}`);
  const assetId = await seedAsset({
    unitId: org.unitId,
    customerId,
    assetTypeId,
    tag: `TAG-${tagSuffix}`,
  });

  const methodId = await seedPublishedMethod({
    organizationId: params.orgId,
    assetTypeId,
    createdBy: params.userId,
  });

  const serviceId = await seedService({
    organizationId: params.orgId,
    unitId: org.unitId,
    methodId,
  });

  return {
    ...org,
    customerId,
    assetTypeId,
    assetId,
    methodId,
    serviceId,
  };
}

describe("calibrationRequestsRouter — request → job workflow", () => {
  beforeEach(async () => {
    await truncateAll();
  });

  it("REQ-CREQ-001: org A cannot approve/convert/GET org B's request → 404; DB unchanged; GET / returns only org A's with exact count", async () => {
    const orgA = await seedRequestFixture({
      orgId: "org-a",
      userId: "user-a",
      tagSuffix: "a",
    });
    const orgB = await seedRequestFixture({
      orgId: "org-b",
      userId: "user-b",
      tagSuffix: "b",
    });

    const { requestId: reqAId } = await seedRequest({
      organizationId: "org-a",
      unitId: orgA.unitId,
      customerId: orgA.customerId,
      assetId: orgA.assetId,
      submittedBy: "user-a",
      status: "PENDING",
    });

    const { requestId: reqBId } = await seedRequest({
      organizationId: "org-b",
      unitId: orgB.unitId,
      customerId: orgB.customerId,
      assetId: orgB.assetId,
      submittedBy: "user-b",
      status: "PENDING",
    });

    loginAs({ userId: "user-a", organizationId: "org-a" });

    const getRes = await calibrationRequestsRouter.request(`/${reqBId}`, {
      headers: JSON_HEADERS,
    });
    expect(getRes.status).toBe(404);

    const approveRes = await calibrationRequestsRouter.request(
      `/${reqBId}/approve`,
      {
        method: "POST",
        headers: JSON_HEADERS,
        body: JSON.stringify({}),
      },
    );
    expect(approveRes.status).toBe(404);

    const [bRow] = await db
      .select({ status: calibrationRequest.status })
      .from(calibrationRequest)
      .where(eq(calibrationRequest.id, reqBId));
    expect(bRow?.status).toBe("PENDING");

    const listRes = await calibrationRequestsRouter.request("/", {
      headers: JSON_HEADERS,
    });
    expect(listRes.status).toBe(200);
    const listBody = await listRes.json();
    expect(listBody.pagination.total).toBe(1);
    expect(listBody.data[0].id).toBe(reqAId);

    const convertRes = await calibrationRequestsRouter.request(
      `/${reqBId}/convert`,
      {
        method: "POST",
        headers: JSON_HEADERS,
        body: JSON.stringify({
          items: [{ itemId: 9999, serviceId: orgA.serviceId }],
        }),
      },
    );
    expect(convertRes.status).toBe(404);

    const jobs = await db
      .select({ id: calibrationJob.id })
      .from(calibrationJob)
      .where(eq(calibrationJob.organizationId, "org-b"));
    expect(jobs).toHaveLength(0);
  });

  it("QA-002: approving answers once the row commits; the e-mail fan-out runs as a background job and never holds the response", async () => {
    const fixture = await seedRequestFixture({
      orgId: "org-a",
      userId: "user-a",
      tagSuffix: "a",
    });
    loginAs({ userId: "user-a", organizationId: "org-a" });
    const { requestId } = await seedRequest({
      organizationId: "org-a",
      unitId: fixture.unitId,
      customerId: fixture.customerId,
      assetId: fixture.assetId,
      submittedBy: "user-a",
      status: "PENDING",
    });
    notify.mockClear();
    notify.mockImplementation(() => new Promise<void>(() => {}));

    try {
      const response = await Promise.race([
        calibrationRequestsRouter.request(`/${requestId}/approve`, {
          method: "POST",
          headers: JSON_HEADERS,
          body: JSON.stringify({}),
        }),
        new Promise<"held">((resolve) =>
          setTimeout(() => resolve("held"), 5_000),
        ),
      ]);

      expect(response).not.toBe("held");
      if (response === "held") return;
      expect(response.status).toBe(200);
      const [row] = await db
        .select({ status: calibrationRequest.status })
        .from(calibrationRequest)
        .where(eq(calibrationRequest.id, requestId));
      expect(row?.status).toBe("APPROVED");
      await vi.waitFor(
        () =>
          expect(notify).toHaveBeenCalledWith("CALIBRATION_REQUEST_APPROVED", {
            requestId,
            actorUserId: "user-a",
          }),
        { timeout: 15_000 },
      );
    } finally {
      notify.mockReset();
      notify.mockResolvedValue(undefined);
    }
  });

  it("REQ-CREQ-002: approve PENDING → 200 + APPROVED + approvedBy DB-verified; approve APPROVED/CONVERTED/REJECTED → 400; reject CONVERTED → 400; reject already-REJECTED → 400", async () => {
    const fixture = await seedRequestFixture({
      orgId: "org-a",
      userId: "user-a",
      tagSuffix: "a",
    });

    loginAs({ userId: "user-a", organizationId: "org-a" });

    const { requestId: pendingId } = await seedRequest({
      organizationId: "org-a",
      unitId: fixture.unitId,
      customerId: fixture.customerId,
      assetId: fixture.assetId,
      submittedBy: "user-a",
      status: "PENDING",
    });

    const approveRes = await calibrationRequestsRouter.request(
      `/${pendingId}/approve`,
      {
        method: "POST",
        headers: JSON_HEADERS,
        body: JSON.stringify({}),
      },
    );
    expect(approveRes.status).toBe(200);
    const approveBody = await approveRes.json();
    expect(approveBody.success).toBe(true);

    const [approvedDbRow] = await db
      .select({
        status: calibrationRequest.status,
        approvedBy: calibrationRequest.approvedBy,
      })
      .from(calibrationRequest)
      .where(eq(calibrationRequest.id, pendingId));
    expect(approvedDbRow?.status).toBe("APPROVED");
    expect(approvedDbRow?.approvedBy).toBe("user-a");

    const { requestId: alreadyApprovedId } = await seedRequest({
      organizationId: "org-a",
      unitId: fixture.unitId,
      customerId: fixture.customerId,
      assetId: fixture.assetId,
      submittedBy: "user-a",
      status: "APPROVED",
    });
    const approveApprovedRes = await calibrationRequestsRouter.request(
      `/${alreadyApprovedId}/approve`,
      {
        method: "POST",
        headers: JSON_HEADERS,
        body: JSON.stringify({}),
      },
    );
    expect(approveApprovedRes.status).toBe(400);
    const [stillApproved] = await db
      .select({ status: calibrationRequest.status })
      .from(calibrationRequest)
      .where(eq(calibrationRequest.id, alreadyApprovedId));
    expect(stillApproved?.status).toBe("APPROVED");

    const { requestId: convertedId } = await seedRequest({
      organizationId: "org-a",
      unitId: fixture.unitId,
      customerId: fixture.customerId,
      assetId: fixture.assetId,
      submittedBy: "user-a",
      status: "CONVERTED",
    });
    const approveConvertedRes = await calibrationRequestsRouter.request(
      `/${convertedId}/approve`,
      {
        method: "POST",
        headers: JSON_HEADERS,
        body: JSON.stringify({}),
      },
    );
    expect(approveConvertedRes.status).toBe(400);

    const { requestId: rejectedId } = await seedRequest({
      organizationId: "org-a",
      unitId: fixture.unitId,
      customerId: fixture.customerId,
      assetId: fixture.assetId,
      submittedBy: "user-a",
      status: "REJECTED",
    });
    const approveRejectedRes = await calibrationRequestsRouter.request(
      `/${rejectedId}/approve`,
      {
        method: "POST",
        headers: JSON_HEADERS,
        body: JSON.stringify({}),
      },
    );
    expect(approveRejectedRes.status).toBe(400);

    const { requestId: convertedId2 } = await seedRequest({
      organizationId: "org-a",
      unitId: fixture.unitId,
      customerId: fixture.customerId,
      assetId: fixture.assetId,
      submittedBy: "user-a",
      status: "CONVERTED",
    });
    const rejectConvertedRes = await calibrationRequestsRouter.request(
      `/${convertedId2}/reject`,
      {
        method: "POST",
        headers: JSON_HEADERS,
        body: JSON.stringify({ reason: "Should be blocked" }),
      },
    );
    expect(rejectConvertedRes.status).toBe(400);
    const rejectConvertedBody = await rejectConvertedRes.json();
    expect(rejectConvertedBody.error).toMatch(/convertidas/i);

    const { requestId: rejectedId2 } = await seedRequest({
      organizationId: "org-a",
      unitId: fixture.unitId,
      customerId: fixture.customerId,
      assetId: fixture.assetId,
      submittedBy: "user-a",
      status: "REJECTED",
    });
    const rejectRejectedRes = await calibrationRequestsRouter.request(
      `/${rejectedId2}/reject`,
      {
        method: "POST",
        headers: JSON_HEADERS,
        body: JSON.stringify({ reason: "Duplicate rejection attempt" }),
      },
    );
    expect(rejectRejectedRes.status).toBe(400);
    const rejectRejectedBody = await rejectRejectedRes.json();
    expect(rejectRejectedBody.error).toMatch(/rejeitada/i);
  });

  it("REQ-CREQ-003: convert APPROVED → 2xx + CONVERTED + calibration_job in DB; convert PENDING → 400; re-convert CONVERTED → 400", async () => {
    const fixture = await seedRequestFixture({
      orgId: "org-a",
      userId: "user-a",
      tagSuffix: "a",
    });

    loginAs({ userId: "user-a", organizationId: "org-a" });

    const { requestId: approvedId, itemId: approvedItemId } = await seedRequest(
      {
        organizationId: "org-a",
        unitId: fixture.unitId,
        customerId: fixture.customerId,
        assetId: fixture.assetId,
        submittedBy: "user-a",
        status: "APPROVED",
      },
    );

    const convertRes = await calibrationRequestsRouter.request(
      `/${approvedId}/convert`,
      {
        method: "POST",
        headers: JSON_HEADERS,
        body: JSON.stringify({
          items: [
            {
              itemId: approvedItemId,
              serviceId: fixture.serviceId,
              technicianId: null,
            },
          ],
        }),
      },
    );
    expect(convertRes.status).toBe(200);
    const convertBody = await convertRes.json();
    expect(convertBody.success).toBe(true);
    expect(convertBody.jobs).toHaveLength(1);

    const [convertedDbRow] = await db
      .select({
        status: calibrationRequest.status,
        convertedBy: calibrationRequest.convertedBy,
      })
      .from(calibrationRequest)
      .where(eq(calibrationRequest.id, approvedId));
    expect(convertedDbRow?.status).toBe("CONVERTED");
    expect(convertedDbRow?.convertedBy).toBe("user-a");

    const createdJobs = await db
      .select({ id: calibrationJob.id, orgId: calibrationJob.organizationId })
      .from(calibrationJob)
      .where(eq(calibrationJob.organizationId, "org-a"));
    expect(createdJobs).toHaveLength(1);

    const [itemRow] = await db
      .select({ convertedJobId: calibrationRequestItem.convertedJobId })
      .from(calibrationRequestItem)
      .where(eq(calibrationRequestItem.id, approvedItemId));
    expect(itemRow?.convertedJobId).not.toBeNull();

    const { requestId: pendingId, itemId: pendingItemId } = await seedRequest({
      organizationId: "org-a",
      unitId: fixture.unitId,
      customerId: fixture.customerId,
      assetId: fixture.assetId,
      submittedBy: "user-a",
      status: "PENDING",
    });

    const convertPendingRes = await calibrationRequestsRouter.request(
      `/${pendingId}/convert`,
      {
        method: "POST",
        headers: JSON_HEADERS,
        body: JSON.stringify({
          items: [{ itemId: pendingItemId, serviceId: fixture.serviceId }],
        }),
      },
    );
    expect(convertPendingRes.status).toBe(400);
    const convertPendingBody = await convertPendingRes.json();
    expect(convertPendingBody.error).toMatch(/aprovadas/i);

    const [pendingRow] = await db
      .select({ status: calibrationRequest.status })
      .from(calibrationRequest)
      .where(eq(calibrationRequest.id, pendingId));
    expect(pendingRow?.status).toBe("PENDING");

    const jobsAfterPendingAttempt = await db
      .select({ id: calibrationJob.id })
      .from(calibrationJob)
      .where(eq(calibrationJob.organizationId, "org-a"));
    expect(jobsAfterPendingAttempt).toHaveLength(1);

    const reConvertRes = await calibrationRequestsRouter.request(
      `/${approvedId}/convert`,
      {
        method: "POST",
        headers: JSON_HEADERS,
        body: JSON.stringify({
          items: [
            {
              itemId: approvedItemId,
              serviceId: fixture.serviceId,
              technicianId: null,
            },
          ],
        }),
      },
    );
    expect(reConvertRes.status).toBe(400);
    const reConvertBody = await reConvertRes.json();
    expect(reConvertBody.error).toMatch(/aprovadas/i);

    const jobsAfterReConvert = await db
      .select({ id: calibrationJob.id })
      .from(calibrationJob)
      .where(eq(calibrationJob.organizationId, "org-a"));
    expect(jobsAfterReConvert).toHaveLength(1);
  });

  it("REQ-CREQ-009: convert naming a service that does not exist → 404 service_not_found (not 400 invalid_request); the request stays APPROVED and no job exists", async () => {
    const fixture = await seedRequestFixture({
      orgId: "org-a",
      userId: "user-a",
      tagSuffix: "a",
    });
    loginAs({ userId: "user-a", organizationId: "org-a" });
    const { requestId, itemId } = await seedRequest({
      organizationId: "org-a",
      unitId: fixture.unitId,
      customerId: fixture.customerId,
      assetId: fixture.assetId,
      submittedBy: "user-a",
      status: "APPROVED",
    });

    const res = await calibrationRequestsRouter.request(
      `/${requestId}/convert`,
      {
        method: "POST",
        headers: JSON_HEADERS,
        body: JSON.stringify({
          items: [{ itemId, serviceId: 999999, technicianId: null }],
        }),
      },
    );

    expect(res.status).toBe(404);
    expect(await res.json()).toMatchObject({ code: "service_not_found" });
    const [row] = await db
      .select({ status: calibrationRequest.status })
      .from(calibrationRequest)
      .where(eq(calibrationRequest.id, requestId));
    expect(row?.status).toBe("APPROVED");
    const jobs = await db
      .select({ id: calibrationJob.id })
      .from(calibrationJob)
      .where(eq(calibrationJob.organizationId, "org-a"));
    expect(jobs).toHaveLength(0);
  });

  it("REQ-CREQ-004: member → 403 on approve (lacks request:update); member → 403 on convert (lacks request:convert + calibration:create); technician (has both) on APPROVED request → 2xx convert", async () => {
    const fixture = await seedRequestFixture({
      orgId: "org-a",
      userId: "user-admin",
      tagSuffix: "a",
    });

    await db.insert(user).values({
      id: "user-member",
      name: "Member User",
      email: "user-member@lab.test",
    });
    await db.insert(member).values({
      id: "member-user-member",
      organizationId: "org-a",
      userId: "user-member",
      role: "member",
      createdAt: new Date("2026-01-01T00:00:00.000Z"),
    });

    await db.insert(user).values({
      id: "user-tech",
      name: "Technician User",
      email: "user-tech@lab.test",
    });
    await db.insert(member).values({
      id: "member-user-tech",
      organizationId: "org-a",
      userId: "user-tech",
      role: "technician",
      createdAt: new Date("2026-01-01T00:00:00.000Z"),
    });

    const { requestId: pendingId } = await seedRequest({
      organizationId: "org-a",
      unitId: fixture.unitId,
      customerId: fixture.customerId,
      assetId: fixture.assetId,
      submittedBy: "user-admin",
      status: "PENDING",
    });

    const { requestId: approvedId, itemId: approvedItemId } = await seedRequest(
      {
        organizationId: "org-a",
        unitId: fixture.unitId,
        customerId: fixture.customerId,
        assetId: fixture.assetId,
        submittedBy: "user-admin",
        status: "APPROVED",
      },
    );

    loginAs({ userId: "user-member", organizationId: "org-a" });
    const memberApproveRes = await calibrationRequestsRouter.request(
      `/${pendingId}/approve`,
      {
        method: "POST",
        headers: JSON_HEADERS,
        body: JSON.stringify({}),
      },
    );
    expect(memberApproveRes.status).toBe(403);

    const [pendingRowAfterMember] = await db
      .select({ status: calibrationRequest.status })
      .from(calibrationRequest)
      .where(eq(calibrationRequest.id, pendingId));
    expect(pendingRowAfterMember?.status).toBe("PENDING");

    const memberConvertRes = await calibrationRequestsRouter.request(
      `/${approvedId}/convert`,
      {
        method: "POST",
        headers: JSON_HEADERS,
        body: JSON.stringify({
          items: [{ itemId: approvedItemId, serviceId: fixture.serviceId }],
        }),
      },
    );
    expect(memberConvertRes.status).toBe(403);

    const [approvedRowAfterMember] = await db
      .select({ status: calibrationRequest.status })
      .from(calibrationRequest)
      .where(eq(calibrationRequest.id, approvedId));
    expect(approvedRowAfterMember?.status).toBe("APPROVED");
    const jobsAfterMember = await db
      .select({ id: calibrationJob.id })
      .from(calibrationJob)
      .where(eq(calibrationJob.organizationId, "org-a"));
    expect(jobsAfterMember).toHaveLength(0);

    loginAs({ userId: "user-tech", organizationId: "org-a" });
    const techConvertRes = await calibrationRequestsRouter.request(
      `/${approvedId}/convert`,
      {
        method: "POST",
        headers: JSON_HEADERS,
        body: JSON.stringify({
          items: [
            {
              itemId: approvedItemId,
              serviceId: fixture.serviceId,
              technicianId: null,
            },
          ],
        }),
      },
    );
    expect(techConvertRes.status).toBe(200);
    const techConvertBody = await techConvertRes.json();
    expect(techConvertBody.success).toBe(true);
    expect(techConvertBody.jobs).toHaveLength(1);

    const jobsAfterTech = await db
      .select({ id: calibrationJob.id })
      .from(calibrationJob)
      .where(eq(calibrationJob.organizationId, "org-a"));
    expect(jobsAfterTech).toHaveLength(1);
  });

  it("REQ-CREQ-005: unauthenticated approve → 401; unauthenticated convert → 401", async () => {
    logout();

    const approveRes = await calibrationRequestsRouter.request("/999/approve", {
      method: "POST",
      headers: JSON_HEADERS,
      body: JSON.stringify({}),
    });
    expect(approveRes.status).toBe(401);

    const convertRes = await calibrationRequestsRouter.request("/999/convert", {
      method: "POST",
      headers: JSON_HEADERS,
      body: JSON.stringify({
        items: [{ itemId: 1, serviceId: 1 }],
      }),
    });
    expect(convertRes.status).toBe(401);
  });
});

describe("calibrationRequestsRouter — convert: visit.technicianId is tenant-scoped", () => {
  beforeEach(async () => {
    await truncateAll();
  });

  async function seedOnsiteApprovedRequest() {
    const fixture = await seedRequestFixture({
      orgId: "org-a",
      userId: "user-a",
      tagSuffix: "a",
    });
    const [reqRow] = await withStatusRepair((tx) =>
      tx
        .insert(calibrationRequest)
        .values({
          organizationId: "org-a",
          unitId: fixture.unitId,
          customerId: fixture.customerId,
          status: "APPROVED",
          deliveryMethod: "onsite",
          submittedBy: "user-a",
          submittedAt: new Date("2026-01-15T10:00:00.000Z"),
        })
        .returning({ id: calibrationRequest.id }),
    );
    if (!reqRow) throw new Error("seed onsite request failed");
    const [itemRow] = await db
      .insert(calibrationRequestItem)
      .values({
        organizationId: organizationOf("calibration_request", reqRow.id),
        requestId: reqRow.id,
        assetId: fixture.assetId,
      })
      .returning({ id: calibrationRequestItem.id });
    if (!itemRow) throw new Error("seed onsite item failed");
    return { fixture, requestId: reqRow.id, itemId: itemRow.id };
  }

  it("REQ-TENANT-CREQ-001 [HIGH RISK]: convert with another org's visit technician → 400, no visit/job created, request stays APPROVED", async () => {
    const { fixture, requestId, itemId } = await seedOnsiteApprovedRequest();
    await seedOrg({ orgId: "org-b", userId: "user-b", role: "admin" });

    loginAs({ userId: "user-a", organizationId: "org-a" });
    const res = await calibrationRequestsRouter.request(
      `/${requestId}/convert`,
      {
        method: "POST",
        headers: JSON_HEADERS,
        body: JSON.stringify({
          items: [{ itemId, serviceId: fixture.serviceId, technicianId: null }],
          visit: {
            scheduledAt: "2026-08-15T10:00:00.000Z",
            technicianId: "user-b",
          },
        }),
      },
    );

    expect(res.status).toBe(400);
    const visits = await db
      .select({ id: calibrationVisit.id })
      .from(calibrationVisit);
    expect(visits).toHaveLength(0);
    const jobs = await db
      .select({ id: calibrationJob.id })
      .from(calibrationJob);
    expect(jobs).toHaveLength(0);
    const [row] = await db
      .select({ status: calibrationRequest.status })
      .from(calibrationRequest)
      .where(eq(calibrationRequest.id, requestId));
    expect(row?.status).toBe("APPROVED");
  });

  it("REQ-TENANT-CREQ-002: convert with a same-org technician assigned to the unit → 200 and the visit carries that technician", async () => {
    const { fixture, requestId, itemId } = await seedOnsiteApprovedRequest();
    const tech = await seedExtraMember({
      orgId: "org-a",
      userId: "tech-a",
      role: "technician",
      unitId: fixture.unitId,
      unitRole: "technician",
    });

    loginAs({ userId: "user-a", organizationId: "org-a" });
    const res = await calibrationRequestsRouter.request(
      `/${requestId}/convert`,
      {
        method: "POST",
        headers: JSON_HEADERS,
        body: JSON.stringify({
          items: [{ itemId, serviceId: fixture.serviceId, technicianId: null }],
          visit: {
            scheduledAt: "2026-08-15T10:00:00.000Z",
            technicianId: tech.userId,
          },
        }),
      },
    );

    expect(res.status).toBe(200);
    const [visit] = await db
      .select({
        technicianId: calibrationVisit.technicianId,
        status: calibrationVisit.status,
      })
      .from(calibrationVisit);
    expect(visit?.technicianId).toBe(tech.userId);
    expect(visit?.status).toBe("CONFIRMED");
  });
});

describe("calibrationRequestsRouter — the lab logs a request received by phone or e-mail", () => {
  beforeEach(async () => {
    await truncateAll();
  });

  it("creates a PENDING request with its channel, audited, in the lab's organization", async () => {
    const lab = await seedRequestFixture({
      orgId: "org-log",
      userId: "user-log",
      role: "operator",
      tagSuffix: "log",
    });
    loginAs({ userId: "user-log", organizationId: "org-log" });

    const res = await calibrationRequestsRouter.request("/", {
      method: "POST",
      headers: JSON_HEADERS,
      body: JSON.stringify({
        customerId: lab.customerId,
        assetIds: [lab.assetId],
        channel: "phone",
        observations: "Ligou a Joana da qualidade",
      }),
    });
    expect(res.status).toBe(201);
    const body = await res.json();
    expect(body.status).toBe("PENDING");

    const [row] = await db
      .select()
      .from(calibrationRequest)
      .where(eq(calibrationRequest.id, body.id));
    expect(row?.organizationId).toBe("org-log");
    expect(row?.channel).toBe("phone");
    expect(row?.submittedBy).toBe("user-log");

    const audit = await db
      .select()
      .from(calibrationRequestAuditLog)
      .where(eq(calibrationRequestAuditLog.requestId, body.id));
    expect(audit.map((entry) => entry.action)).toEqual(["create"]);
    expect(JSON.stringify(audit[0]?.changes)).toContain('"channel":"phone"');

    const detail = await calibrationRequestsRouter.request(`/${body.id}`, {
      headers: JSON_HEADERS,
    });
    expect((await detail.json()).channel).toBe("phone");
  });

  it("refuses another lab's customer, an instrument already in an open request and the portal channel", async () => {
    const lab = await seedRequestFixture({
      orgId: "org-own",
      userId: "user-own",
      tagSuffix: "own",
    });
    const other = await seedRequestFixture({
      orgId: "org-other",
      userId: "user-other",
      tagSuffix: "other",
    });
    loginAs({ userId: "user-own", organizationId: "org-own" });

    const post = (payload: Record<string, unknown>) =>
      calibrationRequestsRouter.request("/", {
        method: "POST",
        headers: JSON_HEADERS,
        body: JSON.stringify(payload),
      });

    const foreign = await post({
      customerId: other.customerId,
      assetIds: [other.assetId],
      channel: "email",
    });
    expect(foreign.status).toBe(404);

    const portal = await post({
      customerId: lab.customerId,
      assetIds: [lab.assetId],
      channel: "portal",
    });
    expect(portal.status).toBe(400);

    const first = await post({
      customerId: lab.customerId,
      assetIds: [lab.assetId],
      channel: "email",
    });
    expect(first.status).toBe(201);
    const again = await post({
      customerId: lab.customerId,
      assetIds: [lab.assetId],
      channel: "phone",
    });
    expect(again.status).toBe(400);
    expect((await again.json()).code).toBe("request_already_active");

    const rows = await db.select().from(calibrationRequest);
    expect(rows.map((row) => row.organizationId)).toEqual(["org-own"]);
  });

  it("is refused to a role without request:create", async () => {
    const lab = await seedRequestFixture({
      orgId: "org-tech",
      userId: "user-tech",
      role: "technician",
      tagSuffix: "tech",
    });
    loginAs({ userId: "user-tech", organizationId: "org-tech" });

    const res = await calibrationRequestsRouter.request("/", {
      method: "POST",
      headers: JSON_HEADERS,
      body: JSON.stringify({
        customerId: lab.customerId,
        assetIds: [lab.assetId],
        channel: "phone",
      }),
    });
    expect(res.status).toBe(403);
    expect(await db.select().from(calibrationRequest)).toEqual([]);
  });
});
