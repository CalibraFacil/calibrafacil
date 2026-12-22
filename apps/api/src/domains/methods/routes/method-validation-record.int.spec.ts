import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { and, eq } from "drizzle-orm";
import { db } from "@calibra-facil/db";
import { calibrationMethod, methodAuditLog } from "@calibra-facil/db/schema";
import { compileMethodDraft } from "@calibra-facil/method-definition";
import { TEMPLATE_REGISTRY } from "@calibra-facil/method-templates";
import { methodsRouter } from "./methods";
import { storedDraft, type StoredMethodVersion } from "../validation-record";
import { laboratoryValidatedMethodIds } from "../laboratory-validation";
import { testMethodEngine } from "../../../../test/method-engine";
import { loginAs, logout } from "../../../../test/integration/setup";
import { truncateAll } from "../../../../test/integration/db";
import { seedOrg } from "../../../../test/integration/seed";
import { seedExtraMember } from "../../../../test/integration/tenant-refs";
import { withStatusRepair } from "../../../../test/integration/state-fixtures";

const ORG = "org-record";
const MANAGER = "user-record-manager";
const TECHNICIAN = "user-record-technician";
const template = TEMPLATE_REGISTRY["weighing-instrument"];
const scenarios = template.previewScenarios.map((scenario) => ({
  key: scenario.key,
  label: scenario.label,
  inputs: scenario.inputs,
}));

async function seedPublishedWeighing(withEvidence: boolean): Promise<{
  id: number;
  fingerprint: string;
}> {
  const definition = template.productDefinition;
  const base = {
    id: 0,
    name: template.defaultName,
    version: 1,
    status: "PUBLISHED",
    templateKey: template.key,
    templateVersion: template.templateVersion,
    dataFields: definition.dataFields,
    variableBindings: [],
    formulas: definition.formulas,
    measurementModels: definition.measurementModels,
    coverage: definition.coverage ?? null,
    pooledRepeatabilities: [],
    curveFits: definition.curveFits,
    validations: [],
    certificateContent: definition.certificateContent ?? null,
    methodFingerprint: null,
    publicationEvidence: null,
    monteCarloValidation: null,
  } satisfies StoredMethodVersion;
  const compiled = compileMethodDraft(storedDraft(base), {
    engine: testMethodEngine,
    requirePublishable: true,
    previewScenarios: scenarios,
    includePreviewScenariosInFingerprint: false,
  });
  if (!compiled.ok) throw new Error(JSON.stringify(compiled.diagnostics));
  const fingerprint = compiled.method.methodFingerprint;
  const [row] = await withStatusRepair((tx) =>
    tx
      .insert(calibrationMethod)
      .values({
        organizationId: ORG,
        name: base.name,
        version: 1,
        status: withEvidence ? "PUBLISHED" : "DRAFT",
        templateKey: template.key,
        templateVersion: template.templateVersion,
        dataFields: definition.dataFields,
        formulas: definition.formulas,
        measurementModels: definition.measurementModels,
        coverage: definition.coverage ?? null,
        certificateContent: definition.certificateContent ?? null,
        methodFingerprint: withEvidence ? fingerprint : null,
        publicationEvidence: withEvidence
          ? JSON.parse(
              JSON.stringify({
                methodFingerprint: fingerprint,
                engineVersion: compiled.method.engine.engineVersion,
                engineContractVersion: compiled.method.engine.contractVersion,
                engineModuleSha256: compiled.method.engine.moduleSha256,
                applicationRelease: "2026.12.21",
                compiledAt: "2026-12-01T12:00:00.000Z",
                previewScenarios: scenarios,
                previewResults: compiled.previewResults,
                diagnostics: compiled.diagnostics,
                publicationFingerprint: "publication:test",
              }),
            )
          : null,
        createdBy: MANAGER,
      })
      .returning({ id: calibrationMethod.id }),
  );
  if (!row) throw new Error("the method was not inserted");
  return { id: row.id, fingerprint };
}

const VALIDATION = {
  intendedUse: "Erro de indicação de balanças de 0 a 220 g, classe I",
  requirements: "U(E) de no máximo 0,002 g a 100 g",
  reference: "EURAMET cg-18 v4.0, Apêndice H1, opção 1",
  comparisons: [
    {
      scenarioKey: template.previewScenarios[0]?.key ?? "",
      resultKey: "erro_indicacao",
      row: 0,
      referenceValue: "0.0007",
      referenceExpandedUncertainty: "0.0018",
    },
  ],
  statement: "Adequado ao uso pretendido nesta faixa.",
};

async function getRecord(id: number, language = "en") {
  return methodsRouter.request(`/${id}/validation-record?language=${language}`);
}

async function postValidation(id: number, body: unknown = VALIDATION) {
  return methodsRouter.request(`/${id}/laboratory-validation`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

describe("the validation record endpoints of a method version", () => {
  beforeEach(async () => {
    await truncateAll();
    await seedOrg({ orgId: ORG, userId: MANAGER, role: "admin" });
    await seedExtraMember({
      orgId: ORG,
      userId: TECHNICIAN,
      role: "technician",
    });
  });
  afterEach(() => logout());

  it("GET renders the record of a published version, which says it does not state the method fit for use until the laboratory records its validation", async () => {
    const method = await seedPublishedWeighing(true);
    loginAs({ userId: MANAGER, organizationId: ORG });

    const res = await getRecord(method.id);

    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.language).toBe("en");
    expect(body.fileName).toBe(`validacao-metodo-${method.id}-v1-en.html`);
    expect(body.html).toContain(method.fingerprint);
    expect(body.html).toContain(
      "this record does not state the method fit for use",
    );
    expect(body.html).not.toMatch(/DIAG_[A-Z_]+/);
  });

  it("GET refuses a version with no review or publication evidence", async () => {
    const method = await seedPublishedWeighing(false);
    loginAs({ userId: MANAGER, organizationId: ORG });

    const res = await getRecord(method.id);

    expect(res.status).toBe(409);
    expect((await res.json()).code).toBe(
      "method_validation_record_no_evidence",
    );
  });

  it("[HIGH RISK] POST records the laboratory's validation as an audited event bound to the version's fingerprint, which the record then states and the accredited scope accepts", async () => {
    const method = await seedPublishedWeighing(true);
    loginAs({ userId: MANAGER, organizationId: ORG });

    const res = await postValidation(method.id);

    expect(res.status).toBe(200);
    const events = await db
      .select({
        changes: methodAuditLog.changes,
        by: methodAuditLog.performedBy,
      })
      .from(methodAuditLog)
      .where(
        and(
          eq(methodAuditLog.methodId, method.id),
          eq(methodAuditLog.action, "laboratory_validation"),
        ),
      );
    expect(events).toEqual([
      {
        by: MANAGER,
        changes: {
          methodFingerprint: method.fingerprint,
          resolvedComparisons: VALIDATION.comparisons.length,
          validation: VALIDATION,
        },
      },
    ]);
    const record = await (await getRecord(method.id)).json();
    expect(record.html).toContain(VALIDATION.intendedUse);
    expect(record.html).not.toContain(
      "this record does not state the method fit for use",
    );
    expect(await laboratoryValidatedMethodIds(db, ORG, [method.id])).toEqual(
      new Set([method.id]),
    );
  });

  it("[HIGH RISK] POST refuses a comparison that names no result of the version's evidence, records nothing, and the version does not count as validated", async () => {
    const method = await seedPublishedWeighing(true);
    loginAs({ userId: MANAGER, organizationId: ORG });
    const [first] = VALIDATION.comparisons;
    if (!first) throw new Error("no comparison");

    const res = await postValidation(method.id, {
      ...VALIDATION,
      comparisons: [first, { ...first, row: 99 }],
    });

    expect(res.status).toBe(400);
    const refusal = await res.json();
    expect(refusal.code).toBe("method_validation_comparison_unresolved");
    expect(refusal.error ?? refusal.message).toContain("A comparação 2");
    const events = await db
      .select()
      .from(methodAuditLog)
      .where(eq(methodAuditLog.methodId, method.id));
    expect(
      events.filter((event) => event.action === "laboratory_validation"),
    ).toHaveLength(0);
    expect(await laboratoryValidatedMethodIds(db, ORG, [method.id])).toEqual(
      new Set(),
    );
  });

  it("POST is refused to a technician, and an incomplete validation is refused", async () => {
    const method = await seedPublishedWeighing(true);
    loginAs({ userId: TECHNICIAN, organizationId: ORG });
    expect((await postValidation(method.id)).status).toBe(403);

    loginAs({ userId: MANAGER, organizationId: ORG });
    const incomplete = await postValidation(method.id, {
      ...VALIDATION,
      comparisons: [],
    });
    expect(incomplete.status).toBe(400);
    const events = await db
      .select()
      .from(methodAuditLog)
      .where(eq(methodAuditLog.methodId, method.id));
    expect(
      events.filter((event) => event.action === "laboratory_validation"),
    ).toHaveLength(0);
  });
});
