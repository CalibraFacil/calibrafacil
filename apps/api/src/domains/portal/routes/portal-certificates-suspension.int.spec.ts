import { minimalMethodSnapshot } from "../../../../test/integration/executable-method";
import { beforeEach, describe, expect, it } from "vitest";
import { insertJobs } from "../../../../test/integration/job-fixtures";
import { eq, sql } from "drizzle-orm";
import { portalRouter } from "./portal";
import { db } from "@calibra-facil/db";
import {
  asset,
  assetType,
  customerPortalAccess,
  organization,
} from "@calibra-facil/db/schema";
import { loginAsPortal } from "../../../../test/integration/setup";
import { truncateAll } from "../../../../test/integration/db";
import {
  seedPortalContext,
  seedPortalCustomer,
  seedService,
} from "../../../../test/integration/seed";
import { withStatusRepair } from "../../../../test/integration/state-fixtures";
import {
  loginAsPortalUser,
  seedAccessFor,
} from "../../../../test/integration/portal-world";
import { seedUser } from "../../../../test/integration/identity-fixtures";
import { revokePortalAccess } from "../../customers/portal-access-admin";

const LOCAL_ORIGIN = { origin: "http://localhost" };

async function revokeAsTheLab(params: {
  labOrgId: string;
  customerId: number;
  accessId: number;
}) {
  const staff = await seedUser(`staff-${params.accessId}`);
  await revokePortalAccess({
    labOrganizationId: params.labOrgId,
    target: { customerId: params.customerId },
    accessId: String(params.accessId),
    revokedByUserId: staff.id,
  });
  const [row] = await db
    .select({ status: customerPortalAccess.status })
    .from(customerPortalAccess)
    .where(eq(customerPortalAccess.id, params.accessId));
  expect(row?.status).toBe("revoked");
}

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
    methodSnapshot: { ...minimalMethodSnapshot(), accreditedScope: false },
    status: "APPROVED",
    createdBy: params.createdBy,
    performedAt: now,
    approvedAt: now,
  });
  if (!row) throw new Error("seedApprovedCertificate: insert failed");
  return row.id;
}

describe("portalRouter certificate routes — portal access gate (SEC-05)", () => {
  beforeEach(async () => {
    await truncateAll();
  });

  it("REQ-SEC-PORT-001: a portal user whose only access was revoked is rejected (403) on all 4 certificate routes", async () => {
    const ctx = await seedPortalContext({
      labOrgId: "portal-lab-1",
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
    await revokeAsTheLab({
      labOrgId: ctx.labOrgId,
      customerId: ctx.customerId,
      accessId: ctx.accessId,
    });

    loginAsPortalUser(ctx.portalUserId, ctx.accessId);

    const paths = [
      "/certificates",
      `/certificates/${certId}`,
      `/certificates/${certId}/download`,
      `/certificates/${certId}/reference-standards/1/certificate/download`,
    ];

    for (const path of paths) {
      const res = await portalRouter.request(path, { headers: LOCAL_ORIGIN });
      expect(res.status, `revoked access must be blocked on ${path}`).toBe(403);
      expect(
        (await res.json()).code,
        `403 on ${path} must come from the portal access gate`,
      ).toBe("portal_access_required");
    }
  });

  it("REQ-SEC-PORT-003: a suspended or deleted laboratory's portal refuses its customers (403) and lists no access", async () => {
    const ctx = await seedPortalContext({
      labOrgId: "portal-lab-1",
      portalUserId: "portal-user-a",
      customerName: "Customer A",
    });
    await seedAccessFor({
      portalUserId: ctx.portalUserId,
      labOrganizationId: ctx.labOrgId,
      customerId: ctx.customerId,
    });
    loginAsPortalUser(ctx.portalUserId);

    const open = await portalRouter.request("/certificates", {
      headers: LOCAL_ORIGIN,
    });
    expect(open.status).toBe(200);

    const closings: Array<Partial<typeof organization.$inferInsert>> = [
      { status: "SUSPENDED", deletedAt: null },
      { status: "SUSPENDED", deletedAt: new Date("2026-01-03T00:00:00.000Z") },
    ];
    for (const closing of closings) {
      await withStatusRepair((tx) =>
        tx
          .update(organization)
          .set(closing)
          .where(eq(organization.id, ctx.labOrgId)),
      );
      for (const path of ["/certificates", "/overview", "/assets"]) {
        const res = await portalRouter.request(path, { headers: LOCAL_ORIGIN });
        expect(res.status, `${closing.status} lab must close ${path}`).toBe(
          403,
        );
        expect((await res.json()).code).toBe("portal_access_required");
      }
      const accesses = await portalRouter.request("/accesses", {
        headers: LOCAL_ORIGIN,
      });
      expect(accesses.status).toBe(200);
      expect(await accesses.json()).toEqual([]);
    }
  });

  it("REQ-SEC-PORT-001: a revoked access never leaves its customer's certificates reachable through the person's other access", async () => {
    const ctx = await seedPortalContext({
      labOrgId: "portal-lab-1",
      portalUserId: "portal-user-a",
      customerName: "Customer A",
    });
    const customerCId = await seedPortalCustomer({
      labOrgId: ctx.labOrgId,
      portalUserId: "portal-user-c",
      customerName: "Customer C",
    });
    const assetTypeId = await seedAssetType();
    const serviceId = await seedService({
      organizationId: ctx.labOrgId,
      unitId: ctx.labUnitId,
      name: "Calibração",
    });
    const revokedCertId = await seedApprovedCertificate({
      labOrgId: ctx.labOrgId,
      labUnitId: ctx.labUnitId,
      customerId: ctx.customerId,
      assetId: await seedAsset({
        labUnitId: ctx.labUnitId,
        customerId: ctx.customerId,
        assetTypeId,
        tag: "EQ-A1",
      }),
      serviceId,
      createdBy: ctx.portalUserId,
      jobId: "CAL-REVOKED-1",
    });
    await seedApprovedCertificate({
      labOrgId: ctx.labOrgId,
      labUnitId: ctx.labUnitId,
      customerId: customerCId,
      assetId: await seedAsset({
        labUnitId: ctx.labUnitId,
        customerId: customerCId,
        assetTypeId,
        tag: "EQ-C1",
      }),
      serviceId,
      createdBy: ctx.portalUserId,
      jobId: "CAL-KEPT-1",
    });
    await seedAccessFor({
      portalUserId: ctx.portalUserId,
      labOrganizationId: ctx.labOrgId,
      customerId: customerCId,
    });
    await revokeAsTheLab({
      labOrgId: ctx.labOrgId,
      customerId: ctx.customerId,
      accessId: ctx.accessId,
    });

    loginAsPortalUser(ctx.portalUserId, ctx.accessId);

    const listRes = await portalRouter.request("/certificates", {
      headers: LOCAL_ORIGIN,
    });
    expect(listRes.status).toBe(200);
    const listedJobIds = (await listRes.json()).data.map(
      (row: { jobId: string }) => row.jobId,
    );
    expect(listedJobIds).toEqual(["CAL-KEPT-1"]);

    for (const path of [
      `/certificates/${revokedCertId}`,
      `/certificates/${revokedCertId}/download`,
      `/certificates/CAL-REVOKED-1`,
    ]) {
      const res = await portalRouter.request(path, { headers: LOCAL_ORIGIN });
      expect(res.status, path).toBe(404);
    }
  });

  it("REQ-SEC-PORT-002: ACTIVE client org still served on all 4 routes, tenant scope intact", async () => {
    const ctx = await seedPortalContext({
      labOrgId: "portal-lab-1",
      portalUserId: "portal-user-a",
      customerName: "Customer A",
    });
    const customerBId = await seedPortalCustomer({
      labOrgId: ctx.labOrgId,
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
      accessId: ctx.accessId,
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
