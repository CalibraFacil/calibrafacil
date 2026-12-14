import { beforeEach, describe, expect, it } from "vitest";
import { portalRouter } from "./portal";
import { db } from "@calibra-facil/db";
import { asset, assetAuditLog, assetType } from "@calibra-facil/db/schema";
import { eq, sql } from "drizzle-orm";
import {
  loginAsPortal,
  logoutPortal,
} from "../../../../test/integration/setup";
import { truncateAll } from "../../../../test/integration/db";
import {
  seedPortalContext,
  seedPortalCustomer,
} from "../../../../test/integration/seed";
import { withStatusRepair } from "../../../../test/integration/state-fixtures";

const LOCAL_ORIGIN = { origin: "http://localhost" };
const JSON_HEADERS = { ...LOCAL_ORIGIN, "content-type": "application/json" };

async function ensureAssetType(): Promise<number> {
  const [row] = await db
    .insert(assetType)
    .values({
      name: "Balança Digital",
      slug: "balanca-digital",
      definition: [],
    })
    .returning({ id: assetType.id });
  if (!row) throw new Error("ensureAssetType: insert failed");
  return row.id;
}

async function seedAsset(params: {
  labUnitId: number;
  customerId: number;
  assetTypeId: number;
  tag: string;
  lastCalibrationDate?: Date;
  nextCalibrationDate?: Date;
  metrologyRegime?: "INDUSTRIAL" | "LEGAL" | "UNKNOWN";
}): Promise<number> {
  const [row] = await withStatusRepair((tx) =>
    tx
      .insert(asset)
      .values({
        unitId: params.labUnitId,
        customerId: params.customerId,
        labOrganizationId: sql`(select "lab_organization_id" from "customer" where "id" = ${params.customerId})`,
        assetTypeId: params.assetTypeId,
        name: `Ativo ${params.tag}`,
        serialNumber: `SN-${params.tag}`,
        tag: params.tag,
        status: "ACTIVE",
        lastCalibrationDate: params.lastCalibrationDate ?? null,
        nextCalibrationDate: params.nextCalibrationDate ?? null,
        metrologyRegime: params.metrologyRegime ?? "INDUSTRIAL",
      })
      .returning({ id: asset.id }),
  );
  if (!row) throw new Error("seedAsset: insert failed");
  return row.id;
}

function put(assetId: number | string, body: unknown) {
  return portalRouter.request(`/assets/${assetId}/interval`, {
    method: "PUT",
    headers: JSON_HEADERS,
    body: JSON.stringify(body),
  });
}

describe("PUT /api/portal/assets/:id/interval — real DB + real portal middleware", () => {
  beforeEach(async () => {
    await truncateAll();
  });

  it("REQ-ACCESS-INT-001: customer sets their own interval → 200 + persisted", async () => {
    const assetTypeId = await ensureAssetType();
    const ctx = await seedPortalContext({
      labOrgId: "lab-1",
      clientOrgId: "client-a",
      portalUserId: "user-a",
      customerName: "Customer A",
    });
    const assetId = await seedAsset({
      labUnitId: ctx.labUnitId,
      customerId: ctx.customerId,
      assetTypeId,
      tag: "EQ-A1",
      lastCalibrationDate: new Date(Date.UTC(2026, 0, 15)),
    });

    loginAsPortal({
      userId: ctx.portalUserId,
      organizationId: ctx.clientOrgId,
    });
    const res = await put(assetId, {
      intervalMonths: 12,
      rationale: "Histórico estável; mantido em 12 meses.",
    });

    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.calibrationIntervalMonths).toBe(12);
    expect(body.intervalSetBy).toBe("customer_confirmed");

    const [row] = await db
      .select()
      .from(asset)
      .where(eq(asset.id, assetId))
      .limit(1);
    expect(row?.calibrationIntervalMonths).toBe(12);
    expect(row?.intervalSetBy).toBe("customer_confirmed");
    expect(row?.intervalSetByUserId).toBe(ctx.portalUserId);
    expect(row?.intervalRationale).toBe(
      "Histórico estável; mantido em 12 meses.",
    );
    expect(row?.nextCalibrationDate?.toISOString()).toBe(
      "2027-01-15T00:00:00.000Z",
    );
  });

  it("keeps a grandfathered next date when the asset has no last-calibration date", async () => {
    const assetTypeId = await ensureAssetType();
    const ctx = await seedPortalContext({
      labOrgId: "lab-1",
      clientOrgId: "client-a",
      portalUserId: "user-a",
      customerName: "Customer A",
    });
    const grandfathered = new Date(Date.UTC(2026, 9, 1));
    const assetId = await seedAsset({
      labUnitId: ctx.labUnitId,
      customerId: ctx.customerId,
      assetTypeId,
      tag: "EQ-GRANDFATHER",
      nextCalibrationDate: grandfathered,
    });

    loginAsPortal({
      userId: ctx.portalUserId,
      organizationId: ctx.clientOrgId,
    });
    const res = await put(assetId, {
      intervalMonths: 12,
      rationale: "Primeira definição de periodicidade.",
    });

    expect(res.status).toBe(200);
    const [row] = await db
      .select()
      .from(asset)
      .where(eq(asset.id, assetId))
      .limit(1);
    expect(row?.calibrationIntervalMonths).toBe(12);
    expect(row?.nextCalibrationDate?.toISOString()).toBe(
      grandfathered.toISOString(),
    );
  });

  it("REQ-ENGINE-APPLY-001: source=engine → interval_set_by=engine_applied", async () => {
    const assetTypeId = await ensureAssetType();
    const ctx = await seedPortalContext({
      labOrgId: "lab-1",
      clientOrgId: "client-a",
      portalUserId: "user-a",
      customerName: "Customer A",
    });
    const assetId = await seedAsset({
      labUnitId: ctx.labUnitId,
      customerId: ctx.customerId,
      assetTypeId,
      tag: "EQ-ENG",
    });

    loginAsPortal({
      userId: ctx.portalUserId,
      organizationId: ctx.clientOrgId,
    });
    const res = await put(assetId, {
      intervalMonths: 18,
      rationale: "Sugestão do motor aplicada.",
      source: "engine",
    });

    expect(res.status).toBe(200);
    expect((await res.json()).intervalSetBy).toBe("engine_applied");
    const [row] = await db
      .select()
      .from(asset)
      .where(eq(asset.id, assetId))
      .limit(1);
    expect(row?.intervalSetBy).toBe("engine_applied");
  });

  it("REQ-ACCESS-INT-004: writes an asset_audit_log row with the rationale", async () => {
    const assetTypeId = await ensureAssetType();
    const ctx = await seedPortalContext({
      labOrgId: "lab-1",
      clientOrgId: "client-a",
      portalUserId: "user-a",
      customerName: "Customer A",
    });
    const assetId = await seedAsset({
      labUnitId: ctx.labUnitId,
      customerId: ctx.customerId,
      assetTypeId,
      tag: "EQ-A1",
    });

    loginAsPortal({
      userId: ctx.portalUserId,
      organizationId: ctx.clientOrgId,
    });
    await put(assetId, {
      intervalMonths: 6,
      rationale: "Encurtado: instrumento sensível.",
    });

    const logs = await db
      .select()
      .from(assetAuditLog)
      .where(eq(assetAuditLog.assetId, assetId));
    expect(logs).toHaveLength(1);
    expect(logs[0]?.action).toBe("interval_change");
    expect(logs[0]?.reason).toBe("Encurtado: instrumento sensível.");
    expect(logs[0]?.performedBy).toBe(ctx.portalUserId);
  });

  it("REQ-ACCESS-INT-006: unauthenticated → 401", async () => {
    logoutPortal();
    const res = await put(1, { intervalMonths: 12, rationale: "x" });
    expect(res.status).toBe(401);
  });

  it("REQ-ACCESS-INT-002: another tenant's asset → 404 and is not mutated", async () => {
    const assetTypeId = await ensureAssetType();
    const ctxA = await seedPortalContext({
      labOrgId: "lab-1",
      clientOrgId: "client-a",
      portalUserId: "user-a",
      customerName: "Customer A",
    });
    const customerBId = await seedPortalCustomer({
      labOrgId: ctxA.labOrgId,
      clientOrgId: "client-b",
      portalUserId: "user-b",
      customerName: "Customer B",
    });
    const bAssetId = await seedAsset({
      labUnitId: ctxA.labUnitId,
      customerId: customerBId,
      assetTypeId,
      tag: "EQ-B1",
    });

    loginAsPortal({
      userId: ctxA.portalUserId,
      organizationId: ctxA.clientOrgId,
    });
    const res = await put(bAssetId, {
      intervalMonths: 24,
      rationale: "tentativa",
    });

    expect(res.status).toBe(404);
    const [row] = await db
      .select()
      .from(asset)
      .where(eq(asset.id, bAssetId))
      .limit(1);
    expect(row?.calibrationIntervalMonths).toBeNull();
  });

  it("REQ-MLR-040: legal-metrology asset → 200 and the interval is set", async () => {
    const assetTypeId = await ensureAssetType();
    const ctx = await seedPortalContext({
      labOrgId: "lab-1",
      clientOrgId: "client-a",
      portalUserId: "user-a",
      customerName: "Customer A",
    });
    const assetId = await seedAsset({
      labUnitId: ctx.labUnitId,
      customerId: ctx.customerId,
      assetTypeId,
      tag: "EQ-LM",
      metrologyRegime: "LEGAL",
    });

    loginAsPortal({
      userId: ctx.portalUserId,
      organizationId: ctx.clientOrgId,
    });
    const res = await put(assetId, {
      intervalMonths: 24,
      rationale: "estender",
    });

    expect(res.status).toBe(200);
    const [row] = await db
      .select()
      .from(asset)
      .where(eq(asset.id, assetId))
      .limit(1);
    expect(row?.calibrationIntervalMonths).toBe(24);
  });

  it("REQ-POLISH-003: portal interval write on a LEGAL asset leaves both Track-2 columns byte-unchanged", async () => {
    const assetTypeId = await ensureAssetType();
    const ctx = await seedPortalContext({
      labOrgId: "lab-1",
      clientOrgId: "client-a",
      portalUserId: "user-a",
      customerName: "Customer A",
    });
    const assetId = await seedAsset({
      labUnitId: ctx.labUnitId,
      customerId: ctx.customerId,
      assetTypeId,
      tag: "EQ-LM2",
      lastCalibrationDate: new Date(Date.UTC(2026, 0, 15)),
      metrologyRegime: "LEGAL",
    });

    const seededRegulatedInterval = {
      kind: "fixed_months",
      valueMonths: 24,
      anchor: "last_verification",
      regulationReference: "Portaria Inmetro nº 124/2022",
      operationalizedByDelegate: false,
    };
    await db
      .update(asset)
      .set({
        metrologyRegime: "LEGAL",
        regulatedInterval: seededRegulatedInterval,
        nextLegalVerificationDate: new Date("2027-03-10T00:00:00.000Z"),
        calibrationIntervalMonths: 12,
        intervalSetBy: "customer_confirmed",
      })
      .where(eq(asset.id, assetId));

    const [before] = await db
      .select()
      .from(asset)
      .where(eq(asset.id, assetId))
      .limit(1);
    expect(before?.calibrationIntervalMonths).toBe(12);
    expect(before?.regulatedInterval).toEqual(seededRegulatedInterval);
    expect(before?.nextLegalVerificationDate).toBeInstanceOf(Date);

    loginAsPortal({
      userId: ctx.portalUserId,
      organizationId: ctx.clientOrgId,
    });
    const res = await put(assetId, {
      intervalMonths: 36,
      rationale: "estender por histórico estável",
    });
    expect(res.status).toBe(200);

    const [after] = await db
      .select()
      .from(asset)
      .where(eq(asset.id, assetId))
      .limit(1);

    expect(after?.calibrationIntervalMonths).toBe(36);
    expect(after?.calibrationIntervalMonths).not.toBe(
      before?.calibrationIntervalMonths,
    );

    expect(after?.regulatedInterval).toEqual(before?.regulatedInterval);
    expect(after?.nextLegalVerificationDate?.getTime()).toBe(
      before?.nextLegalVerificationDate?.getTime(),
    );
  });

  it("REQ-ACCESS-INT-003: empty rationale → 400", async () => {
    const assetTypeId = await ensureAssetType();
    const ctx = await seedPortalContext({
      labOrgId: "lab-1",
      clientOrgId: "client-a",
      portalUserId: "user-a",
      customerName: "Customer A",
    });
    const assetId = await seedAsset({
      labUnitId: ctx.labUnitId,
      customerId: ctx.customerId,
      assetTypeId,
      tag: "EQ-A1",
    });

    loginAsPortal({
      userId: ctx.portalUserId,
      organizationId: ctx.clientOrgId,
    });
    const res = await put(assetId, { intervalMonths: 12, rationale: "   " });
    expect(res.status).toBe(400);
  });
});
