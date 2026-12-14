import { beforeEach, describe, expect, it, vi } from "vitest";
import { organizationOf } from "../../../../test/integration/organization-of";
import { serviceOrdersRouter } from "./service-orders";
import { withOrg } from "../../../lib/org-context";
import { createCalibrationJob } from "../../jobs/jobs";
import { db } from "@calibra-facil/db";
import {
  asset,
  assetType,
  calibrationJob,
  calibrationMethod,
  customer,
  organization,
  service,
  serviceOrder,
  serviceOrderExecution,
} from "@calibra-facil/db/schema";
import { eq, sql } from "drizzle-orm";
import { loginAs, logout } from "../../../../test/integration/setup";
import { truncateAll } from "../../../../test/integration/db";
import { seedOrg } from "../../../../test/integration/seed";
import { ENGINE_VERSION } from "@calibra-facil/math-engine";
import { withStatusRepair } from "../../../../test/integration/state-fixtures";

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
        status: "ACTIVE",
        metrologyRegime: "INDUSTRIAL",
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
          engine: { version: engineVersion, optionsFingerprint },
        },
        methodEngine: { version: engineVersion, optionsFingerprint },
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
      name: `Service ${params.organizationId}`,
      methodId: params.methodId,
      isActive: true,
    })
    .returning({ id: service.id });
  if (!row) throw new Error("seedService: insert failed");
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
  return { ...org, customerId, assetTypeId, assetId, serviceId };
}

async function seedServiceOrder(params: {
  organizationId: string;
  unitId: number;
  customerId: number;
  assetId: number;
  openedByUserId: string;
  serviceOrderNumber: string;
}): Promise<number> {
  const [row] = await withStatusRepair((tx) =>
    tx
      .insert(serviceOrder)
      .values({
        organizationId: params.organizationId,
        unitId: params.unitId,
        customerId: params.customerId,
        assetId: params.assetId,
        openedByUserId: params.openedByUserId,
        serviceOrderNumber: params.serviceOrderNumber,
        status: "awaiting_calibration",
        claimedDefect: "Fora de calibração",
        intakeCondition: "Recebido",
      })
      .returning({ id: serviceOrder.id }),
  );
  if (!row) throw new Error("seedServiceOrder: insert failed");
  return row.id;
}

async function seedExecution(params: {
  serviceOrderId: number;
  startedByUserId: string;
  calibrationRequiredAfterRepair: boolean;
  finished: boolean;
}): Promise<void> {
  await db.insert(serviceOrderExecution).values({
    organizationId: organizationOf("service_order", params.serviceOrderId),
    serviceOrderId: params.serviceOrderId,
    startedByUserId: params.startedByUserId,
    calibrationRequiredAfterRepair: params.calibrationRequiredAfterRepair,
    result: "repaired",
    finishedAt: params.finished ? new Date("2026-02-01T10:00:00.000Z") : null,
    finishedByUserId: params.finished ? params.startedByUserId : null,
  });
}

describe("DOM-02 — repair OS → calibration link", () => {
  beforeEach(async () => {
    await truncateAll();
  });

  it("REQ-DOM-REP-003: createCalibrationJob persists source_service_order_id for a same-org OS", async () => {
    const orgA = await seedJobFixture({ orgId: "org-a", userId: "user-a" });

    const soId = await seedServiceOrder({
      organizationId: orgA.orgId,
      unitId: orgA.unitId,
      customerId: orgA.customerId,
      assetId: orgA.assetId,
      openedByUserId: orgA.userId,
      serviceOrderNumber: "OS-A-0001",
    });

    const newJob = await withOrg(
      orgA.orgId,
      { userId: orgA.userId, ipAddress: null },
      (ctx) =>
        createCalibrationJob({
          organizationId: orgA.orgId,
          unitId: orgA.unitId,
          createdBy: orgA.userId,
          assetId: orgA.assetId,
          serviceId: orgA.serviceId,
          sourceServiceOrderId: soId,
          executor: ctx.tx,
        }),
    );

    const [persisted] = await db
      .select({ sourceServiceOrderId: calibrationJob.sourceServiceOrderId })
      .from(calibrationJob)
      .where(eq(calibrationJob.id, newJob.id))
      .limit(1);

    expect(persisted?.sourceServiceOrderId).toBe(soId);
  });

  it("REQ-DOM-REP-003: a cross-tenant source OS id is dropped to null (tenancy preserved)", async () => {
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

    const foreignSoId = await seedServiceOrder({
      organizationId: orgB.orgId,
      unitId: orgB.unitId,
      customerId: orgB.customerId,
      assetId: orgB.assetId,
      openedByUserId: orgB.userId,
      serviceOrderNumber: "OS-B-0001",
    });

    const newJob = await withOrg(
      orgA.orgId,
      { userId: orgA.userId, ipAddress: null },
      (ctx) =>
        createCalibrationJob({
          organizationId: orgA.orgId,
          unitId: orgA.unitId,
          createdBy: orgA.userId,
          assetId: orgA.assetId,
          serviceId: orgA.serviceId,
          sourceServiceOrderId: foreignSoId,
          executor: ctx.tx,
        }),
    );

    const [persisted] = await db
      .select({ sourceServiceOrderId: calibrationJob.sourceServiceOrderId })
      .from(calibrationJob)
      .where(eq(calibrationJob.id, newJob.id))
      .limit(1);

    expect(persisted?.sourceServiceOrderId).toBeNull();
  });

  it("REQ-DOM-REP-001: GET /pending-calibration lists only finalized, flagged, not-yet-opened OSs of the caller's org", async () => {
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

    const mkOrderA = (n: string) =>
      seedServiceOrder({
        organizationId: orgA.orgId,
        unitId: orgA.unitId,
        customerId: orgA.customerId,
        assetId: orgA.assetId,
        openedByUserId: orgA.userId,
        serviceOrderNumber: n,
      });

    const pendingSo = await mkOrderA("OS-A-PENDING");
    await seedExecution({
      serviceOrderId: pendingSo,
      startedByUserId: orgA.userId,
      calibrationRequiredAfterRepair: true,
      finished: true,
    });

    const notFinishedSo = await mkOrderA("OS-A-UNFINISHED");
    await seedExecution({
      serviceOrderId: notFinishedSo,
      startedByUserId: orgA.userId,
      calibrationRequiredAfterRepair: true,
      finished: false,
    });

    const noFlagSo = await mkOrderA("OS-A-NOFLAG");
    await seedExecution({
      serviceOrderId: noFlagSo,
      startedByUserId: orgA.userId,
      calibrationRequiredAfterRepair: false,
      finished: true,
    });

    const linkedSo = await mkOrderA("OS-A-LINKED");
    await seedExecution({
      serviceOrderId: linkedSo,
      startedByUserId: orgA.userId,
      calibrationRequiredAfterRepair: true,
      finished: true,
    });
    await withOrg(orgA.orgId, { userId: orgA.userId, ipAddress: null }, (ctx) =>
      createCalibrationJob({
        organizationId: orgA.orgId,
        unitId: orgA.unitId,
        createdBy: orgA.userId,
        assetId: orgA.assetId,
        serviceId: orgA.serviceId,
        sourceServiceOrderId: linkedSo,
        executor: ctx.tx,
      }),
    );

    const foreignSo = await seedServiceOrder({
      organizationId: orgB.orgId,
      unitId: orgB.unitId,
      customerId: orgB.customerId,
      assetId: orgB.assetId,
      openedByUserId: orgB.userId,
      serviceOrderNumber: "OS-B-PENDING",
    });
    await seedExecution({
      serviceOrderId: foreignSo,
      startedByUserId: orgB.userId,
      calibrationRequiredAfterRepair: true,
      finished: true,
    });

    loginAs({ userId: orgA.userId, organizationId: orgA.orgId });
    const res = await serviceOrdersRouter.request("/pending-calibration", {
      headers: JSON_HEADERS,
    });

    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.total).toBe(1);
    expect(body.data).toHaveLength(1);
    expect(body.data[0].id).toBe(pendingSo);
    expect(body.data[0].serviceOrderNumber).toBe("OS-A-PENDING");
    expect(body.data[0].customerId).toBe(orgA.customerId);
    expect(body.data[0].assetId).toBe(orgA.assetId);

    logout();
  });
  it("GET /:id returns the calibrations the OS opened, and only its own", async () => {
    const orgA = await seedJobFixture({ orgId: "org-a", userId: "user-a" });
    const soId = await seedServiceOrder({
      organizationId: orgA.orgId,
      unitId: orgA.unitId,
      customerId: orgA.customerId,
      assetId: orgA.assetId,
      openedByUserId: orgA.userId,
      serviceOrderNumber: "OS-A-JOBS",
    });
    const otherSo = await seedServiceOrder({
      organizationId: orgA.orgId,
      unitId: orgA.unitId,
      customerId: orgA.customerId,
      assetId: orgA.assetId,
      openedByUserId: orgA.userId,
      serviceOrderNumber: "OS-A-OTHER",
    });
    const open = (sourceServiceOrderId: number) =>
      withOrg(orgA.orgId, { userId: orgA.userId, ipAddress: null }, (ctx) =>
        createCalibrationJob({
          organizationId: orgA.orgId,
          unitId: orgA.unitId,
          createdBy: orgA.userId,
          assetId: orgA.assetId,
          serviceId: orgA.serviceId,
          sourceServiceOrderId,
          executor: ctx.tx,
        }),
      );
    const linked = await open(soId);
    await open(otherSo);

    loginAs({ userId: orgA.userId, organizationId: orgA.orgId });
    const res = await serviceOrdersRouter.request(`/${soId}`, {
      headers: JSON_HEADERS,
    });

    expect(res.status).toBe(200);
    const body: {
      data: {
        calibrations: Array<{
          id: number;
          publicId: string;
          jobId: string;
          status: string;
        }>;
        assetTakesModelApproval: boolean;
        assetModelApproval: string | null;
      };
    } = await res.json();
    expect(body.data.calibrations.map((job) => job.id)).toEqual([linked.id]);
    expect(body.data.calibrations[0]?.jobId).toBe(linked.jobId);
    expect(body.data.calibrations[0]?.publicId).toBe(linked.publicId);
    expect(body.data.assetTakesModelApproval).toBe(false);
    expect(body.data.assetModelApproval).toBeNull();

    logout();
  });
});
