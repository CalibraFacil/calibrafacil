import { beforeEach, describe, expect, it } from "vitest";
import { insertJobs } from "../../../../test/integration/job-fixtures";
import { reportsRouter } from "./reports";
import { db } from "@calibra-facil/db";
import {
  organization,
  customer,
  assetType,
  asset,
  service,
} from "@calibra-facil/db/schema";
import { sql } from "drizzle-orm";
import { loginAs, logout } from "../../../../test/integration/setup";
import { truncateAll } from "../../../../test/integration/db";
import { seedOrg } from "../../../../test/integration/seed";
import { withStatusRepair } from "../../../../test/integration/state-fixtures";

const JSON_HEADERS = { "content-type": "application/json" };

async function seedClientOrg(clientOrgId: string): Promise<void> {
  const now = new Date("2026-01-01T00:00:00.000Z");
  await withStatusRepair((tx) =>
    tx.insert(organization).values({
      id: clientOrgId,
      name: `Client Org ${clientOrgId}`,
      slug: clientOrgId,
      createdAt: now,
      type: "CLIENT",
      status: "ACTIVE",
    }),
  );
}

async function seedCustomer(params: {
  labOrganizationId: string;
  name?: string;
}): Promise<number> {
  const clientOrgId = `client-${params.labOrganizationId}-${Math.random().toString(36).slice(2, 8)}`;
  await seedClientOrg(clientOrgId);

  const [row] = await db
    .insert(customer)
    .values({
      name: params.name ?? `Customer of ${params.labOrganizationId}`,
      authOrganizationId: clientOrgId,
      labOrganizationId: params.labOrganizationId,
    })
    .returning({ id: customer.id });

  if (!row) throw new Error("seedCustomer: insert failed");
  return row.id;
}

async function seedAssetType(slug: string): Promise<number> {
  const [row] = await db
    .insert(assetType)
    .values({
      name: "Test Instrument",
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
        name: "Test Asset",
        serialNumber: `SN-${params.tag}`,
        tag: params.tag,
        status: "ACTIVE",
        metrologyRegime: "INDUSTRIAL",
      })
      .returning({ id: asset.id }),
  );

  if (!row) throw new Error("seedAsset: insert failed");
  return row.id;
}

async function seedCalibrationService(params: {
  organizationId: string;
  unitId: number;
}): Promise<number> {
  const [row] = await db
    .insert(service)
    .values({
      organizationId: params.organizationId,
      unitId: params.unitId,
      name: "Test Calibration Service",
      isActive: true,
    })
    .returning({ id: service.id });

  if (!row) throw new Error("seedCalibrationService: insert failed");
  return row.id;
}

async function seedCalibrationJob(params: {
  organizationId: string;
  unitId: number;
  customerId: number;
  assetId: number;
  serviceId: number;
  createdBy: string;
  status?: "DRAFT" | "IN_PROGRESS" | "REVIEW" | "APPROVED" | "REJECTED";
  approvedAt?: Date;
  rejectedAt?: Date;
  dueDate?: Date;
}): Promise<number> {
  const counter = Math.floor(Math.random() * 9999999);
  const [row] = await insertJobs({
    jobId: `JOB-${params.organizationId.slice(0, 4)}-${counter}`,
    organizationId: params.organizationId,
    unitId: params.unitId,
    customerId: params.customerId,
    assetId: params.assetId,
    serviceId: params.serviceId,
    createdBy: params.createdBy,
    methodSnapshot: {},
    status: params.status ?? "DRAFT",
    approvedAt: params.approvedAt ?? null,
    rejectedAt: params.rejectedAt ?? null,
    dueDate: params.dueDate ?? null,
  });

  if (!row) throw new Error("seedCalibrationJob: insert failed");
  return row.id;
}

describe("reportsRouter — real DB + real middleware", () => {
  beforeEach(async () => {
    await truncateAll();
  });

  it("REQ-RPT-001: GET /consolidated/executive-overview unauthenticated -> 401", async () => {
    logout();
    const res = await reportsRouter.request(
      "/consolidated/executive-overview",
      { headers: JSON_HEADERS },
    );
    expect(res.status).toBe(401);
  });

  it("REQ-RPT-002: GET /consolidated/executive-overview as role=member -> 403 (canAccessConsolidatedView=false)", async () => {
    const org = await seedOrg({ orgId: "org-a", role: "member" });
    loginAs({ userId: org.userId, organizationId: org.orgId });

    const res = await reportsRouter.request(
      "/consolidated/executive-overview",
      { headers: JSON_HEADERS },
    );

    expect(res.status).toBe(403);
  });

  it("REQ-RPT-003: GET /consolidated/executive-overview as role=technician -> 403", async () => {
    const org = await seedOrg({ orgId: "org-a", role: "technician" });
    loginAs({ userId: org.userId, organizationId: org.orgId });

    const res = await reportsRouter.request(
      "/consolidated/executive-overview",
      { headers: JSON_HEADERS },
    );

    expect(res.status).toBe(403);
  });

  it("REQ-RPT-004: GET /consolidated/executive-overview as role=admin -> 200", async () => {
    const org = await seedOrg({ orgId: "org-a", role: "admin" });
    loginAs({ userId: org.userId, organizationId: org.orgId });

    const res = await reportsRouter.request(
      "/consolidated/executive-overview",
      { headers: JSON_HEADERS },
    );

    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body).toHaveProperty("metrics");
    expect(body).toHaveProperty("period");
  });

  it("REQ-RPT-005: Tenant isolation — org B's calibration jobs are NOT counted in org A's executive-overview", async () => {
    const orgA = await seedOrg({ orgId: "org-a", role: "admin" });
    const orgB = await seedOrg({ orgId: "org-b", role: "admin" });

    const typeId = await seedAssetType("type-rpt-005");

    const custA = await seedCustomer({ labOrganizationId: orgA.orgId });
    const svcA = await seedCalibrationService({
      organizationId: orgA.orgId,
      unitId: orgA.unitId,
    });
    const assetA = await seedAsset({
      unitId: orgA.unitId,
      customerId: custA,
      assetTypeId: typeId,
      tag: "TAG-RPT-A1",
    });
    await seedCalibrationJob({
      organizationId: orgA.orgId,
      unitId: orgA.unitId,
      customerId: custA,
      assetId: assetA,
      serviceId: svcA,
      createdBy: orgA.userId,
      status: "DRAFT",
    });

    const custB = await seedCustomer({ labOrganizationId: orgB.orgId });
    const svcB = await seedCalibrationService({
      organizationId: orgB.orgId,
      unitId: orgB.unitId,
    });
    await Promise.all(
      [0, 1, 2, 3, 4].map(async (i) => {
        const assetBi = await seedAsset({
          unitId: orgB.unitId,
          customerId: custB,
          assetTypeId: typeId,
          tag: `TAG-RPT-B${i}`,
        });
        await seedCalibrationJob({
          organizationId: orgB.orgId,
          unitId: orgB.unitId,
          customerId: custB,
          assetId: assetBi,
          serviceId: svcB,
          createdBy: orgB.userId,
          status: "DRAFT",
        });
      }),
    );

    loginAs({ userId: orgA.userId, organizationId: orgA.orgId });
    const res = await reportsRouter.request(
      "/consolidated/executive-overview",
      { headers: JSON_HEADERS },
    );

    expect(res.status).toBe(200);
    const body = await res.json();

    expect(body.metrics.pendingCalibrations).toBe(1);
  });

  it("REQ-RPT-006: Unit-scope — unitIds param restricts executive-overview to selected units", async () => {
    const org = await seedOrg({ orgId: "org-a", role: "admin" });

    const { organizationUnit } = await import("@calibra-facil/db/schema");
    const [unitB] = await withStatusRepair((tx) =>
      tx
        .insert(organizationUnit)
        .values({
          organizationId: org.orgId,
          name: "Branch",
          slug: "branch-rpt",
          status: "ACTIVE",
          isDefault: false,
          createdBy: org.userId,
        })
        .returning({ id: organizationUnit.id }),
    );

    if (!unitB) throw new Error("seedUnitB: insert failed");

    const typeId = await seedAssetType("type-rpt-006");
    const cust = await seedCustomer({ labOrganizationId: org.orgId });

    const svcMatriz = await seedCalibrationService({
      organizationId: org.orgId,
      unitId: org.unitId,
    });
    const svcBranch = await seedCalibrationService({
      organizationId: org.orgId,
      unitId: unitB.id,
    });

    const assetMatriz = await seedAsset({
      unitId: org.unitId,
      customerId: cust,
      assetTypeId: typeId,
      tag: "TAG-RPT-MATRIZ",
    });
    await seedCalibrationJob({
      organizationId: org.orgId,
      unitId: org.unitId,
      customerId: cust,
      assetId: assetMatriz,
      serviceId: svcMatriz,
      createdBy: org.userId,
      status: "DRAFT",
    });

    await Promise.all(
      [0, 1, 2].map(async (i) => {
        const assetBi = await seedAsset({
          unitId: unitB.id,
          customerId: cust,
          assetTypeId: typeId,
          tag: `TAG-RPT-BR${i}`,
        });
        await seedCalibrationJob({
          organizationId: org.orgId,
          unitId: unitB.id,
          customerId: cust,
          assetId: assetBi,
          serviceId: svcBranch,
          createdBy: org.userId,
          status: "DRAFT",
        });
      }),
    );

    loginAs({ userId: org.userId, organizationId: org.orgId });

    const res = await reportsRouter.request(
      `/consolidated/executive-overview?unitIds=${org.unitId}`,
      { headers: JSON_HEADERS },
    );

    expect(res.status).toBe(200);
    const body = await res.json();

    expect(body.metrics.pendingCalibrations).toBe(1);
    expect(body.scopeSummary.unitsIncluded).toBe(1);
  });

  it("REQ-RPT-007: GET /consolidated/summary tenant isolation — org B's jobs excluded from org A's summary", async () => {
    const orgA = await seedOrg({ orgId: "org-a", role: "admin" });
    const orgB = await seedOrg({ orgId: "org-b", role: "admin" });

    const typeId = await seedAssetType("type-rpt-007");

    const custA = await seedCustomer({ labOrganizationId: orgA.orgId });
    const svcA = await seedCalibrationService({
      organizationId: orgA.orgId,
      unitId: orgA.unitId,
    });
    const assetA = await seedAsset({
      unitId: orgA.unitId,
      customerId: custA,
      assetTypeId: typeId,
      tag: "TAG-RPT-S-A1",
    });
    await seedCalibrationJob({
      organizationId: orgA.orgId,
      unitId: orgA.unitId,
      customerId: custA,
      assetId: assetA,
      serviceId: svcA,
      createdBy: orgA.userId,
      status: "IN_PROGRESS",
    });

    const custB = await seedCustomer({ labOrganizationId: orgB.orgId });
    const svcB = await seedCalibrationService({
      organizationId: orgB.orgId,
      unitId: orgB.unitId,
    });
    await Promise.all(
      [0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map(async (i) => {
        const assetBi = await seedAsset({
          unitId: orgB.unitId,
          customerId: custB,
          assetTypeId: typeId,
          tag: `TAG-RPT-S-B${i}`,
        });
        await seedCalibrationJob({
          organizationId: orgB.orgId,
          unitId: orgB.unitId,
          customerId: custB,
          assetId: assetBi,
          serviceId: svcB,
          createdBy: orgB.userId,
          status: "IN_PROGRESS",
        });
      }),
    );

    loginAs({ userId: orgA.userId, organizationId: orgA.orgId });
    const res = await reportsRouter.request("/consolidated/summary", {
      headers: JSON_HEADERS,
    });

    expect(res.status).toBe(200);
    const body = await res.json();

    expect(body.metrics.pendingCalibrations).toBe(1);
  });

  it("REQ-RPT-008: GET /consolidated/comparison tenant isolation — org B's jobs excluded from org A's comparison rows", async () => {
    const orgA = await seedOrg({ orgId: "org-a", role: "admin" });
    const orgB = await seedOrg({ orgId: "org-b", role: "admin" });

    const typeId = await seedAssetType("type-rpt-008");

    const custA = await seedCustomer({ labOrganizationId: orgA.orgId });
    const svcA = await seedCalibrationService({
      organizationId: orgA.orgId,
      unitId: orgA.unitId,
    });

    await Promise.all(
      [0, 1].map(async (i) => {
        const assetAi = await seedAsset({
          unitId: orgA.unitId,
          customerId: custA,
          assetTypeId: typeId,
          tag: `TAG-RPT-C-A${i}`,
        });
        await seedCalibrationJob({
          organizationId: orgA.orgId,
          unitId: orgA.unitId,
          customerId: custA,
          assetId: assetAi,
          serviceId: svcA,
          createdBy: orgA.userId,
          status: "REVIEW",
        });
      }),
    );

    const custB = await seedCustomer({ labOrganizationId: orgB.orgId });
    const svcB = await seedCalibrationService({
      organizationId: orgB.orgId,
      unitId: orgB.unitId,
    });
    await Promise.all(
      [0, 1, 2, 3, 4, 5, 6].map(async (i) => {
        const assetBi = await seedAsset({
          unitId: orgB.unitId,
          customerId: custB,
          assetTypeId: typeId,
          tag: `TAG-RPT-C-B${i}`,
        });
        await seedCalibrationJob({
          organizationId: orgB.orgId,
          unitId: orgB.unitId,
          customerId: custB,
          assetId: assetBi,
          serviceId: svcB,
          createdBy: orgB.userId,
          status: "REVIEW",
        });
      }),
    );

    loginAs({ userId: orgA.userId, organizationId: orgA.orgId });
    const res = await reportsRouter.request("/consolidated/comparison", {
      headers: JSON_HEADERS,
    });

    expect(res.status).toBe(200);
    const body = await res.json();

    const rows: Array<Record<string, unknown>> = Array.isArray(body.rows)
      ? body.rows
      : [];

    const totalPending = rows.reduce(
      (sum, row) => sum + Number(row.pendingNow),
      0,
    );
    expect(totalPending).toBe(2);

    const unitIds = rows.map((row) => row.unitId);
    expect(unitIds).not.toContain(orgB.unitId);
  });

  it("REQ-RPT-009: GET /consolidated/trend tenant isolation — org B's approved jobs excluded from org A's trend data", async () => {
    const orgA = await seedOrg({ orgId: "org-a", role: "admin" });
    const orgB = await seedOrg({ orgId: "org-b", role: "admin" });

    const typeId = await seedAssetType("type-rpt-009");
    const recent = new Date(Date.now() - 5 * 24 * 60 * 60 * 1000);

    const custA = await seedCustomer({ labOrganizationId: orgA.orgId });
    const svcA = await seedCalibrationService({
      organizationId: orgA.orgId,
      unitId: orgA.unitId,
    });
    const assetA = await seedAsset({
      unitId: orgA.unitId,
      customerId: custA,
      assetTypeId: typeId,
      tag: "TAG-RPT-T-A1",
    });
    await seedCalibrationJob({
      organizationId: orgA.orgId,
      unitId: orgA.unitId,
      customerId: custA,
      assetId: assetA,
      serviceId: svcA,
      createdBy: orgA.userId,
      status: "APPROVED",
      approvedAt: recent,
    });

    const custB = await seedCustomer({ labOrganizationId: orgB.orgId });
    const svcB = await seedCalibrationService({
      organizationId: orgB.orgId,
      unitId: orgB.unitId,
    });
    await Promise.all(
      [0, 1, 2, 3].map(async (i) => {
        const assetBi = await seedAsset({
          unitId: orgB.unitId,
          customerId: custB,
          assetTypeId: typeId,
          tag: `TAG-RPT-T-B${i}`,
        });
        await seedCalibrationJob({
          organizationId: orgB.orgId,
          unitId: orgB.unitId,
          customerId: custB,
          assetId: assetBi,
          serviceId: svcB,
          createdBy: orgB.userId,
          status: "APPROVED",
          approvedAt: recent,
        });
      }),
    );

    loginAs({ userId: orgA.userId, organizationId: orgA.orgId });
    const res = await reportsRouter.request("/consolidated/trend", {
      headers: JSON_HEADERS,
    });

    expect(res.status).toBe(200);
    const body = await res.json();

    const dataPoints: Array<Record<string, unknown>> = Array.isArray(body.data)
      ? body.data
      : [];

    const totalApproved = dataPoints.reduce(
      (sum, point) => sum + Number(point.approved),
      0,
    );
    expect(totalApproved).toBe(1);
  });

  it("REQ-RPT-002b: GET /consolidated/summary as role=operator -> 403", async () => {
    const org = await seedOrg({ orgId: "org-a", role: "operator" });
    loginAs({ userId: org.userId, organizationId: org.orgId });

    const res = await reportsRouter.request("/consolidated/summary", {
      headers: JSON_HEADERS,
    });

    expect(res.status).toBe(403);
  });

  it("REQ-RPT-002c: GET /consolidated/comparison as role=member -> 403", async () => {
    const org = await seedOrg({ orgId: "org-a", role: "member" });
    loginAs({ userId: org.userId, organizationId: org.orgId });

    const res = await reportsRouter.request("/consolidated/comparison", {
      headers: JSON_HEADERS,
    });

    expect(res.status).toBe(403);
  });

  it("REQ-RPT-002d: GET /consolidated/trend as role=technician -> 403", async () => {
    const org = await seedOrg({ orgId: "org-a", role: "technician" });
    loginAs({ userId: org.userId, organizationId: org.orgId });

    const res = await reportsRouter.request("/consolidated/trend", {
      headers: JSON_HEADERS,
    });

    expect(res.status).toBe(403);
  });
});
