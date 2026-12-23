import { beforeEach, describe, expect, it } from "vitest";
import { methodsRouter } from "./methods";
import { db } from "@calibra-facil/db";
import {
  assetType,
  calibrationMethod,
  methodAuditLog,
  user,
  member,
  methodMonteCarloRun,
} from "@calibra-facil/db/schema";
import {
  MethodFormulaSchema,
  MethodInputFieldSchema,
  MethodMeasurementModelSchema,
  type MethodCoverage,
  type MethodFormula,
  type MethodInputField,
  type MethodMeasurementModel,
} from "@calibra-facil/schemas";
import { and, eq } from "drizzle-orm";
import { loginAs, logout } from "../../../../test/integration/setup";
import { truncateAll } from "../../../../test/integration/db";
import { seedOrg } from "../../../../test/integration/seed";
import { withStatusRepair } from "../../../../test/integration/state-fixtures";

const JSON_HEADERS = { "content-type": "application/json" };

const MINIMAL_DATA_FIELDS = MethodInputFieldSchema.array().parse([
  {
    key: "x",
    type: "number",
    label: "Leitura X",
    required: true,
    unit: "mm",
    defaultValue: 0.0,
  },
]);

const POINTS_ROW = { kind: "table_row", tableKey: "pontos" } as const;

const CERTIFIABLE_DATA_FIELDS = MethodInputFieldSchema.array().parse([
  {
    key: "pontos",
    label: "Pontos",
    type: "table",
    tableRole: "calibration_points",
    pointColumn: "nominal",
    columns: [
      {
        key: "nominal",
        label: "Nominal",
        type: "number",
        unit: "g",
        quantityKind: "reference",
      },
      {
        key: "indicacao",
        label: "Indicação",
        type: "number",
        unit: "g",
        quantityKind: "indication",
      },
    ],
  },
]);

const CERTIFIABLE_FORMULAS = MethodFormulaSchema.array().parse([
  {
    outputKey: "erro_indicacao",
    expression: "pontos_indicacao - pontos_nominal",
    unit: "g",
    scope: POINTS_ROW,
    reporting: { role: "primary_result", includeInCertificate: true },
  },
  {
    outputKey: "u_c",
    expression: "0.05",
    unit: "g",
    scope: POINTS_ROW,
    reporting: { role: "combined_standard_uncertainty" },
  },
  {
    outputKey: "nu_eff",
    expression: "1000000000",
    scope: POINTS_ROW,
    reporting: { role: "effective_degrees_of_freedom" },
  },
  {
    outputKey: "u_expandida",
    expression: "coverage_factor * u_c",
    unit: "g",
    scope: POINTS_ROW,
    reporting: { role: "expanded_uncertainty", includeInCertificate: true },
  },
]);

const CERTIFIABLE_SAMPLE = {
  pontos: [{ nominal: "10", indicacao: "10.1" }],
} as const;

const CERTIFIABLE_METHOD = {
  dataFields: CERTIFIABLE_DATA_FIELDS,
  formulas: CERTIFIABLE_FORMULAS,
  coverage: { kind: "factor", factor: "2", probability: "0.9545" },
} as const;

const DOUBTED_METHOD = {
  dataFields: MethodInputFieldSchema.array().parse([
    {
      key: "pontos",
      label: "Pontos",
      type: "table",
      tableRole: "calibration_points",
      pointColumn: "nominal",
      columns: [
        {
          key: "nominal",
          label: "Nominal",
          type: "number",
          unit: "g",
          quantityKind: "reference",
        },
        {
          key: "indicacao",
          label: "Indicação",
          type: "number",
          unit: "g",
          quantityKind: "indication",
        },
      ],
    },
  ]),
  measurementModels: MethodMeasurementModelSchema.array().parse([
    {
      key: "erro",
      label: "Erro de indicação (E)",
      scope: POINTS_ROW,
      measurand: "E",
      expression: "indicacao - nominal + delta * delta / nominal",
      outputUnit: "g",
      coverageProbability: "0.9545",
      degreesOfFreedomRule: "truncated",
      dominantContributionCoverage: "distribution_factor",
      reporting: { includeInCertificate: true, role: "primary_result" },
      quantities: [
        {
          symbol: "indicacao",
          unit: "g",
          source: {
            kind: "table_column",
            tableKey: "pontos",
            columnKey: "indicacao",
          },
          uncertainty: { kind: "standard", standardUncertainty: 0.01 },
        },
        {
          symbol: "nominal",
          unit: "g",
          source: {
            kind: "table_column",
            tableKey: "pontos",
            columnKey: "nominal",
          },
          uncertainty: { kind: "standard", standardUncertainty: 0 },
        },
        {
          symbol: "delta",
          unit: "g",
          source: { kind: "constant", value: 0 },
          uncertainty: { kind: "standard", standardUncertainty: 1 },
        },
      ],
    },
  ]),
};

const DOUBTED_SAMPLE = {
  pontos: [{ nominal: "10", indicacao: "10.1" }],
} as const;

async function seedMethod(params: {
  orgId: string;
  createdBy: string;
  status: "DRAFT" | "PENDING_APPROVAL" | "TECHNICAL_REVIEWED" | "PUBLISHED";
  technicalReviewedBy?: string | null;
  version?: number;
  nameSuffix?: string;
  assetTypeId?: number | null;
  dataFields?: MethodInputField[];
  formulas?: MethodFormula[];
  measurementModels?: MethodMeasurementModel[];
  coverage?: MethodCoverage;
}): Promise<number> {
  const name = `Método Teste ${params.nameSuffix ?? params.orgId}`;
  const [row] = await withStatusRepair((tx) =>
    tx
      .insert(calibrationMethod)
      .values({
        organizationId: params.orgId,
        assetTypeId: params.assetTypeId ?? null,
        name,
        description: "",
        version: params.version ?? 1,
        status: params.status,
        dataFields: params.dataFields ?? MINIMAL_DATA_FIELDS,
        formulas: params.formulas ?? [],
        measurementModels: params.measurementModels ?? [],
        coverage: params.coverage ?? null,
        validations: [],
        createdBy: params.createdBy,
        technicalReviewedBy: params.technicalReviewedBy ?? null,
      })
      .returning({ id: calibrationMethod.id }),
  );
  if (!row) throw new Error("seedMethod: insert failed");
  return row.id;
}

async function seedOrgWithPro(params: {
  orgId: string;
  userId: string;
  role?: "owner" | "admin" | "technician" | "operator" | "member";
}) {
  const org = await seedOrg({
    orgId: params.orgId,
    userId: params.userId,
    role: params.role ?? "admin",
  });
  return org;
}

async function seedExtraMember(params: {
  userId: string;
  orgId: string;
  role: "owner" | "admin" | "technician" | "operator" | "member";
}): Promise<void> {
  await db.insert(user).values({
    id: params.userId,
    name: `User ${params.userId}`,
    email: `${params.userId}@lab.test`,
  });
  await db.insert(member).values({
    id: `member-${params.userId}`,
    organizationId: params.orgId,
    userId: params.userId,
    role: params.role,
    createdAt: new Date("2026-01-01T00:00:00.000Z"),
  });
}

async function seedAssetType(): Promise<number> {
  const [row] = await db
    .insert(assetType)
    .values({
      name: "Instrumento de Teste",
      slug: "instrumento-teste",
      definition: [],
    })
    .returning({ id: assetType.id });
  if (!row) throw new Error("seedAssetType: insert failed");
  return row.id;
}

describe("methodsRouter — GUM method workflow (ISO/IEC 17025)", () => {
  beforeEach(async () => {
    await truncateAll();
  });

  it("REQ-METH-001: org A cannot GET or transition org B's method (→ 404); GET / returns only org A's methods", async () => {
    const orgA = await seedOrgWithPro({ orgId: "org-a", userId: "user-a" });
    const orgB = await seedOrgWithPro({ orgId: "org-b", userId: "user-b" });

    const methodAId = await seedMethod({
      orgId: "org-a",
      createdBy: orgA.userId,
      status: "DRAFT",
      nameSuffix: "a",
    });

    const methodBId = await seedMethod({
      orgId: "org-b",
      createdBy: orgB.userId,
      status: "PENDING_APPROVAL",
      nameSuffix: "b",
    });

    loginAs({ userId: orgA.userId, organizationId: orgA.orgId });

    const getRes = await methodsRouter.request(`/${methodBId}`);
    expect(getRes.status).toBe(404);

    const reviewRes = await methodsRouter.request(
      `/${methodBId}/technical-review`,
      {
        method: "POST",
        headers: JSON_HEADERS,
        body: JSON.stringify({}),
      },
    );
    expect(reviewRes.status).toBe(404);

    const [orgBRow] = await db
      .select({ status: calibrationMethod.status })
      .from(calibrationMethod)
      .where(eq(calibrationMethod.id, methodBId));
    expect(orgBRow?.status).toBe("PENDING_APPROVAL");

    const listRes = await methodsRouter.request("/");
    expect(listRes.status).toBe(200);
    const listBody = await listRes.json();
    expect(listBody.pagination.total).toBe(1);
    expect(listBody.data).toHaveLength(1);
    expect(listBody.data[0].id).toBe(methodAId);
  });

  it("REQ-METH-002-a: technical-review a PENDING_APPROVAL method as admin → 200 + TECHNICAL_REVIEWED + technicalReviewedBy set (DB-verified)", async () => {
    const org = await seedOrgWithPro({ orgId: "org-sm", userId: "user-sm" });

    const methodId = await seedMethod({
      orgId: "org-sm",
      createdBy: org.userId,
      status: "PENDING_APPROVAL",
    });

    loginAs({ userId: org.userId, organizationId: org.orgId });
    const res = await methodsRouter.request(`/${methodId}/technical-review`, {
      method: "POST",
      headers: JSON_HEADERS,
      body: JSON.stringify({}),
    });

    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.status).toBe("TECHNICAL_REVIEWED");
    expect(body.technicalReviewedBy).toBe(org.userId);

    const [dbRow] = await db
      .select({
        status: calibrationMethod.status,
        technicalReviewedBy: calibrationMethod.technicalReviewedBy,
      })
      .from(calibrationMethod)
      .where(eq(calibrationMethod.id, methodId));
    expect(dbRow?.status).toBe("TECHNICAL_REVIEWED");
    expect(dbRow?.technicalReviewedBy).toBe(org.userId);
  });

  it("REQ-METH-002-b: technical-review a DRAFT method → 400 (wrong state)", async () => {
    const org = await seedOrgWithPro({
      orgId: "org-sm2",
      userId: "user-sm2",
    });

    const methodId = await seedMethod({
      orgId: "org-sm2",
      createdBy: org.userId,
      status: "DRAFT",
    });

    loginAs({ userId: org.userId, organizationId: org.orgId });
    const res = await methodsRouter.request(`/${methodId}/technical-review`, {
      method: "POST",
      headers: JSON_HEADERS,
      body: JSON.stringify({}),
    });

    expect(res.status).toBe(400);
  });

  it("REQ-METH-002-c: quality-approve a TECHNICAL_REVIEWED method (distinct owner) → 200 + PUBLISHED (DB-verified)", async () => {
    const org = await seedOrgWithPro({
      orgId: "org-sm3",
      userId: "user-admin-sm3",
      role: "admin",
    });

    const ownerId = "user-owner-sm3";
    await seedExtraMember({
      userId: ownerId,
      orgId: "org-sm3",
      role: "owner",
    });

    const assetTypeId = await seedAssetType();

    const methodId = await seedMethod({
      orgId: "org-sm3",
      createdBy: org.userId,
      status: "TECHNICAL_REVIEWED",
      ...CERTIFIABLE_METHOD,
      technicalReviewedBy: org.userId,
      assetTypeId,
    });

    loginAs({ userId: ownerId, organizationId: "org-sm3" });
    const res = await methodsRouter.request(`/${methodId}/quality-approve`, {
      method: "POST",
      headers: JSON_HEADERS,
      body: JSON.stringify({ sampleData: CERTIFIABLE_SAMPLE }),
    });

    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.status).toBe("PUBLISHED");

    const [dbRow] = await db
      .select({ status: calibrationMethod.status })
      .from(calibrationMethod)
      .where(eq(calibrationMethod.id, methodId));
    expect(dbRow?.status).toBe("PUBLISHED");
  });

  it("REQ-METH-002-d: quality-approve a PENDING_APPROVAL method (not TECHNICAL_REVIEWED) → 400", async () => {
    const org = await seedOrgWithPro({
      orgId: "org-sm4",
      userId: "user-owner-sm4",
      role: "owner",
    });

    const methodId = await seedMethod({
      orgId: "org-sm4",
      createdBy: org.userId,
      status: "PENDING_APPROVAL",
    });

    loginAs({ userId: org.userId, organizationId: org.orgId });
    const res = await methodsRouter.request(`/${methodId}/quality-approve`, {
      method: "POST",
      headers: JSON_HEADERS,
      body: JSON.stringify({ sampleData: { x: 1.0 } }),
    });

    expect(res.status).toBe(400);
  });

  it("REQ-METH-002-e: PUT a PUBLISHED method → 400 (immutable)", async () => {
    const org = await seedOrgWithPro({
      orgId: "org-sm5",
      userId: "user-sm5",
    });

    const publisherId = "user-owner-sm5";
    await seedExtraMember({
      userId: publisherId,
      orgId: "org-sm5",
      role: "owner",
    });

    const methodId = await seedMethod({
      orgId: "org-sm5",
      createdBy: org.userId,
      status: "PUBLISHED",
      technicalReviewedBy: org.userId,
    });

    loginAs({ userId: org.userId, organizationId: org.orgId });
    const res = await methodsRouter.request(`/${methodId}`, {
      method: "PUT",
      headers: JSON_HEADERS,
      body: JSON.stringify({
        name: "Método Teste org-sm5",
        description: "Updated",
        dataFields: MINIMAL_DATA_FIELDS,
        formulas: [],
        validations: [],
      }),
    });

    expect(res.status).toBe(400);

    const [dbRow] = await db
      .select({ status: calibrationMethod.status })
      .from(calibrationMethod)
      .where(eq(calibrationMethod.id, methodId));
    expect(dbRow?.status).toBe("PUBLISHED");
  });

  it("REQ-METH-002-f: new-version of a PUBLISHED method → 201 + new DRAFT with version 2", async () => {
    const org = await seedOrgWithPro({
      orgId: "org-sm6",
      userId: "user-sm6",
    });

    const methodId = await seedMethod({
      orgId: "org-sm6",
      createdBy: org.userId,
      status: "PUBLISHED",
      version: 1,
      nameSuffix: "sm6",
    });

    loginAs({ userId: org.userId, organizationId: org.orgId });
    const res = await methodsRouter.request(`/${methodId}/new-version`, {
      method: "POST",
      headers: JSON_HEADERS,
      body: JSON.stringify({}),
    });

    expect(res.status).toBe(201);
    const body = await res.json();
    expect(body.status).toBe("DRAFT");
    expect(body.version).toBe(2);

    const [draftRow] = await db
      .select({
        status: calibrationMethod.status,
        version: calibrationMethod.version,
      })
      .from(calibrationMethod)
      .where(
        and(
          eq(calibrationMethod.organizationId, "org-sm6"),
          eq(calibrationMethod.status, "DRAFT"),
        ),
      );
    expect(draftRow?.status).toBe("DRAFT");
    expect(draftRow?.version).toBe(2);
  });

  it("REQ-METH-003: quality-approve as the same user who did technical-review → 400 'usuários diferentes'; method stays TECHNICAL_REVIEWED; distinct owner → 200 + PUBLISHED", async () => {
    const ownerAId = "user-owner-a-fe";
    const ownerBId = "user-owner-b-fe";

    await seedOrg({ orgId: "org-fe", userId: ownerAId, role: "owner" });
    await seedExtraMember({ userId: ownerBId, orgId: "org-fe", role: "owner" });

    const assetTypeId = await seedAssetType();

    const methodId = await seedMethod({
      orgId: "org-fe",
      createdBy: ownerAId,
      status: "TECHNICAL_REVIEWED",
      ...CERTIFIABLE_METHOD,
      technicalReviewedBy: ownerAId,
      assetTypeId,
    });

    loginAs({ userId: ownerAId, organizationId: "org-fe" });
    const selfApproveRes = await methodsRouter.request(
      `/${methodId}/quality-approve`,
      {
        method: "POST",
        headers: JSON_HEADERS,
        body: JSON.stringify({ sampleData: CERTIFIABLE_SAMPLE }),
      },
    );
    expect(selfApproveRes.status).toBe(400);
    const selfApproveBody = await selfApproveRes.json();
    expect(selfApproveBody.error).toContain("usuários diferentes");

    const [afterSelfRow] = await db
      .select({ status: calibrationMethod.status })
      .from(calibrationMethod)
      .where(eq(calibrationMethod.id, methodId));
    expect(afterSelfRow?.status).toBe("TECHNICAL_REVIEWED");

    loginAs({ userId: ownerBId, organizationId: "org-fe" });
    const distinctRes = await methodsRouter.request(
      `/${methodId}/quality-approve`,
      {
        method: "POST",
        headers: JSON_HEADERS,
        body: JSON.stringify({ sampleData: CERTIFIABLE_SAMPLE }),
      },
    );
    expect(distinctRes.status).toBe(200);
    const distinctBody = await distinctRes.json();
    expect(distinctBody.status).toBe("PUBLISHED");

    const [publishedRow] = await db
      .select({ status: calibrationMethod.status })
      .from(calibrationMethod)
      .where(eq(calibrationMethod.id, methodId));
    expect(publishedRow?.status).toBe("PUBLISHED");
  });

  it("REQ-METH-006: publish as the same user who did technical-review → 400 'usuários diferentes'; method stays TECHNICAL_REVIEWED; distinct owner → 200 + PUBLISHED", async () => {
    const ownerAId = "user-owner-a-pub";
    const ownerBId = "user-owner-b-pub";

    await seedOrg({ orgId: "org-pub", userId: ownerAId, role: "owner" });
    await seedExtraMember({
      userId: ownerBId,
      orgId: "org-pub",
      role: "owner",
    });

    const assetTypeId = await seedAssetType();

    const methodId = await seedMethod({
      orgId: "org-pub",
      createdBy: ownerAId,
      status: "TECHNICAL_REVIEWED",
      ...CERTIFIABLE_METHOD,
      technicalReviewedBy: ownerAId,
      assetTypeId,
    });

    loginAs({ userId: ownerAId, organizationId: "org-pub" });
    const selfPublishRes = await methodsRouter.request(`/${methodId}/publish`, {
      method: "POST",
      headers: JSON_HEADERS,
      body: JSON.stringify({ sampleData: CERTIFIABLE_SAMPLE }),
    });
    expect(selfPublishRes.status).toBe(400);
    const selfPublishBody = await selfPublishRes.json();
    expect(selfPublishBody.error).toContain("usuários diferentes");

    const [afterSelfRow] = await db
      .select({ status: calibrationMethod.status })
      .from(calibrationMethod)
      .where(eq(calibrationMethod.id, methodId));
    expect(afterSelfRow?.status).toBe("TECHNICAL_REVIEWED");

    loginAs({ userId: ownerBId, organizationId: "org-pub" });
    const distinctRes = await methodsRouter.request(`/${methodId}/publish`, {
      method: "POST",
      headers: JSON_HEADERS,
      body: JSON.stringify({ sampleData: CERTIFIABLE_SAMPLE }),
    });
    expect(distinctRes.status).toBe(200);
    const distinctBody = await distinctRes.json();
    expect(distinctBody.status).toBe("PUBLISHED");

    const [publishedRow] = await db
      .select({ status: calibrationMethod.status })
      .from(calibrationMethod)
      .where(eq(calibrationMethod.id, methodId));
    expect(publishedRow?.status).toBe("PUBLISHED");
  });

  it("REQ-METH-004-a: technical-review as technician (non-admin) → 403", async () => {
    const techId = "user-tech-rbac";
    await seedOrg({ orgId: "org-rbac", userId: techId, role: "technician" });

    const methodId = await seedMethod({
      orgId: "org-rbac",
      createdBy: techId,
      status: "PENDING_APPROVAL",
    });

    loginAs({ userId: techId, organizationId: "org-rbac" });
    const res = await methodsRouter.request(`/${methodId}/technical-review`, {
      method: "POST",
      headers: JSON_HEADERS,
      body: JSON.stringify({}),
    });
    expect(res.status).toBe(403);
  });

  it("REQ-METH-004-b: technical-review as owner (non-admin) → 403", async () => {
    const ownerId = "user-owner-rbac2";
    await seedOrg({ orgId: "org-rbac2", userId: ownerId, role: "owner" });

    const adminId = "user-admin-rbac2";
    await seedExtraMember({
      userId: adminId,
      orgId: "org-rbac2",
      role: "admin",
    });

    const methodId = await seedMethod({
      orgId: "org-rbac2",
      createdBy: adminId,
      status: "PENDING_APPROVAL",
    });

    loginAs({ userId: ownerId, organizationId: "org-rbac2" });
    const res = await methodsRouter.request(`/${methodId}/technical-review`, {
      method: "POST",
      headers: JSON_HEADERS,
      body: JSON.stringify({}),
    });
    expect(res.status).toBe(403);
  });

  it("REQ-METH-004-c: quality-approve as admin (non-owner) → 403", async () => {
    const adminId = "user-admin-rbac3";
    await seedOrg({ orgId: "org-rbac3", userId: adminId, role: "admin" });

    const ownerId = "user-owner-rbac3";
    await seedExtraMember({
      userId: ownerId,
      orgId: "org-rbac3",
      role: "owner",
    });

    const methodId = await seedMethod({
      orgId: "org-rbac3",
      createdBy: adminId,
      status: "TECHNICAL_REVIEWED",
      technicalReviewedBy: ownerId,
    });

    loginAs({ userId: adminId, organizationId: "org-rbac3" });
    const res = await methodsRouter.request(`/${methodId}/quality-approve`, {
      method: "POST",
      headers: JSON_HEADERS,
      body: JSON.stringify({ sampleData: { x: 1.0 } }),
    });
    expect(res.status).toBe(403);
  });

  it("REQ-METH-005: unauthenticated technical-review and quality-approve → 401", async () => {
    logout();

    const techReviewRes = await methodsRouter.request("/999/technical-review", {
      method: "POST",
      headers: JSON_HEADERS,
      body: JSON.stringify({}),
    });
    expect(techReviewRes.status).toBe(401);

    const qaApproveRes = await methodsRouter.request("/999/quality-approve", {
      method: "POST",
      headers: JSON_HEADERS,
      body: JSON.stringify({}),
    });
    expect(qaApproveRes.status).toBe(401);
  });

  it("REQ-CMP-AUD-002: DELETE /:id writes a 'delete' audit row that survives the deletion", async () => {
    const org = await seedOrg({ orgId: "org-aud", role: "admin" });
    const methodId = await seedMethod({
      orgId: org.orgId,
      createdBy: org.userId,
      status: "DRAFT",
      nameSuffix: "auditável",
    });

    loginAs({ userId: org.userId, organizationId: org.orgId });
    const res = await methodsRouter.request(`/${methodId}`, {
      method: "DELETE",
      headers: JSON_HEADERS,
    });
    expect(res.status).toBe(200);

    const remaining = await db
      .select()
      .from(calibrationMethod)
      .where(eq(calibrationMethod.id, methodId));
    expect(remaining).toHaveLength(0);

    const logs = await db
      .select()
      .from(methodAuditLog)
      .where(
        and(
          eq(methodAuditLog.methodId, methodId),
          eq(methodAuditLog.action, "delete"),
        ),
      );
    expect(logs).toHaveLength(1);
    expect(logs[0]?.performedBy).toBe(org.userId);
    expect(logs[0]?.performedAt).toBeInstanceOf(Date);
    expect(logs[0]?.changes).toMatchObject({
      method: { old: { name: "Método Teste auditável" }, new: null },
    });
  });

  const DIMENSIONALLY_BAD_DATA_FIELDS: MethodInputField[] =
    MethodInputFieldSchema.array().parse([
      {
        key: "massa",
        label: "Massa",
        type: "number",
        required: true,
        unit: "g",
        defaultValue: 0.0,
      },
      {
        key: "tensao",
        label: "Tensão",
        type: "number",
        required: true,
        unit: "V",
        defaultValue: 0.0,
      },
    ]);
  const DIMENSIONALLY_BAD_FORMULAS: MethodFormula[] =
    MethodFormulaSchema.array().parse([
      { outputKey: "erro", expression: "massa + tensao", unit: "g" },
    ]);
  const DIMENSIONALLY_BAD_FORMULA = {
    dataFields: DIMENSIONALLY_BAD_DATA_FIELDS,
    formulas: DIMENSIONALLY_BAD_FORMULAS,
  };
  const INCOHERENT_CERTIFIABLE_METHOD = {
    dataFields: [...CERTIFIABLE_DATA_FIELDS, ...DIMENSIONALLY_BAD_DATA_FIELDS],
    formulas: [...CERTIFIABLE_FORMULAS, ...DIMENSIONALLY_BAD_FORMULAS],
    coverage: CERTIFIABLE_METHOD.coverage,
  };

  const MAGNUS_METHOD = {
    dataFields: [
      {
        key: "t",
        label: "Temperatura",
        type: "number",
        required: true,
        unit: "°C",
        defaultValue: 20.0,
      },
    ],
    formulas: [
      {
        outputKey: "es",
        expression: "6.112 * exp(17.62 * t / (243.12 + t))",
        unit: "hPa",
      },
    ],
  } as const;

  it("REQ-DIM-201: POST / with massa[g] + tensao[V] → 422 DIMENSIONAL_ERROR; no row persisted", async () => {
    const org = await seedOrgWithPro({
      orgId: "org-dim",
      userId: "user-dim",
    });
    loginAs({ userId: org.userId, organizationId: org.orgId });

    const res = await methodsRouter.request("/", {
      method: "POST",
      headers: JSON_HEADERS,
      body: JSON.stringify({
        name: "Método Dimensional Ruim",
        ...DIMENSIONALLY_BAD_FORMULA,
      }),
    });

    expect(res.status).toBe(422);
    const body = await res.json();
    expect(body.code).toBe("DIMENSIONAL_ERROR");
    expect(Array.isArray(body.details.diagnostics)).toBe(true);
    expect(body.details.diagnostics.length).toBeGreaterThan(0);
    expect(body.details.diagnostics[0].formulaId).toBe("erro");
    expect(typeof body.details.diagnostics[0].message).toBe("string");
    expect(body.details.diagnostics[0].message).toContain("M·L^2·T^-3·I^-1");

    const rows = await db
      .select()
      .from(calibrationMethod)
      .where(
        and(
          eq(calibrationMethod.organizationId, org.orgId),
          eq(calibrationMethod.name, "Método Dimensional Ruim"),
        ),
      );
    expect(rows).toHaveLength(0);
  });

  it("REQ-DIM-202: POST / with a Magnus-style empirical formula → 201 (no false positive)", async () => {
    const org = await seedOrgWithPro({
      orgId: "org-magnus",
      userId: "user-magnus",
    });
    loginAs({ userId: org.userId, organizationId: org.orgId });

    const res = await methodsRouter.request("/", {
      method: "POST",
      headers: JSON_HEADERS,
      body: JSON.stringify({ name: "Método Magnus", ...MAGNUS_METHOD }),
    });

    expect(res.status).toBe(201);
    const body = await res.json();
    expect(body.status).toBe("DRAFT");

    const rows = await db
      .select({ id: calibrationMethod.id })
      .from(calibrationMethod)
      .where(
        and(
          eq(calibrationMethod.organizationId, org.orgId),
          eq(calibrationMethod.name, "Método Magnus"),
        ),
      );
    expect(rows).toHaveLength(1);
  });

  it("REQ-DIM-201: POST /compile surfaces a DIMENSIONAL_ERROR diagnostic (editor affordance) and ok:false", async () => {
    const org = await seedOrgWithPro({
      orgId: "org-dim-compile",
      userId: "user-dim-compile",
    });
    loginAs({ userId: org.userId, organizationId: org.orgId });

    const res = await methodsRouter.request("/compile", {
      method: "POST",
      headers: JSON_HEADERS,
      body: JSON.stringify({
        id: "compile_dim",
        version: 1,
        status: "draft",
        name: "Compile Dimensional",
        inputs: [
          {
            kind: "scalar",
            key: "massa",
            label: "Massa",
            unit: "g",
            required: true,
          },
          {
            kind: "scalar",
            key: "tensao",
            label: "Tensão",
            unit: "V",
            required: true,
          },
        ],
        formulas: [
          {
            key: "erro",
            label: "Erro",
            expression: "massa + tensao",
            outputUnit: "g",
            outputKind: "error",
            required: true,
          },
        ],
        measurementModels: [],
        acceptanceCriteria: [],
        previewScenarios: [],
        metadata: { validationStatus: "pending_revalidation" },
      }),
    });

    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.ok).toBe(false);
    const dimensional = body.diagnostics.filter(
      (d: { code?: string }) => d.code === "DIMENSIONAL_ERROR",
    );
    expect(dimensional.length).toBeGreaterThan(0);
    expect(dimensional[0].severity).toBe("error");
    expect(dimensional[0].path).toBe("erro");
    expect(dimensional[0].message).toContain("M·L^2·T^-3·I^-1");
  });

  it("REQ-DIM-201: PUT /:id introducing a dimensional incoherence → 422; row unchanged", async () => {
    const org = await seedOrgWithPro({
      orgId: "org-dim-upd",
      userId: "user-dim-upd",
    });
    const methodId = await seedMethod({
      orgId: org.orgId,
      createdBy: org.userId,
      status: "DRAFT",
      nameSuffix: "atualizável",
    });
    loginAs({ userId: org.userId, organizationId: org.orgId });

    const res = await methodsRouter.request(`/${methodId}`, {
      method: "PUT",
      headers: JSON_HEADERS,
      body: JSON.stringify({
        name: "Método Teste atualizável",
        ...DIMENSIONALLY_BAD_FORMULA,
      }),
    });

    expect(res.status).toBe(422);
    const body = await res.json();
    expect(body.code).toBe("DIMENSIONAL_ERROR");
    expect(body.details.diagnostics[0].formulaId).toBe("erro");

    const [row] = await db
      .select({
        dataFields: calibrationMethod.dataFields,
        formulas: calibrationMethod.formulas,
        status: calibrationMethod.status,
      })
      .from(calibrationMethod)
      .where(eq(calibrationMethod.id, methodId));
    expect(row?.status).toBe("DRAFT");
    expect(row?.formulas).toEqual([]);
    expect(row?.dataFields).toEqual(MINIMAL_DATA_FIELDS);
  });

  it("REQ-DIM-201: request-approval on a PRE-EXISTING incoherent DRAFT → 422 DIMENSIONAL_ERROR; stays DRAFT", async () => {
    const org = await seedOrgWithPro({
      orgId: "org-dim-ra",
      userId: "user-dim-ra",
    });
    const assetTypeId = await seedAssetType();
    const methodId = await seedMethod({
      orgId: org.orgId,
      createdBy: org.userId,
      status: "DRAFT",
      nameSuffix: "ra-incoerente",
      assetTypeId,
      ...INCOHERENT_CERTIFIABLE_METHOD,
    });

    loginAs({ userId: org.userId, organizationId: org.orgId });
    const res = await methodsRouter.request(`/${methodId}/request-approval`, {
      method: "POST",
      headers: JSON_HEADERS,
      body: JSON.stringify({
        sampleData: { ...CERTIFIABLE_SAMPLE, massa: 10, tensao: 5 },
      }),
    });

    expect(res.status).toBe(422);
    const body = await res.json();
    expect(body.code).toBe("DIMENSIONAL_ERROR");
    expect(body.details.diagnostics[0].formulaId).toBe("erro");

    const [row] = await db
      .select({ status: calibrationMethod.status })
      .from(calibrationMethod)
      .where(eq(calibrationMethod.id, methodId));
    expect(row?.status).toBe("DRAFT");
  });

  it("REQ-DIM-201: quality-approve on a PRE-EXISTING incoherent TECHNICAL_REVIEWED method → 422; status unchanged", async () => {
    const org = await seedOrgWithPro({
      orgId: "org-dim-qa",
      userId: "user-admin-dim-qa",
      role: "admin",
    });
    const ownerId = "user-owner-dim-qa";
    await seedExtraMember({
      userId: ownerId,
      orgId: "org-dim-qa",
      role: "owner",
    });
    const assetTypeId = await seedAssetType();

    const methodId = await seedMethod({
      orgId: "org-dim-qa",
      createdBy: org.userId,
      status: "TECHNICAL_REVIEWED",
      technicalReviewedBy: org.userId,
      assetTypeId,
      nameSuffix: "qa-incoerente",
      ...INCOHERENT_CERTIFIABLE_METHOD,
    });

    loginAs({ userId: ownerId, organizationId: "org-dim-qa" });
    const res = await methodsRouter.request(`/${methodId}/quality-approve`, {
      method: "POST",
      headers: JSON_HEADERS,
      body: JSON.stringify({
        sampleData: { ...CERTIFIABLE_SAMPLE, massa: 10, tensao: 5 },
      }),
    });

    expect(res.status).toBe(422);
    const body = await res.json();
    expect(body.code).toBe("DIMENSIONAL_ERROR");
    expect(body.details.diagnostics[0].formulaId).toBe("erro");

    const [row] = await db
      .select({ status: calibrationMethod.status })
      .from(calibrationMethod)
      .where(eq(calibrationMethod.id, methodId));
    expect(row?.status).toBe("TECHNICAL_REVIEWED");
  });

  it("REQ-DIM-201 [MANDATORY]: POST /:id/publish on a PRE-EXISTING incoherent TECHNICAL_REVIEWED method → 422 DIMENSIONAL_ERROR; status NEVER reaches PUBLISHED", async () => {
    const org = await seedOrgWithPro({
      orgId: "org-dim-pub",
      userId: "user-admin-dim-pub",
      role: "admin",
    });
    const publisherId = "user-owner-dim-pub";
    await seedExtraMember({
      userId: publisherId,
      orgId: "org-dim-pub",
      role: "owner",
    });
    const assetTypeId = await seedAssetType();

    const methodId = await seedMethod({
      orgId: "org-dim-pub",
      createdBy: org.userId,
      status: "TECHNICAL_REVIEWED",
      technicalReviewedBy: org.userId,
      assetTypeId,
      nameSuffix: "pub-incoerente",
      ...INCOHERENT_CERTIFIABLE_METHOD,
    });

    loginAs({ userId: publisherId, organizationId: "org-dim-pub" });
    const res = await methodsRouter.request(`/${methodId}/publish`, {
      method: "POST",
      headers: JSON_HEADERS,
      body: JSON.stringify({
        sampleData: { ...CERTIFIABLE_SAMPLE, massa: 10, tensao: 5 },
      }),
    });

    expect(res.status).toBe(422);
    const body = await res.json();
    expect(body.code).toBe("DIMENSIONAL_ERROR");
    expect(body.details.diagnostics[0].formulaId).toBe("erro");
    expect(body.details.diagnostics[0].message).toContain("M·L^2·T^-3·I^-1");

    const [row] = await db
      .select({
        status: calibrationMethod.status,
        publishedAt: calibrationMethod.publishedAt,
      })
      .from(calibrationMethod)
      .where(eq(calibrationMethod.id, methodId));
    expect(row?.status).toBe("TECHNICAL_REVIEWED");
    expect(row?.status).not.toBe("PUBLISHED");
    expect(row?.publishedAt).toBeNull();
  });
});

describe("approval of a method version whose first-order interval is in doubt", () => {
  beforeEach(async () => {
    await truncateAll();
  });

  async function doubtedWorld(orgId: string) {
    const org = await seedOrgWithPro({
      orgId,
      userId: `user-admin-${orgId}`,
      role: "admin",
    });
    const approverId = `user-owner-${orgId}`;
    await seedExtraMember({ userId: approverId, orgId, role: "owner" });
    const methodId = await seedMethod({
      orgId,
      createdBy: org.userId,
      status: "TECHNICAL_REVIEWED",
      technicalReviewedBy: org.userId,
      assetTypeId: await seedAssetType(),
      nameSuffix: orgId,
      ...DOUBTED_METHOD,
    });
    return { org, approverId, methodId };
  }

  function post(methodId: number, action: string, sampleData: unknown) {
    return methodsRouter.request(`/${methodId}/${action}`, {
      method: "POST",
      headers: JSON_HEADERS,
      body: JSON.stringify({ sampleData }),
    });
  }

  async function settledRun(methodId: number) {
    for (let attempt = 0; attempt < 600; attempt += 1) {
      // oxlint-disable-next-line eslint/no-await-in-loop
      const [run] = await db
        .select()
        .from(methodMonteCarloRun)
        .where(eq(methodMonteCarloRun.methodId, methodId));
      if (run && run.status !== "QUEUED" && run.status !== "RUNNING") {
        return run;
      }
      // oxlint-disable-next-line eslint/no-await-in-loop
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
    throw new Error("the Monte Carlo run did not settle");
  }

  async function validated(methodId: number, sampleData: unknown) {
    const queued = await post(methodId, "monte-carlo-validation", sampleData);
    expect(queued.status).toBe(200);
    expect(await queued.json()).toMatchObject({ status: "QUEUED" });
    return settledRun(methodId);
  }

  async function stored(methodId: number) {
    const [row] = await db
      .select({
        status: calibrationMethod.status,
        publishedAt: calibrationMethod.publishedAt,
        monteCarloValidation: calibrationMethod.monteCarloValidation,
      })
      .from(calibrationMethod)
      .where(eq(calibrationMethod.id, methodId));
    return row;
  }

  it("a doubted method is not approved or published without a current Monte Carlo validation, and a validation of other data is not current", async () => {
    const { org, approverId, methodId } = await doubtedWorld("org-mc-req");

    loginAs({ userId: approverId, organizationId: "org-mc-req" });
    for (const action of ["quality-approve", "publish"]) {
      const refused = await post(methodId, action, DOUBTED_SAMPLE);
      expect(refused.status, action).toBe(400);
      expect((await refused.json()).code, action).toBe(
        "method_monte_carlo_validation_required",
      );
    }

    loginAs({ userId: org.userId, organizationId: "org-mc-req" });
    expect(
      await validated(methodId, {
        pontos: [{ nominal: "20", indicacao: "20.1" }],
      }),
    ).toMatchObject({ status: "COMPLETED" });

    loginAs({ userId: approverId, organizationId: "org-mc-req" });
    const stale = await post(methodId, "quality-approve", DOUBTED_SAMPLE);
    expect(stale.status).toBe(400);
    expect((await stale.json()).code).toBe(
      "method_monte_carlo_validation_required",
    );
    expect(await stored(methodId)).toMatchObject({
      status: "TECHNICAL_REVIEWED",
      publishedAt: null,
    });
  });

  it("a Monte Carlo validation that shows the GUM interval shorter refuses approval and publication (method_monte_carlo_optimistic), and the record stays with the method", async () => {
    const { org, approverId, methodId } = await doubtedWorld("org-mc-opt");

    loginAs({ userId: org.userId, organizationId: "org-mc-opt" });
    expect(await validated(methodId, DOUBTED_SAMPLE)).toMatchObject({
      status: "COMPLETED",
      verdict: "optimistic",
    });
    const record = (await stored(methodId))?.monteCarloValidation;
    expect(record).toMatchObject({
      verdict: "optimistic",
      ranBy: org.userId,
      runs: [
        {
          modelKey: "erro",
          row: 0,
          outcome: { kind: "run", assessment: { outcome: "optimistic" } },
        },
      ],
    });

    loginAs({ userId: approverId, organizationId: "org-mc-opt" });
    for (const action of ["quality-approve", "publish"]) {
      const refused = await post(methodId, action, DOUBTED_SAMPLE);
      expect(refused.status, action).toBe(400);
      expect((await refused.json()).code, action).toBe(
        "method_monte_carlo_optimistic",
      );
    }
    expect(await stored(methodId)).toMatchObject({
      status: "TECHNICAL_REVIEWED",
      publishedAt: null,
      monteCarloValidation: { verdict: "optimistic" },
    });

    const [audit] = await db
      .select({ changes: methodAuditLog.changes })
      .from(methodAuditLog)
      .where(
        and(
          eq(methodAuditLog.methodId, methodId),
          eq(methodAuditLog.action, "monte_carlo_validation"),
        ),
      );
    expect(audit?.changes).toMatchObject({ verdict: "optimistic", runs: 1 });
  });

  it("a laboratory validates one method at a time: a second request waits for the queued run, which can be cancelled, and a scenario beyond the bounds is refused with its sentence", async () => {
    const { org, methodId } = await doubtedWorld("org-mc-busy");
    const [seeded] = await db
      .select({ assetTypeId: calibrationMethod.assetTypeId })
      .from(calibrationMethod)
      .where(eq(calibrationMethod.id, methodId));
    const otherId = await seedMethod({
      orgId: "org-mc-busy",
      createdBy: org.userId,
      status: "TECHNICAL_REVIEWED",
      technicalReviewedBy: org.userId,
      assetTypeId: seeded?.assetTypeId ?? null,
      nameSuffix: "org-mc-busy-other",
      ...DOUBTED_METHOD,
    });
    await db.insert(methodMonteCarloRun).values({
      organizationId: "org-mc-busy",
      methodId: otherId,
      contentFingerprint: "queued-elsewhere",
      scenarios: [],
      requestedBy: org.userId,
    });

    loginAs({ userId: org.userId, organizationId: "org-mc-busy" });
    const busy = await post(methodId, "monte-carlo-validation", DOUBTED_SAMPLE);
    expect(busy.status).toBe(409);
    expect((await busy.json()).code).toBe("method_monte_carlo_lab_busy");
    const again = await post(otherId, "monte-carlo-validation", DOUBTED_SAMPLE);
    expect(again.status).toBe(409);
    expect((await again.json()).code).toBe("method_monte_carlo_running");

    const cancelled = await methodsRouter.request(
      `/${otherId}/monte-carlo-run/cancel`,
      { method: "POST", headers: JSON_HEADERS },
    );
    expect(cancelled.status).toBe(200);
    expect(await cancelled.json()).toMatchObject({ status: "CANCELLED" });

    const tooMany = await post(methodId, "monte-carlo-validation", {
      pontos: Array.from({ length: 65 }, () => ({
        nominal: "20",
        indicacao: "20.1",
      })),
    });
    expect(tooMany.status).toBe(400);
    expect((await tooMany.json()).code).toBe(
      "method_monte_carlo_too_much_work",
    );

    const tooManyResults = await post(methodId, "monte-carlo-validation", {
      pontos: Array.from({ length: 33 }, () => ({
        nominal: "20",
        indicacao: "20.1",
      })),
    });
    expect(tooManyResults.status).toBe(400);
    expect(await tooManyResults.json()).toMatchObject({
      code: "method_monte_carlo_too_much_work",
      details: { kind: "too_many_slots", count: 33 },
    });

    const latest = await methodsRouter.request(`/${otherId}/monte-carlo-run`);
    expect(await latest.json()).toMatchObject({ status: "CANCELLED" });

    const priced = await post(
      methodId,
      "monte-carlo-validation",
      DOUBTED_SAMPLE,
    );
    expect(await priced.json()).toMatchObject({ slots: 1, maximumSeconds: 10 });
  });

  it("a validation optimistic only through the t distribution of a Type A input is approved with the approver's confirmation, which the publication evidence and the audit record, and refused without it", async () => {
    const { org, approverId, methodId } = await doubtedWorld("org-mc-typea");

    loginAs({ userId: org.userId, organizationId: "org-mc-typea" });
    expect(await validated(methodId, DOUBTED_SAMPLE)).toMatchObject({
      status: "COMPLETED",
      verdict: "optimistic",
    });
    const record = (await stored(methodId))?.monteCarloValidation;
    await db
      .update(calibrationMethod)
      .set({
        monteCarloValidation: {
          ...(typeof record === "object" && record !== null ? record : {}),
          verdict: "optimisticTypeA",
        },
      })
      .where(eq(calibrationMethod.id, methodId));

    loginAs({ userId: approverId, organizationId: "org-mc-typea" });
    const refused = await post(methodId, "quality-approve", DOUBTED_SAMPLE);
    expect(refused.status).toBe(400);
    expect((await refused.json()).code).toBe(
      "method_monte_carlo_type_a_unconfirmed",
    );

    const approved = await methodsRouter.request(
      `/${methodId}/quality-approve`,
      {
        method: "POST",
        headers: JSON_HEADERS,
        body: JSON.stringify({
          sampleData: DOUBTED_SAMPLE,
          confirmsMonteCarloFinding: true,
        }),
      },
    );
    expect(approved.status).toBe(200);
    const [row] = await db
      .select({
        status: calibrationMethod.status,
        publicationEvidence: calibrationMethod.publicationEvidence,
      })
      .from(calibrationMethod)
      .where(eq(calibrationMethod.id, methodId));
    expect(row?.status).toBe("PUBLISHED");
    expect(row?.publicationEvidence).toMatchObject({
      monteCarloConfirmation: {
        finding: "optimisticTypeA",
        confirmedBy: approverId,
      },
    });
    const [audit] = await db
      .select({ changes: methodAuditLog.changes })
      .from(methodAuditLog)
      .where(
        and(
          eq(methodAuditLog.methodId, methodId),
          eq(methodAuditLog.action, "quality_approve"),
        ),
      );
    expect(audit?.changes).toMatchObject({
      monteCarloConfirmation: "optimisticTypeA",
    });
  });
});
