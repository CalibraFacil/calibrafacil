import { beforeEach, describe, expect, it } from "vitest";
import { accreditedScopeRouter } from "./accredited-scope";
import { db } from "@calibra-facil/db";
import {
  accreditedScopeLine,
  accreditedScopeLineAuditLog,
  assetType,
  calibrationMethod,
  laboratoryAccreditation,
} from "@calibra-facil/db/schema";
import { and, eq } from "drizzle-orm";
import { withStatusRepair } from "../../../../test/integration/state-fixtures";
import { loginAs, logout } from "../../../../test/integration/setup";
import { truncateAll } from "../../../../test/integration/db";
import { seedPublishedMethodVersion } from "../../../../test/integration/laboratory-validation";
import { grantUnitAdmin, seedOrg } from "../../../../test/integration/seed";

const JSON_HEADERS = { "content-type": "application/json" };

const validLine = {
  quantityKind: "mass",
  rangeMin: 0,
  rangeMax: 500,
  rangeUnit: "g",
  cmcType: "fixed",
  cmcA: 0.01,
  cmcUnit: "g",
};

async function seedScopeLine(params: {
  organizationId: string;
  unitId: number;
  cmcA?: number;
  updatedBy: string;
}): Promise<number> {
  const [row] = await db
    .insert(accreditedScopeLine)
    .values({
      organizationId: params.organizationId,
      unitId: params.unitId,
      quantityKind: "mass",
      rangeMin: 0,
      rangeMax: 500,
      rangeUnit: "g",
      cmcType: "fixed",
      cmcA: params.cmcA ?? 0.01,
      cmcUnit: "g",
      updatedBy: params.updatedBy,
    })
    .returning({ id: accreditedScopeLine.id });

  if (!row) throw new Error("seedScopeLine: insert failed");
  return row.id;
}

describe("accreditedScopeRouter — real DB + real middleware", () => {
  beforeEach(async () => {
    await truncateAll();
  });

  it("REQ-CMC-001: GET / returns only the authenticated org's lines (tenant isolation)", async () => {
    const orgA = await seedOrg({ orgId: "org-a", role: "admin" });
    const orgB = await seedOrg({ orgId: "org-b", role: "admin" });

    await seedScopeLine({
      organizationId: orgA.orgId,
      unitId: orgA.unitId,
      cmcA: 0.01,
      updatedBy: orgA.userId,
    });
    await seedScopeLine({
      organizationId: orgB.orgId,
      unitId: orgA.unitId,
      cmcA: 99.9,
      updatedBy: orgB.userId,
    });

    loginAs({ userId: orgA.userId, organizationId: orgA.orgId });
    const res = await accreditedScopeRouter.request("/", {
      headers: { ...JSON_HEADERS, "x-active-unit-id": String(orgA.unitId) },
    });

    expect(res.status).toBe(200);
    const body = await res.json();
    expect(Array.isArray(body.lines)).toBe(true);
    expect(body.lines).toHaveLength(1);
    const cmcAs = body.lines.map((l: { cmcA: number }) => l.cmcA);
    expect(cmcAs).toContain(0.01);
    expect(cmcAs).not.toContain(99.9);
  });

  it("REQ-CMC-002: PUT / as role=member -> 403 and persists nothing", async () => {
    const org = await seedOrg({ orgId: "org-a", role: "member" });

    loginAs({ userId: org.userId, organizationId: org.orgId });
    const res = await accreditedScopeRouter.request("/", {
      method: "PUT",
      headers: { ...JSON_HEADERS, "x-active-unit-id": String(org.unitId) },
      body: JSON.stringify(validLine),
    });

    expect(res.status).toBe(403);
    const rows = await db
      .select()
      .from(accreditedScopeLine)
      .where(eq(accreditedScopeLine.organizationId, org.orgId));
    expect(rows).toHaveLength(0);
  });

  it("REQ-CMC-002: PUT / as role=admin -> 200, persists and writes the audit row", async () => {
    const org = await seedOrg({ orgId: "org-a", role: "admin" });

    loginAs({ userId: org.userId, organizationId: org.orgId });
    const res = await accreditedScopeRouter.request("/", {
      method: "PUT",
      headers: { ...JSON_HEADERS, "x-active-unit-id": String(org.unitId) },
      body: JSON.stringify(validLine),
    });

    expect(res.status).toBe(200);
    const created = await res.json();
    expect(created.data.organizationId).toBe(org.orgId);
    expect(created.data.unitId).toBe(org.unitId);
    expect(created.data.coverageFactor).toBe(2);

    const rows = await db
      .select()
      .from(accreditedScopeLine)
      .where(
        and(
          eq(accreditedScopeLine.organizationId, org.orgId),
          eq(accreditedScopeLine.unitId, org.unitId),
        ),
      );
    expect(rows).toHaveLength(1);
    expect(rows[0]?.cmcA).toBe(0.01);
    expect(rows[0]?.updatedBy).toBe(org.userId);

    const audit = await db
      .select()
      .from(accreditedScopeLineAuditLog)
      .where(eq(accreditedScopeLineAuditLog.organizationId, org.orgId));
    expect(audit).toHaveLength(1);
    expect(audit[0]?.action).toBe("create");
    expect(audit[0]?.performedBy).toBe(org.userId);
  });

  it("REQ-CMC-002: PUT / with id updates the line and records a field-level diff", async () => {
    const org = await seedOrg({ orgId: "org-a", role: "admin" });
    const lineId = await seedScopeLine({
      organizationId: org.orgId,
      unitId: org.unitId,
      cmcA: 0.01,
      updatedBy: org.userId,
    });

    loginAs({ userId: org.userId, organizationId: org.orgId });
    const res = await accreditedScopeRouter.request("/", {
      method: "PUT",
      headers: { ...JSON_HEADERS, "x-active-unit-id": String(org.unitId) },
      body: JSON.stringify({ ...validLine, id: lineId, cmcA: 0.02 }),
    });

    expect(res.status).toBe(200);
    const [row] = await db
      .select()
      .from(accreditedScopeLine)
      .where(eq(accreditedScopeLine.id, lineId));
    expect(row?.cmcA).toBe(0.02);

    const audit = await db
      .select()
      .from(accreditedScopeLineAuditLog)
      .where(eq(accreditedScopeLineAuditLog.scopeLineId, lineId));
    expect(audit).toHaveLength(1);
    expect(audit[0]?.action).toBe("update");
    expect(audit[0]?.changes).toMatchObject({
      cmcA: { old: 0.01, new: 0.02 },
    });
  });

  it("REQ-CMC-003: unauthenticated GET and PUT -> 401", async () => {
    logout();
    const getRes = await accreditedScopeRouter.request("/", {
      headers: JSON_HEADERS,
    });
    expect(getRes.status).toBe(401);

    const putRes = await accreditedScopeRouter.request("/", {
      method: "PUT",
      headers: JSON_HEADERS,
      body: JSON.stringify(validLine),
    });
    expect(putRes.status).toBe(401);
  });

  it("REQ-CMC-004: PUT / with a unit that mismatches the grandeza -> 400", async () => {
    const org = await seedOrg({ orgId: "org-a", role: "admin" });

    loginAs({ userId: org.userId, organizationId: org.orgId });
    const res = await accreditedScopeRouter.request("/", {
      method: "PUT",
      headers: { ...JSON_HEADERS, "x-active-unit-id": String(org.unitId) },
      body: JSON.stringify({ ...validLine, rangeUnit: "°C" }),
    });

    expect(res.status).toBe(400);
    const rows = await db
      .select()
      .from(accreditedScopeLine)
      .where(eq(accreditedScopeLine.organizationId, org.orgId));
    expect(rows).toHaveLength(0);
  });

  it("REQ-CMC-005: DELETE /:id removes the line and leaves the audit row", async () => {
    const org = await seedOrg({ orgId: "org-a", role: "admin" });
    const lineId = await seedScopeLine({
      organizationId: org.orgId,
      unitId: org.unitId,
      updatedBy: org.userId,
    });

    loginAs({ userId: org.userId, organizationId: org.orgId });
    const res = await accreditedScopeRouter.request(`/${lineId}`, {
      method: "DELETE",
      headers: { ...JSON_HEADERS, "x-active-unit-id": String(org.unitId) },
    });

    expect(res.status).toBe(200);
    const rows = await db
      .select()
      .from(accreditedScopeLine)
      .where(eq(accreditedScopeLine.id, lineId));
    expect(rows).toHaveLength(0);

    const audit = await db
      .select()
      .from(accreditedScopeLineAuditLog)
      .where(eq(accreditedScopeLineAuditLog.scopeLineId, lineId));
    expect(audit).toHaveLength(1);
    expect(audit[0]?.action).toBe("delete");
  });

  async function seedMethod(params: {
    organizationId: string;
    userId: string;
    name: string;
    version: number;
    parentId?: number | null;
  }): Promise<number> {
    const [row] = await withStatusRepair((tx) =>
      tx
        .insert(calibrationMethod)
        .values({
          organizationId: params.organizationId,
          name: params.name,
          version: params.version,
          parentId: params.parentId ?? null,
          status: "DRAFT",
          dataFields: [],
          createdBy: params.userId,
        })
        .returning({ id: calibrationMethod.id }),
    );
    if (!row) throw new Error("seedMethod: insert failed");
    return row.id;
  }

  async function seedType(slug: string): Promise<number> {
    const [row] = await db
      .insert(assetType)
      .values({ name: `Tipo ${slug}`, slug, definition: [] })
      .returning({ id: assetType.id });
    if (!row) throw new Error("seedType: insert failed");
    return row.id;
  }

  async function getScope(org: {
    userId: string;
    orgId: string;
    unitId: number;
  }) {
    loginAs({ userId: org.userId, organizationId: org.orgId });
    const res = await accreditedScopeRouter.request("/", {
      headers: { ...JSON_HEADERS, "x-active-unit-id": String(org.unitId) },
    });
    expect(res.status).toBe(200);
    return res.json();
  }

  async function putLine(
    org: { userId: string; orgId: string; unitId: number },
    body: Record<string, unknown>,
  ) {
    loginAs({ userId: org.userId, organizationId: org.orgId });
    return accreditedScopeRouter.request("/", {
      method: "PUT",
      headers: { ...JSON_HEADERS, "x-active-unit-id": String(org.unitId) },
      body: JSON.stringify(body),
    });
  }

  it("GET / offers the instrument types and this laboratory's methods, one per lineage, named by the latest version", async () => {
    const org = await seedOrg({ orgId: "org-a", role: "admin" });
    const other = await seedOrg({ orgId: "org-b", userId: "u-b" });
    const typeId = await seedType("balanca-escopo");
    const v1 = await seedMethod({
      organizationId: org.orgId,
      userId: org.userId,
      name: "Balanças",
      version: 1,
    });
    await seedMethod({
      organizationId: org.orgId,
      userId: org.userId,
      name: "Balanças",
      version: 2,
      parentId: v1,
    });
    await seedMethod({
      organizationId: other.orgId,
      userId: other.userId,
      name: "Outro laboratório",
      version: 1,
    });

    const body = await getScope(org);

    expect(body.assetTypes).toContainEqual({
      id: typeId,
      name: "Tipo balanca-escopo",
      slug: "balanca-escopo",
    });
    expect(body.methods).toEqual([
      { rootId: v1, name: "Balanças", version: 2 },
    ]);
    expect(body).not.toHaveProperty("enforcementMode");
  });

  it("PUT / stores an instrument type and methods by lineage: a newer version is saved as its first", async () => {
    const org = await seedOrg({ orgId: "org-a", role: "admin" });
    const typeId = await seedType("balanca-linha");
    const v1 = await seedMethod({
      organizationId: org.orgId,
      userId: org.userId,
      name: "Balanças",
      version: 1,
    });
    const { id: v2 } = await seedPublishedMethodVersion({
      organizationId: org.orgId,
      createdBy: org.userId,
      name: "Balanças",
      version: 2,
      parentId: v1,
    });

    const res = await putLine(org, {
      ...validLine,
      assetTypeId: typeId,
      methodRootIds: [v2, v1],
    });

    expect(res.status).toBe(200);
    const [row] = await db
      .select()
      .from(accreditedScopeLine)
      .where(eq(accreditedScopeLine.organizationId, org.orgId));
    expect(row?.assetTypeId).toBe(typeId);
    expect(row?.methodRootIds).toEqual([v1]);
  });

  it("[HIGH RISK] PUT / refuses a method whose published version has no recorded laboratory validation, and says where to record it (ISO/IEC 17025 7.2.2.1)", async () => {
    const org = await seedOrg({ orgId: "org-a", role: "admin" });
    const unvalidated = await seedPublishedMethodVersion({
      organizationId: org.orgId,
      createdBy: org.userId,
      name: "Balanças",
      validated: false,
    });
    const draftOnly = await seedMethod({
      organizationId: org.orgId,
      userId: org.userId,
      name: "Paquímetros",
      version: 1,
    });

    const res = await putLine(org, {
      ...validLine,
      methodRootIds: [unvalidated.id, draftOnly],
    });

    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.code).toBe("scope_line_method_not_validated");
    expect(body.error).toContain("Balanças (versão 1)");
    expect(body.error).toContain("Paquímetros (versão 1)");
    expect(body.error).toContain("Registro de validação");
    const rows = await db
      .select()
      .from(accreditedScopeLine)
      .where(eq(accreditedScopeLine.organizationId, org.orgId));
    expect(rows).toHaveLength(0);
  });

  it("PUT / refuses another laboratory's method and an unknown instrument type", async () => {
    const org = await seedOrg({ orgId: "org-a", role: "admin" });
    const other = await seedOrg({ orgId: "org-b", userId: "u-b" });
    const foreign = await seedMethod({
      organizationId: other.orgId,
      userId: other.userId,
      name: "Alheio",
      version: 1,
    });

    const byMethod = await putLine(org, {
      ...validLine,
      methodRootIds: [foreign],
    });
    expect(byMethod.status).toBe(400);

    const byType = await putLine(org, { ...validLine, assetTypeId: 999_999 });
    expect(byType.status).toBe(400);

    const rows = await db
      .select()
      .from(accreditedScopeLine)
      .where(eq(accreditedScopeLine.organizationId, org.orgId));
    expect(rows).toHaveLength(0);
  });

  it("there is no enforcement mode to switch off any more", async () => {
    const org = await seedOrg({ orgId: "org-a", role: "admin" });
    loginAs({ userId: org.userId, organizationId: org.orgId });
    const res = await accreditedScopeRouter.request("/enforcement", {
      method: "PUT",
      headers: JSON_HEADERS,
      body: JSON.stringify({ mode: "warn" }),
    });
    expect(res.status).toBe(404);
  });

  it("REQ-CMC-006: unit_admin keeps unit-scoped access (PUT / scope line still 200)", async () => {
    const org = await seedOrg({ orgId: "org-a", role: "technician" });
    await grantUnitAdmin(org);

    loginAs({ userId: org.userId, organizationId: org.orgId });
    const res = await accreditedScopeRouter.request("/", {
      method: "PUT",
      headers: { ...JSON_HEADERS, "x-active-unit-id": String(org.unitId) },
      body: JSON.stringify(validLine),
    });

    expect(res.status).toBe(200);
  });

  it("a line takes only an accreditation of its own lab, lists the options, and keeps it on an edit that does not name one", async () => {
    const org = await seedOrg({ orgId: "org-a", role: "admin" });
    const other = await seedOrg({ orgId: "org-b", role: "admin" });
    const [mass, temperature, foreign] = await db
      .insert(laboratoryAccreditation)
      .values([
        {
          organizationId: org.orgId,
          bodyCode: "ema",
          number: "M-245",
          scopeLabel: "Masa",
        },
        {
          organizationId: org.orgId,
          bodyCode: "ema",
          number: "T-171",
          position: 1,
        },
        { organizationId: other.orgId, bodyCode: "ema", number: "V-96" },
      ])
      .returning({ id: laboratoryAccreditation.id });
    if (!mass || !temperature || !foreign) throw new Error("seed failed");
    loginAs({ userId: org.userId, organizationId: org.orgId });
    const headers = {
      ...JSON_HEADERS,
      "x-active-unit-id": String(org.unitId),
    };

    const listed = await accreditedScopeRouter.request("/", { headers });
    expect((await listed.json()).accreditations).toEqual([
      { id: mass.id, label: "EMA M-245 · Masa" },
      { id: temperature.id, label: "EMA T-171" },
    ]);

    const refused = await accreditedScopeRouter.request("/", {
      method: "PUT",
      headers,
      body: JSON.stringify({ ...validLine, accreditationId: foreign.id }),
    });
    expect(refused.status).toBe(400);

    const saved = await accreditedScopeRouter.request("/", {
      method: "PUT",
      headers,
      body: JSON.stringify({ ...validLine, accreditationId: temperature.id }),
    });
    expect(saved.status).toBe(200);
    const line = (await saved.json()).data;
    expect(line.accreditationId).toBe(temperature.id);

    const edited = await accreditedScopeRouter.request("/", {
      method: "PUT",
      headers,
      body: JSON.stringify({ ...validLine, id: line.id, cmcA: 0.02 }),
    });
    expect(edited.status).toBe(200);
    expect((await edited.json()).data.accreditationId).toBe(temperature.id);
  });
});
