import { beforeEach, describe, expect, it } from "vitest";
import { insertJobs } from "../../../../test/integration/job-fixtures";
import { eq, sql } from "drizzle-orm";
import { portalRouter } from "./portal";
import { db } from "@calibra-facil/db";
import { asset, assetType, organization } from "@calibra-facil/db/schema";
import { loginAsPortal } from "../../../../test/integration/setup";
import { truncateAll } from "../../../../test/integration/db";
import {
  seedPortalContext,
  seedPortalCustomer,
  seedService,
} from "../../../../test/integration/seed";
import { withStatusRepair } from "../../../../test/integration/state-fixtures";

const LOCAL_ORIGIN = { origin: "http://localhost" };

async function seedAssetType(): Promise<number> {
  const [row] = await db
    .insert(assetType)
    .values({
      name: "Balança Digital",
      slug: "balanca-digital",
      definition: [],
    })
    .returning({ id: assetType.id });
  if (!row) throw new Error("seedAssetType: insert failed");
  return row.id;
}

async function seedAsset(params: {
  labUnitId: number;
  customerId: number;
  assetTypeId: number;
  tag: string;
}): Promise<number> {
  const [row] = await withStatusRepair((tx) =>
    tx
      .insert(asset)
      .values({
        labOrganizationId: sql`(select "lab_organization_id" from "customer" where "id" = ${params.customerId})`,
        unitId: params.labUnitId,
        customerId: params.customerId,
        assetTypeId: params.assetTypeId,
        name: `Balança ${params.tag}`,
        serialNumber: `SN-${params.tag}`,
        tag: params.tag,
        status: "ACTIVE",
      })
      .returning({ id: asset.id }),
  );
  if (!row) throw new Error("seedAsset: insert failed");
  return row.id;
}

async function seedApprovedCertificate(params: {
  labOrgId: string;
  labUnitId: number;
  customerId: number;
  assetId: number;
  serviceId: number;
  createdBy: string;
  jobId: string;
}): Promise<number> {
  const now = new Date("2026-01-01T00:00:00.000Z");
  const [row] = await insertJobs({
    jobId: params.jobId,
    organizationId: params.labOrgId,
    unitId: params.labUnitId,
    customerId: params.customerId,
    assetId: params.assetId,
    serviceId: params.serviceId,
    methodSnapshot: { accreditedScope: false },
    status: "APPROVED",
    createdBy: params.createdBy,
    performedAt: now,
    approvedAt: now,
  });
  if (!row) throw new Error("seedApprovedCertificate: insert failed");
  return row.id;
}

describe("portalRouter certificate routes — SUSPENDED org gate (SEC-05)", () => {
  beforeEach(async () => {
    await truncateAll();
  });

  it("REQ-SEC-PORT-001: SUSPENDED client org is rejected (403) on all 4 certificate routes", async () => {
    const ctx = await seedPortalContext({
      labOrgId: "portal-lab-1",
      clientOrgId: "portal-client-a",
      portalUserId: "portal-user-a",
      customerName: "Customer A",
    });
    const assetTypeId = await seedAssetType();
    const assetId = await seedAsset({
      labUnitId: ctx.labUnitId,
      customerId: ctx.customerId,
      assetTypeId,
      tag: "EQ-A1",
    });
    const serviceId = await seedService({
      organizationId: ctx.labOrgId,
      unitId: ctx.labUnitId,
      name: "Calibração",
    });
    const certId = await seedApprovedCertificate({
      labOrgId: ctx.labOrgId,
      labUnitId: ctx.labUnitId,
      customerId: ctx.customerId,
      assetId,
      serviceId,
      createdBy: ctx.portalUserId,
      jobId: "CAL-SUSP-1",
    });

    await withStatusRepair((tx) =>
      tx
        .update(organization)
        .set({ status: "SUSPENDED" })
        .where(eq(organization.id, ctx.clientOrgId)),
    );

    loginAsPortal({
      userId: ctx.portalUserId,
      organizationId: ctx.clientOrgId,
    });

    const paths = [
      "/certificates",
      `/certificates/${certId}`,
      `/certificates/${certId}/download`,
      `/certificates/${certId}/reference-standards/1/certificate/download`,
    ];

    for (const path of paths) {
      const res = await portalRouter.request(path, { headers: LOCAL_ORIGIN });
      expect(res.status, `suspended org must be blocked on ${path}`).toBe(403);
      const bodyText = await res.text();
      expect(
        bodyText,
        `403 on ${path} must come from the suspension gate`,
      ).toContain("suspensa");
    }
  });

  it("REQ-SEC-PORT-002: ACTIVE client org still served on all 4 routes, tenant scope intact", async () => {
    const ctx = await seedPortalContext({
      labOrgId: "portal-lab-1",
      clientOrgId: "portal-client-a",
      portalUserId: "portal-user-a",
      customerName: "Customer A",
    });
    const customerBId = await seedPortalCustomer({
      labOrgId: ctx.labOrgId,
      clientOrgId: "portal-client-b",
      portalUserId: "portal-user-b",
      customerName: "Customer B",
    });
    const assetTypeId = await seedAssetType();
    const serviceId = await seedService({
      organizationId: ctx.labOrgId,
      unitId: ctx.labUnitId,
      name: "Calibração",
    });

    const assetAId = await seedAsset({
      labUnitId: ctx.labUnitId,
      customerId: ctx.customerId,
      assetTypeId,
      tag: "EQ-A1",
    });
    const certAId = await seedApprovedCertificate({
      labOrgId: ctx.labOrgId,
      labUnitId: ctx.labUnitId,
      customerId: ctx.customerId,
      assetId: assetAId,
      serviceId,
      createdBy: ctx.portalUserId,
      jobId: "CAL-A-1",
    });

    const assetBId = await seedAsset({
      labUnitId: ctx.labUnitId,
      customerId: customerBId,
      assetTypeId,
      tag: "EQ-B1",
    });
    const certBId = await seedApprovedCertificate({
      labOrgId: ctx.labOrgId,
      labUnitId: ctx.labUnitId,
      customerId: customerBId,
      assetId: assetBId,
      serviceId,
      createdBy: ctx.portalUserId,
      jobId: "CAL-B-1",
    });

    loginAsPortal({
      userId: ctx.portalUserId,
      organizationId: ctx.clientOrgId,
    });

    const listRes = await portalRouter.request("/certificates", {
      headers: LOCAL_ORIGIN,
    });
    expect(listRes.status).toBe(200);
    const listBody = await listRes.json();
    const listedJobIds = listBody.data.map(
      (row: { jobId: string }) => row.jobId,
    );
    expect(listedJobIds).toContain("CAL-A-1");
    expect(listedJobIds).not.toContain("CAL-B-1");

    const detailRes = await portalRouter.request(`/certificates/${certAId}`, {
      headers: LOCAL_ORIGIN,
    });
    expect(detailRes.status).toBe(200);

    const detailBRes = await portalRouter.request(`/certificates/${certBId}`, {
      headers: LOCAL_ORIGIN,
    });
    expect(detailBRes.status).not.toBe(403);
    expect(detailBRes.status).toBe(404);

    const downloadRes = await portalRouter.request(
      `/certificates/${certAId}/download`,
      { headers: LOCAL_ORIGIN },
    );
    expect(downloadRes.status).not.toBe(403);
    expect(downloadRes.status).toBe(400);

    const standardRes = await portalRouter.request(
      `/certificates/${certAId}/reference-standards/1/certificate/download`,
      { headers: LOCAL_ORIGIN },
    );
    expect(standardRes.status).not.toBe(403);
    expect(standardRes.status).toBe(404);
  });
});
