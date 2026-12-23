import { methodListCondition } from "../method-list-condition";
import { createRouter } from "../../../server/router";
import { methodEndpoints, toApiErrorJson } from "@calibra-facil/contracts";
import { zValidator } from "@hono/zod-validator";
import { mount } from "../../../lib/endpoint-mount";
import { orgDb } from "../../../lib/org-db";
import {
  calibrationMethod,
  methodAuditLog,
  methodMonteCarloRun,
  calibrationJob,
  assetType,
  user,
} from "@calibra-facil/db/schema";
import {
  CreateMethodSchema,
  UpdateMethodSchema,
  FromTemplateSchema,
  ListMethodsQuerySchema,
  ReturnMethodToDraftSchema,
  normalizeMethodValidationsInput,
} from "@calibra-facil/schemas";
import { listTemplates } from "@calibra-facil/method-templates";
import {
  compileMethodDraft,
  checkMethodRecordDimensions,
  checkMethodDraftDimensions,
  errorDiagnostic,
  fingerprintJson,
  canonicalJson,
  parseMethodDraft,
  parseMethodPreviewScenario,
  productFormatToMethodDraft,
  type CompiledMethod,
  type DimensionalDiagnostic,
  type MethodDraft,
  type MethodDiagnostic,
  type MethodEngine,
  type MethodPreviewResult,
  type MonteCarloFinding,
  declaresToleranceLimits,
  methodEngineIdentity,
  monteCarloApprovalProblem,
  monteCarloFindingToConfirm,
  examinedFirstOrderDoubtCodes,
  unexaminedFirstOrderDoubtCodes,
  MONTE_CARLO_WORK_LIMITS,
  methodContentFingerprint,
  monteCarloMaximumSeconds,
  monteCarloScenarioRefusal,
  monteCarloSlots,
  priceMonteCarloSlots,
  storedMethodDraft,
  type MethodPreviewScenario,
  type MonteCarloWorkRefusal,
} from "@calibra-facil/method-definition";
import { readObservabilityConfig } from "@calibra-facil/config";
import { mountMethodValidationRecord } from "./method-validation-record";
import { eq, and, count, desc, ne, inArray, sql } from "drizzle-orm";
import {
  conflict,
  invalid,
  notFound,
  unprocessable,
} from "../../../lib/domain-errors";
import { withOrg } from "../../../lib/org-context";
import { requireLabMethod, requireMethodRouteId } from "../method-access";
import { requestActor } from "../../../middleware/request-actor";
import { methodEngine } from "../../../lib/method-engine";
import {
  ACTIVE_METHOD_MONTE_CARLO_RUN_STATUSES,
  METHOD_MACHINE,
  METHOD_MONTE_CARLO_RUN_MACHINE,
  isMethodDraft,
} from "@calibra-facil/schemas/machines";
import {
  withLabPermission,
  type AuthVariables,
  requireRole,
} from "../../../middleware/permission";
import { alias } from "drizzle-orm/pg-core";
import { isRecord, toRecord } from "@calibra-facil/shared/record";
import { decisionRuleOf } from "@calibra-facil/shared/decision-rule";
import type { ReportedMethodLike } from "@calibra-facil/shared/measurement-report";

function wireGovernance(
  governance: NonNullable<
    ReturnType<typeof listTemplates>[number]["governance"]
  >,
) {
  const { workedExample } = governance;
  return {
    summary: governance.summary,
    measurand: governance.measurand,
    model: governance.model,
    sources: governance.sources.map((source) => ({ ...source })),
    conformanceNotes: governance.conformanceNotes.map((note) => ({
      ...note,
    })),
    verificarItems: governance.verificarItems.map((item) => ({
      item: item.item,
      severity: item.severity,
      ...(item.ref !== undefined ? { ref: item.ref } : {}),
      ...(item.fieldKeys ? { fieldKeys: [...item.fieldKeys] } : {}),
    })),
    omittedComponents: governance.omittedComponents.map((component) => ({
      ...component,
    })),
    ...(workedExample ? { workedExample: { ...workedExample } } : {}),
    reviewStatus: governance.reviewStatus,
  };
}

const technicalReviewerUser = alias(user, "technicalReviewerUser");
const approverUser = alias(user, "approverUser");

function compileDraftWithEngine(
  draft: MethodDraft,
  engine: MethodEngine,
  options: {
    requirePublishable?: boolean;
    previewScenarios?: MethodDraft["previewScenarios"];
    includePreviewScenariosInFingerprint?: boolean;
  } = {},
) {
  return compileMethodDraft(draft, {
    engine,
    requirePublishable: options.requirePublishable,
    previewScenarios: options.previewScenarios,
    includePreviewScenariosInFingerprint:
      options.includePreviewScenariosInFingerprint,
  });
}

function normalizeMethodRecord<
  T extends {
    validations?: unknown;
    variableBindings?: unknown;
    measurementModels?: unknown;
  },
>(method: T) {
  return {
    ...method,
    variableBindings: Array.isArray(method.variableBindings)
      ? method.variableBindings
      : [],
    measurementModels: Array.isArray(method.measurementModels)
      ? method.measurementModels
      : [],
    validations: normalizeMethodValidationsInput(method.validations),
  };
}

function methodCompileResponse(result: ReturnType<typeof compileMethodDraft>) {
  if (!result.ok) {
    return {
      ok: false,
      diagnostics: result.diagnostics,
      fingerprint: null,
      normalForms: [],
      compiledMethod: null,
    };
  }

  return {
    ok: true,
    diagnostics: result.diagnostics,
    fingerprint: result.method.methodFingerprint,
    normalForms: result.method.formulas.map((formula) => ({
      outputKey: formula.key,
      expression: formula.expression,
      normalForm: formula.normalForm,
      formulaFingerprint: formula.formulaFingerprint,
      variables: formula.variables,
      scope: formula.scope ?? { kind: "scalar" },
    })),
    previewResults: result.previewResults,
    compiledMethod: result.method,
  };
}

function buildPublicationEvidence(params: {
  methodId: number;
  version: number;
  compiledMethod: CompiledMethod;
  previewScenarios?: MethodDraft["previewScenarios"];
  previewResults: MethodPreviewResult[];
  diagnostics: MethodDiagnostic[];
  reviewedBy?: string | null;
  publishedBy: string;
  reasonForChange?: string | null;
  certificateContent: unknown;
  uncertaintyParams: unknown;
  measurementModels: unknown;
  monteCarloValidation?: unknown;
  monteCarloConfirmation?: {
    finding: MonteCarloFinding;
    confirmedBy: string;
    confirmedAt: string;
  } | null;
  examinedFirstOrderDoubts?: readonly string[];
}) {
  const evidenceBase = {
    methodId: String(params.methodId),
    version: params.version,
    methodFingerprint: params.compiledMethod.methodFingerprint,
    normalizedMethodJson: params.compiledMethod.normalizedMethodJson,
    engineVersion: params.compiledMethod.engine.engineVersion,
    engineContractVersion: params.compiledMethod.engine.contractVersion,
    engineModuleSha256: params.compiledMethod.engine.moduleSha256,
    applicationRelease: readObservabilityConfig().release ?? null,
    compiledAt: new Date().toISOString(),
    reviewedBy: params.reviewedBy ?? null,
    publishedBy: params.publishedBy,
    reasonForChange: params.reasonForChange ?? null,
    previewScenarios: params.previewScenarios ?? [],
    previewResults: params.previewResults,
    diagnostics: params.diagnostics,
    certificateContent: params.certificateContent ?? null,
    uncertaintyParams: params.uncertaintyParams ?? [],
    monteCarloValidation: params.monteCarloValidation ?? null,
    monteCarloConfirmation: params.monteCarloConfirmation ?? null,
    examinedFirstOrderDoubts: params.examinedFirstOrderDoubts ?? [],
    measurementModels: params.measurementModels ?? [],
  };
  return {
    ...evidenceBase,
    publicationFingerprint: fingerprintJson(
      {
        compiledMethod: params.compiledMethod,
        certificateContent: evidenceBase.certificateContent,
        uncertaintyParams: evidenceBase.uncertaintyParams,
        measurementModels: evidenceBase.measurementModels,
        previewScenarios: evidenceBase.previewScenarios,
        previewResults: params.previewResults,
      },
      "publication",
    ),
    publicationEvidenceJson: canonicalJson(evidenceBase),
  };
}

function unmodeledUncertaintyDiagnostics(params: {
  uncertaintyParams: unknown;
  compiledMethod: CompiledMethod;
}): MethodDiagnostic[] {
  if (
    !Array.isArray(params.uncertaintyParams) ||
    params.uncertaintyParams.length === 0 ||
    params.compiledMethod.measurementModels.length > 0
  ) {
    return [];
  }

  return [
    {
      code: "UNCERTAINTY_PARAMS_NOT_GUM_MODELED",
      severity: "error",
      path: "uncertaintyParams",
      message:
        "Parâmetros de incerteza Type B estão configurados, mas nenhum modelo GUM compilado foi definido para publicação.",
      details: {
        componentCount: params.uncertaintyParams.length,
      },
    },
  ];
}

function coerceMethodDraft(value: unknown): MethodDraft {
  const candidate = toRecord(value);

  if (
    typeof candidate.id === "string" &&
    typeof candidate.status === "string" &&
    Array.isArray(candidate.measurementModels) &&
    Array.isArray(candidate.acceptanceCriteria) &&
    Array.isArray(candidate.previewScenarios)
  ) {
    return parseMethodDraft(candidate);
  }

  return productFormatToMethodDraft(candidate);
}

function tryCoerceMethodDraft(
  value: unknown,
):
  | { ok: true; draft: MethodDraft }
  | { ok: false; diagnostics: MethodDiagnostic[] } {
  try {
    return { ok: true, draft: coerceMethodDraft(value) };
  } catch (error) {
    return {
      ok: false,
      diagnostics: [
        {
          code: "METHOD_SHAPE_INVALID",
          severity: "error",
          message:
            error instanceof Error ? error.message : "Invalid method draft",
          path: "draft",
        },
      ],
    };
  }
}

function methodRecordToDraft(method: {
  id: number;
  version: number;
  status?: string | null;
  name: string;
  description: string | null;
  assetTypeId: number | null;
  dataFields: unknown;
  variableBindings?: unknown;
  formulas: unknown;
  measurementModels?: unknown;
  coverage?: unknown;
  pooledRepeatabilities?: unknown;
  curveFits?: unknown;
  validations: unknown;
}): MethodDraft {
  return coerceMethodDraft({
    id: method.id,
    version: method.version,
    name: method.name,
    description: method.description ?? undefined,
    assetTypeId: method.assetTypeId ?? undefined,
    status: method.status ?? undefined,
    dataFields: method.dataFields,
    variableBindings: method.variableBindings,
    formulas: method.formulas,
    measurementModels: method.measurementModels,
    coverage: method.coverage ?? undefined,
    pooledRepeatabilities: method.pooledRepeatabilities,
    curveFits: method.curveFits,
    validations: method.validations,
  });
}

function diagnosticsMessage(diagnostics: MethodDiagnostic[]): string {
  return (
    diagnostics.find((item) => item.severity === "error")?.message ??
    "Método não compilou"
  );
}

function formatDimensionalDiagnostic(d: DimensionalDiagnostic): string {
  return `Erro dimensional na fórmula '${d.formulaId}': ${d.message}`;
}

function dimensionalErrorPayload(
  diagnostics: readonly DimensionalDiagnostic[],
) {
  const first = diagnostics[0];
  return {
    error: first
      ? formatDimensionalDiagnostic(first)
      : "Erro dimensional no método",
    code: "DIMENSIONAL_ERROR" as const,
    diagnostics: diagnostics.map((d) => ({
      formulaId: d.formulaId,
      code: d.code,
      message: formatDimensionalDiagnostic(d),
    })),
  };
}

function assertDimensionallyCoherent(
  shape: {
    dataFields?: unknown;
    variableBindings?: unknown;
    formulas?: unknown;
    measurementModels?: unknown;
  },
  engine: MethodEngine,
): void {
  const diagnostics = checkMethodRecordDimensions(shape, engine);
  if (diagnostics.length === 0) return;
  const payload = dimensionalErrorPayload(diagnostics);
  throw unprocessable(payload.code, payload.error, {
    details: { diagnostics: payload.diagnostics },
  });
}

function assertConformityDeclared(method: {
  formulas?: ReportedMethodLike["formulas"];
  measurementModels?: ReportedMethodLike["measurementModels"];
  certificateContent?: unknown;
}): void {
  const limits = declaresToleranceLimits(method);
  const rule = decisionRuleOf(method);
  if (limits && rule === null) {
    throw invalid(
      "method_decision_rule_undeclared",
      "O método declara limites de tolerância e nenhuma regra de decisão: declare a regra e a banda de guarda antes de enviar",
    );
  }
  if (!limits && rule !== null) {
    throw invalid(
      "method_tolerance_limits_undeclared",
      "O método declara uma regra de decisão e nenhum limite de tolerância nos resultados",
    );
  }
}

function assertMonteCarloValidated(params: {
  stored: unknown;
  compiledMethod: CompiledMethod;
  previewResults: MethodPreviewResult[];
  previewScenarios: MethodDraft["previewScenarios"] | undefined;
  findingConfirmed: boolean;
}): MonteCarloFinding | null {
  const input = {
    stored: params.stored,
    methodFingerprint: params.compiledMethod.methodFingerprint,
    engine: methodEngineIdentity(methodEngine()),
    previewResults: params.previewResults,
    previewScenarios: params.previewScenarios ?? [],
  };
  const problem = monteCarloApprovalProblem({
    ...input,
    findingConfirmed: params.findingConfirmed,
  });
  if (problem === "optimistic_confirmation_required") {
    throw invalid(
      "method_monte_carlo_optimistic_unconfirmed",
      "A validação por Monte Carlo registrada mostra o intervalo y ± U mais curto que o de Monte Carlo além da tolerância. Os diagnósticos deste método não exigem a validação, mas o resultado não é ignorado: confirme que o leu ao aprovar, na página do método",
    );
  }
  if (problem === "type_a_confirmation_required") {
    throw invalid(
      "method_monte_carlo_type_a_unconfirmed",
      "A validação por Monte Carlo mostra o intervalo y ± U mais curto que o de Monte Carlo só pela distribuição t que a JCGM 101 dá a uma avaliação Tipo A de poucos graus de liberdade. Confirme a diferença ao aprovar, na página do método",
    );
  }
  if (problem === "optimistic") {
    throw invalid(
      "method_monte_carlo_optimistic",
      "A validação por Monte Carlo mostra o intervalo y ± U mais curto que o de Monte Carlo em um extremo, além da tolerância: o certificado declararia uma incerteza menor que a da medição. Revise o modelo antes de aprovar",
    );
  }
  if (problem === "validation_required") {
    throw invalid(
      "method_monte_carlo_validation_required",
      "Os diagnósticos do método, nos cenários revisados e nos informados na aprovação, põem em dúvida o intervalo de primeira ordem: valide o método por Monte Carlo nesses cenários, com o motor desta versão, antes de aprovar",
    );
  }
  return params.findingConfirmed ? monteCarloFindingToConfirm(input) : null;
}

function methodCompileFailure(diagnostics: MethodDiagnostic[]) {
  return unprocessable(
    "method_compile_failed",
    diagnosticsMessage(diagnostics),
    {
      details: { diagnostics: toApiErrorJson(diagnostics) },
    },
  );
}

function dimensionalMethodDiagnostics(
  draft: MethodDraft,
  engine: MethodEngine,
): MethodDiagnostic[] {
  return checkMethodDraftDimensions(draft, engine).map((d) =>
    errorDiagnostic(
      "DIMENSIONAL_ERROR",
      formatDimensionalDiagnostic(d),
      d.formulaId,
    ),
  );
}

function augmentCompileResponseWithDimensions(
  response: ReturnType<typeof methodCompileResponse>,
  draft: MethodDraft,
  engine: MethodEngine,
): ReturnType<typeof methodCompileResponse> {
  const dimensional = dimensionalMethodDiagnostics(draft, engine);
  if (dimensional.length === 0) return response;
  return {
    ...response,
    ok: false,
    diagnostics: [...response.diagnostics, ...dimensional],
  };
}

function buildAdhocPreviewScenarios(
  sampleData: Record<string, unknown> | undefined,
  key = "publish_preview",
): MethodDraft["previewScenarios"] | undefined {
  if (!sampleData) return undefined;
  return [
    {
      key,
      label: "Preview de publicação",
      inputs: sampleData,
    },
  ];
}

function buildReviewPreviewEvidence(params: {
  compiledMethod: CompiledMethod;
  previewScenarios: MethodDraft["previewScenarios"] | undefined;
  previewResults: MethodPreviewResult[];
  diagnostics: MethodDiagnostic[];
  compiledBy: string;
}) {
  const evidenceBase = {
    kind: "review_preview",
    methodFingerprint: params.compiledMethod.methodFingerprint,
    normalizedMethodJson: params.compiledMethod.normalizedMethodJson,
    engineVersion: params.compiledMethod.engine.engineVersion,
    engineContractVersion: params.compiledMethod.engine.contractVersion,
    engineModuleSha256: params.compiledMethod.engine.moduleSha256,
    applicationRelease: readObservabilityConfig().release ?? null,
    compiledAt: new Date().toISOString(),
    compiledBy: params.compiledBy,
    previewScenarios: params.previewScenarios ?? [],
    previewResults: params.previewResults,
    diagnostics: params.diagnostics,
  };

  return {
    ...evidenceBase,
    reviewPreviewFingerprint: fingerprintJson(evidenceBase, "review-preview"),
  };
}

function reviewPreviewScenariosFromEvidence(
  evidence: unknown,
  methodFingerprint: string | null | undefined,
): MethodDraft["previewScenarios"] | undefined {
  if (!isRecord(evidence) || evidence.kind !== "review_preview") {
    return undefined;
  }
  if (
    typeof methodFingerprint !== "string" ||
    evidence.methodFingerprint !== methodFingerprint
  ) {
    return undefined;
  }
  if (!Array.isArray(evidence.previewScenarios)) {
    return undefined;
  }

  return evidence.previewScenarios.flatMap((scenario) => {
    const parsed = parseMethodPreviewScenario(scenario);
    return parsed ? [parsed] : [];
  });
}

function scalarResultValue(value: unknown) {
  return typeof value === "string" || typeof value === "number" ? value : null;
}

function resolvePublicationPreviewScenarios(
  sampleData: Record<string, unknown> | undefined,
  evidence: unknown,
  methodFingerprint: string | null | undefined,
): MethodDraft["previewScenarios"] | undefined {
  const reviewed =
    reviewPreviewScenariosFromEvidence(evidence, methodFingerprint) ?? [];
  const seen = new Set(
    reviewed.map((scenario) =>
      fingerprintJson(scenario.inputs, "preview-inputs"),
    ),
  );
  const given = (
    buildAdhocPreviewScenarios(sampleData, "approval_preview") ?? []
  ).filter(
    (scenario) => !seen.has(fingerprintJson(scenario.inputs, "preview-inputs")),
  );
  const scenarios = [...reviewed, ...given];
  return scenarios.length > 0 ? scenarios : undefined;
}

const PREFIX = "/api/methods";

export const methodsRouter = createRouter<{ Variables: AuthVariables }>();

mount(
  methodsRouter,
  PREFIX,
  methodEndpoints.list,
  async (c, { query: filters }) => {
    const member = c.get("member");
    const { page, limit } = filters;
    const offset = (page - 1) * limit;
    const whereCondition = methodListCondition(member.organizationId, filters);

    return await orgDb(member.organizationId).transaction(async (tx) => {
      const [countResult] = await tx
        .select({ total: count() })
        .from(calibrationMethod)
        .where(whereCondition);

      const total = countResult?.total ?? 0;

      const methods = await tx
        .select({
          id: calibrationMethod.id,
          publicId: calibrationMethod.publicId,
          name: calibrationMethod.name,
          description: calibrationMethod.description,
          version: calibrationMethod.version,
          status: calibrationMethod.status,
          assetTypeId: calibrationMethod.assetTypeId,
          assetTypeName: assetType.name,
          assetTypeSlug: assetType.slug,
          dataFields: calibrationMethod.dataFields,
          variableBindings: calibrationMethod.variableBindings,
          formulas: calibrationMethod.formulas,
          measurementModels: calibrationMethod.measurementModels,
          coverage: calibrationMethod.coverage,
          validations: calibrationMethod.validations,
          certificateContent: calibrationMethod.certificateContent,
          methodFingerprint: calibrationMethod.methodFingerprint,
          methodEngine: calibrationMethod.methodEngine,
          methodCompiledAt: calibrationMethod.methodCompiledAt,
          createdAt: calibrationMethod.createdAt,
          publishedAt: calibrationMethod.publishedAt,
          parentId: calibrationMethod.parentId,
        })
        .from(calibrationMethod)
        .leftJoin(assetType, eq(calibrationMethod.assetTypeId, assetType.id))
        .where(whereCondition)
        .orderBy(desc(calibrationMethod.createdAt))
        .limit(limit)
        .offset(offset);

      return {
        data: methods.map(normalizeMethodRecord),
        pagination: {
          page,
          limit,
          total,
          totalPages: Math.ceil(total / limit),
        },
      };
    });
  },
);

mount(methodsRouter, PREFIX, methodEndpoints.compileDraft, async (c) => {
  const body = toRecord(await c.req.json().catch(() => ({})));
  const draftResult = tryCoerceMethodDraft(body.draft ?? body.method ?? body);
  if (!draftResult.ok) {
    return {
      ok: false,
      diagnostics: draftResult.diagnostics,
      fingerprint: null,
      normalForms: [],
      compiledMethod: null,
    };
  }
  const engine = methodEngine();
  const result = compileDraftWithEngine(draftResult.draft, engine);

  return augmentCompileResponseWithDimensions(
    methodCompileResponse(result),
    draftResult.draft,
    engine,
  );
});

mount(methodsRouter, PREFIX, methodEndpoints.previewDraft, async (c) => {
  const body = toRecord(await c.req.json().catch(() => ({})));
  const draftResult = tryCoerceMethodDraft(body.draft ?? body.method ?? body);
  if (!draftResult.ok) {
    return {
      ok: false,
      diagnostics: draftResult.diagnostics,
      fingerprint: null,
      normalForms: [],
      compiledMethod: null,
    };
  }
  const engine = methodEngine();
  const result = compileDraftWithEngine(draftResult.draft, engine, {
    previewScenarios: [
      {
        key: "adhoc_preview",
        label: "Preview",
        inputs:
          (isRecord(body.sampleData) ? body.sampleData : null) ??
          (isRecord(body.inputs) ? body.inputs : null) ??
          {},
      },
    ],
    includePreviewScenariosInFingerprint: false,
  });

  if (!result.ok) {
    return augmentCompileResponseWithDimensions(
      methodCompileResponse(result),
      draftResult.draft,
      engine,
    );
  }

  const preview = result.previewResults[0];
  const dimensional = dimensionalMethodDiagnostics(draftResult.draft, engine);
  return {
    ok: (preview?.passed ?? false) && dimensional.length === 0,
    diagnostics: [
      ...result.diagnostics,
      ...(preview?.diagnostics ?? []),
      ...dimensional,
    ],
    fingerprint: result.method.methodFingerprint,
    previewResults: result.previewResults,
    results: Object.fromEntries([
      ...result.method.formulas.map((formula) => {
        const formulaResult = preview?.formulaResults.find(
          (item) => item.key === formula.key,
        );
        return [formula.key, formulaResult?.value ?? null] as const;
      }),
      ...result.method.measurementModels.map((model) => {
        const modelResult = preview?.measurementModelResults.find(
          (item) => item.key === model.key,
        );
        const resultRecord = toRecord(modelResult?.result);
        const value = modelResult
          ? Array.isArray(modelResult.result)
            ? modelResult.result.map((item) => item.value)
            : scalarResultValue(resultRecord.value)
          : null;
        return [model.key, value] as const;
      }),
    ]),
  };
});

mount(
  methodsRouter,
  PREFIX,
  methodEndpoints.listMethodTemplates,
  async (_c, { query }) => {
    const entries = listTemplates(query.language).flatMap((template) => {
      const governance = template.governance;
      if (
        governance === undefined ||
        governance.sources.length === 0 ||
        governance.measurand.trim().length === 0 ||
        governance.verificarItems.length === 0 ||
        governance.reviewStatus !== "draft_pending_revalidation"
      ) {
        return [];
      }
      const def = template.productDefinition;
      return [
        {
          templateKey: template.key,
          templateVersion: template.templateVersion,
          language: template.language,
          discipline: template.discipline,
          defaultName: template.defaultName,
          assetTypeSlug: def.assetTypeSlug,
          description: def.description ?? "",
          model: governance.model,
          counts: {
            dataFields: def.dataFields.length,
            formulas: def.formulas.length,
            validations: def.validations.length,
            uncertaintyParams: def.uncertaintyParams.length,
            verificar: governance.verificarItems.length,
            omitted: governance.omittedComponents.length,
          },
          governance: wireGovernance(governance),
          spec: {
            dataFields: [...def.dataFields],
            formulas: [...def.formulas],
            measurementModels: [...def.measurementModels],
            coverage: def.coverage,
            validations: [...def.validations],
            uncertaintyParams: [...def.uncertaintyParams],
            certificateContent: def.certificateContent,
          },
          previewScenarios: [...template.previewScenarios],
        },
      ];
    });

    return entries;
  },
);

methodsRouter.get(
  "/:id/label",
  ...withLabPermission({ template: ["read"] }),
  async (c) => {
    const member = c.get("member");
    return await orgDb(member.organizationId).transaction(async (tx) => {
      const id = await requireMethodRouteId(
        c.req.param("id"),
        member.organizationId,
        tx,
      );

      const [method] = await tx
        .select({
          id: calibrationMethod.id,
          publicId: calibrationMethod.publicId,
          label: calibrationMethod.name,
        })
        .from(calibrationMethod)
        .where(
          and(
            eq(calibrationMethod.id, id),
            eq(calibrationMethod.organizationId, member.organizationId),
          ),
        )
        .limit(1);

      if (!method) {
        throw notFound("method_not_found", "Método não encontrado");
      }

      return c.json(method);
    });
  },
);

mount(methodsRouter, PREFIX, methodEndpoints.get, async (c, { params }) => {
  const member = c.get("member");
  return await orgDb(member.organizationId).transaction(async (tx) => {
    const id = await requireMethodRouteId(params.id, member.organizationId, tx);

    const [method] = await tx
      .select({
        id: calibrationMethod.id,
        publicId: calibrationMethod.publicId,
        organizationId: calibrationMethod.organizationId,
        name: calibrationMethod.name,
        description: calibrationMethod.description,
        version: calibrationMethod.version,
        status: calibrationMethod.status,
        assetTypeId: calibrationMethod.assetTypeId,
        assetTypeName: assetType.name,
        assetTypeSlug: assetType.slug,
        dataFields: calibrationMethod.dataFields,
        variableBindings: calibrationMethod.variableBindings,
        formulas: calibrationMethod.formulas,
        measurementModels: calibrationMethod.measurementModels,
        coverage: calibrationMethod.coverage,
        pooledRepeatabilities: calibrationMethod.pooledRepeatabilities,
        curveFits: calibrationMethod.curveFits,
        validations: calibrationMethod.validations,
        uncertaintyParams: calibrationMethod.uncertaintyParams,
        certificateContent: calibrationMethod.certificateContent,
        compiledMethod: calibrationMethod.compiledMethod,
        methodFingerprint: calibrationMethod.methodFingerprint,
        methodEngine: calibrationMethod.methodEngine,
        methodCompiledAt: calibrationMethod.methodCompiledAt,
        publicationEvidence: calibrationMethod.publicationEvidence,
        monteCarloValidation: calibrationMethod.monteCarloValidation,
        parentId: calibrationMethod.parentId,
        createdAt: calibrationMethod.createdAt,
        createdByName: user.name,
        technicalReviewedBy: calibrationMethod.technicalReviewedBy,
        technicalReviewedByName: technicalReviewerUser.name,
        publishedAt: calibrationMethod.publishedAt,
        approvedBy: calibrationMethod.approvedBy,
        approvedByName: approverUser.name,
        archivedAt: calibrationMethod.archivedAt,
      })
      .from(calibrationMethod)
      .leftJoin(assetType, eq(calibrationMethod.assetTypeId, assetType.id))
      .leftJoin(user, eq(calibrationMethod.createdBy, user.id))
      .leftJoin(
        technicalReviewerUser,
        eq(calibrationMethod.technicalReviewedBy, technicalReviewerUser.id),
      )
      .leftJoin(approverUser, eq(calibrationMethod.approvedBy, approverUser.id))
      .where(
        and(
          eq(calibrationMethod.id, id),
          eq(calibrationMethod.organizationId, member.organizationId),
        ),
      )
      .limit(1);

    if (!method) {
      throw notFound("method_not_found", "Método não encontrado");
    }

    return normalizeMethodRecord(method);
  });
});

mount(
  methodsRouter,
  PREFIX,
  methodEndpoints.create,
  async (c, { body: input }) => {
    const member = c.get("member");
    const session = c.get("session");
    const result = await withOrg(
      member.organizationId,
      requestActor(c),
      async (ctx) => {
        const [existing] = await ctx.o
          .select()
          .from(calibrationMethod)
          .where(
            and(
              eq(calibrationMethod.organizationId, member.organizationId),
              eq(calibrationMethod.name, input.name),
              eq(calibrationMethod.version, 1),
            ),
          )
          .limit(1);

        if (existing) {
          throw invalid(
            "method_name_taken",
            "Já existe um método com este nome",
          );
        }

        assertDimensionallyCoherent(input, methodEngine());

        const [newMethod] = await ctx.o
          .insert(calibrationMethod)
          .values({
            organizationId: member.organizationId,
            assetTypeId: input.assetTypeId || null,
            name: input.name,
            description: input.description || null,
            version: 1,
            status: "DRAFT",
            dataFields: input.dataFields,
            variableBindings: input.variableBindings,
            formulas: input.formulas,
            measurementModels: input.measurementModels,
            coverage: input.coverage ?? null,
            pooledRepeatabilities: input.pooledRepeatabilities,
            curveFits: input.curveFits,
            validations: input.validations,
            uncertaintyParams: input.uncertaintyParams,
            certificateContent: input.certificateContent ?? null,
            createdBy: session.user.id,
          })
          .returning();

        if (!newMethod) {
          throw new Error("Erro ao criar método");
        }

        await ctx.audit("method", newMethod.id, {
          action: "create",

          changes: { initial: input },
        });

        return newMethod;
      },
    );
    return result;
  },
);

mount(
  methodsRouter,
  PREFIX,
  methodEndpoints.fromTemplate,
  async (c, { body: input }) => {
    const member = c.get("member");
    const session = c.get("session");
    const template = listTemplates(input.language).find(
      (candidate) => candidate.key === input.templateKey,
    );
    if (!template) {
      throw notFound("template_not_found", "Template não encontrado");
    }

    const governance = template.governance;
    const acknowledgements = input.acknowledgements;
    const requiredActionRefs = (governance?.verificarItems ?? [])
      .filter((item) => item.severity === "action")
      .map((item) => item.ref)
      .filter((ref): ref is string => typeof ref === "string");
    const missingRefs = requiredActionRefs.filter(
      (ref) => !acknowledgements.acceptedVerificarRefs.includes(ref),
    );
    if (missingRefs.length > 0) {
      throw invalid(
        "template_acknowledgements_missing",
        "Reconhecimentos pendentes para itens a verificar de ação do modelo",
        { details: { missing: missingRefs } },
      );
    }

    const def = template.productDefinition;
    const name = input.name ?? def.name;

    let assetTypeId: number | null = input.assetTypeId ?? null;
    const result = await withOrg(
      member.organizationId,
      requestActor(c),
      async (ctx) => {
        if (assetTypeId === null && def.assetTypeSlug) {
          const [matchedAssetType] = await ctx.o
            .select({ id: assetType.id })
            .from(assetType)
            .where(eq(assetType.slug, def.assetTypeSlug))
            .limit(1);
          assetTypeId = matchedAssetType?.id ?? null;
        }

        const [existing] = await ctx.o
          .select()
          .from(calibrationMethod)
          .where(
            and(
              eq(calibrationMethod.organizationId, member.organizationId),
              eq(calibrationMethod.name, name),
              eq(calibrationMethod.version, 1),
            ),
          )
          .limit(1);

        if (existing) {
          throw invalid(
            "method_name_taken",
            "Já existe um método com este nome",
          );
        }

        assertDimensionallyCoherent(def, methodEngine());

        const [newMethod] = await ctx.o
          .insert(calibrationMethod)
          .values({
            organizationId: member.organizationId,
            assetTypeId,
            name,
            description: def.description ?? null,
            version: 1,
            status: "DRAFT",
            dataFields: def.dataFields,
            variableBindings: def.variableBindings,
            formulas: def.formulas,
            measurementModels: def.measurementModels,
            curveFits: def.curveFits,
            coverage: def.coverage,
            validations: def.validations,
            uncertaintyParams: def.uncertaintyParams,
            certificateContent: def.certificateContent,
            templateKey: template.key,
            templateVersion: template.templateVersion,
            createdBy: session.user.id,
          })
          .returning();

        if (!newMethod) {
          throw new Error("Erro ao criar método");
        }

        await ctx.audit("method", newMethod.id, {
          action: "create",
          changes: {
            fromTemplate: template.key,
            templateVersion: template.templateVersion,
            templateLanguage: template.language,
            acknowledgements,
            governanceSnapshot: governance
              ? {
                  sources: governance.sources,
                  verificarItems: governance.verificarItems,
                  omittedComponents: governance.omittedComponents,
                }
              : null,
          },
        });

        return newMethod;
      },
    );
    return result;
  },
);

mount(
  methodsRouter,
  PREFIX,
  methodEndpoints.update,
  async (c, { params, body: input }) => {
    const member = c.get("member");
    const result = await withOrg(
      member.organizationId,
      requestActor(c),
      async (ctx) => {
        const existing = await requireLabMethod(
          params.id,
          member.organizationId,
          ctx.o,
        );
        const id = existing.id;

        if (!METHOD_MACHINE.canTransition(existing.status, "edit")) {
          throw invalid(
            "method_not_editable",
            "Apenas métodos em rascunho podem ser editados",
          );
        }

        if (input.name && input.name !== existing.name) {
          const [duplicate] = await ctx.o
            .select()
            .from(calibrationMethod)
            .where(
              and(
                eq(calibrationMethod.organizationId, member.organizationId),
                eq(calibrationMethod.name, input.name),
                ne(calibrationMethod.id, id),
              ),
            )
            .limit(1);

          if (duplicate) {
            throw invalid(
              "method_name_taken",
              "Já existe um método com este nome",
            );
          }
        }

        const updateData: Record<string, unknown> = {};
        const changes: Record<string, { old: unknown; new: unknown }> = {};

        if (input.name !== undefined && input.name !== existing.name) {
          updateData.name = input.name;
          changes.name = { old: existing.name, new: input.name };
        }
        if (input.description !== undefined) {
          updateData.description = input.description || null;
          changes.description = {
            old: existing.description,
            new: input.description,
          };
        }
        if (input.assetTypeId !== undefined) {
          updateData.assetTypeId = input.assetTypeId || null;
          changes.assetTypeId = {
            old: existing.assetTypeId,
            new: input.assetTypeId,
          };
        }
        if (input.dataFields !== undefined) {
          updateData.dataFields = input.dataFields;
          changes.dataFields = {
            old: existing.dataFields,
            new: input.dataFields,
          };
        }
        if (input.variableBindings !== undefined) {
          updateData.variableBindings = input.variableBindings;
          changes.variableBindings = {
            old: existing.variableBindings,
            new: input.variableBindings,
          };
        }
        if (input.formulas !== undefined) {
          updateData.formulas = input.formulas;
          changes.formulas = { old: existing.formulas, new: input.formulas };
        }
        if (input.measurementModels !== undefined) {
          updateData.measurementModels = input.measurementModels;
          changes.measurementModels = {
            old: existing.measurementModels,
            new: input.measurementModels,
          };
        }
        if (input.coverage !== undefined) {
          updateData.coverage = input.coverage;
          changes.coverage = { old: existing.coverage, new: input.coverage };
        }
        if (input.curveFits !== undefined) {
          updateData.curveFits = input.curveFits;
          changes.curveFits = {
            old: existing.curveFits,
            new: input.curveFits,
          };
        }
        if (input.pooledRepeatabilities !== undefined) {
          updateData.pooledRepeatabilities = input.pooledRepeatabilities;
          changes.pooledRepeatabilities = {
            old: existing.pooledRepeatabilities,
            new: input.pooledRepeatabilities,
          };
        }
        if (input.validations !== undefined) {
          updateData.validations = input.validations;
          changes.validations = {
            old: existing.validations,
            new: input.validations,
          };
        }
        if (input.uncertaintyParams !== undefined) {
          updateData.uncertaintyParams = input.uncertaintyParams;
          changes.uncertaintyParams = {
            old: existing.uncertaintyParams,
            new: input.uncertaintyParams,
          };
        }
        if (input.certificateContent !== undefined) {
          updateData.certificateContent = input.certificateContent;
          changes.certificateContent = {
            old: existing.certificateContent,
            new: input.certificateContent,
          };
        }

        if (Object.keys(updateData).length === 0) {
          return existing;
        }

        assertDimensionallyCoherent(
          {
            dataFields: input.dataFields ?? existing.dataFields,
            variableBindings:
              input.variableBindings ?? existing.variableBindings,
            formulas: input.formulas ?? existing.formulas,
            measurementModels:
              input.measurementModels ?? existing.measurementModels,
          },
          methodEngine(),
        );

        updateData.compiledMethod = null;
        updateData.methodFingerprint = null;
        updateData.methodEngine = null;
        updateData.methodCompiledAt = null;
        updateData.publicationEvidence = null;
        updateData.monteCarloValidation = null;
        await ctx.o
          .update(methodMonteCarloRun)
          .set({ status: "CANCELLED", finishedAt: new Date() })
          .where(
            and(
              eq(methodMonteCarloRun.methodId, id),
              inArray(
                methodMonteCarloRun.status,
                ACTIVE_METHOD_MONTE_CARLO_RUN_STATUSES,
              ),
            ),
          );

        const [updated] = await ctx.o
          .update(calibrationMethod)
          .set(updateData)
          .where(
            and(
              eq(calibrationMethod.id, id),
              eq(calibrationMethod.status, existing.status),
            ),
          )
          .returning();
        if (!updated) {
          throw conflict(
            "status_transition_conflict",
            "O método mudou de status durante a operação. Recarregue e tente novamente.",
          );
        }

        await ctx.audit("method", id, { action: "update", changes });

        return updated;
      },
    );
    return result;
  },
);

function monteCarloRefusalText(refusal: MonteCarloWorkRefusal): string {
  switch (refusal.kind) {
    case "too_many_scenarios":
      return `Uma validação por Monte Carlo compara no máximo ${MONTE_CARLO_WORK_LIMITS.scenarios} cenários, e há ${refusal.count}`;
    case "too_many_rows":
      return `Uma validação por Monte Carlo aceita no máximo ${MONTE_CARLO_WORK_LIMITS.rowsPerTable} linhas por tabela em cada cenário, e há uma tabela com ${refusal.count}`;
    case "too_many_slots":
      return `Uma validação por Monte Carlo simula no máximo ${MONTE_CARLO_WORK_LIMITS.slots} resultados, e os cenários dão ${refusal.count}`;
    case "too_costly":
      return `O modelo “${refusal.model}” custa tanto por ensaio que a simulação não terminaria no tempo de uma validação (resultados nessa situação: ${refusal.count}). Simplifique a equação ou reduza os cenários`;
  }
}

function monteCarloTooMuchWork(refusal: MonteCarloWorkRefusal) {
  return invalid(
    "method_monte_carlo_too_much_work",
    monteCarloRefusalText(refusal),
    { details: { ...refusal } },
  );
}

function pricedMonteCarloResults(
  method: Parameters<typeof storedMethodDraft>[0],
  previewScenarios: MethodPreviewScenario[],
): number {
  const engine = methodEngine();
  const compiled = compileMethodDraft(storedMethodDraft(method), {
    engine,
    requirePublishable: true,
    previewScenarios,
    includePreviewScenariosInFingerprint: false,
  });
  if (!compiled.ok) {
    throw invalid(
      "method_monte_carlo_not_compiled",
      "O método não compila com os cenários da validação: corrija o que a compilação aponta e peça de novo",
    );
  }
  const { slots } = monteCarloSlots(compiled.method, previewScenarios, engine);
  const price = priceMonteCarloSlots(slots, engine);
  if (!price.ok) throw monteCarloTooMuchWork(price.refusal);
  return slots.length;
}

function monteCarloRunView(run: typeof methodMonteCarloRun.$inferSelect) {
  return {
    id: run.id,
    status: run.status,
    slots: run.slots,
    slotsDone: run.slotsDone,
    maximumSeconds:
      run.slots === null ? null : monteCarloMaximumSeconds(run.slots),
    verdict: run.verdict,
    failure: run.failure,
    requestedAt: run.requestedAt.toISOString(),
    startedAt: run.startedAt?.toISOString() ?? null,
    deadlineAt: run.deadlineAt?.toISOString() ?? null,
    finishedAt: run.finishedAt?.toISOString() ?? null,
  };
}

mount(
  methodsRouter,
  PREFIX,
  methodEndpoints.validateMonteCarlo,
  async (c, { params }) => {
    const member = c.get("member");
    const session = c.get("session");
    const body = toRecord(await c.req.json().catch(() => ({})));
    return await withOrg(
      member.organizationId,
      requestActor(c),
      async (ctx) => {
        const existing = await requireLabMethod(
          params.id,
          member.organizationId,
          ctx.o,
        );
        if (existing.status === "PUBLISHED" || existing.status === "ARCHIVED") {
          throw invalid(
            "method_not_editable",
            "A validação por Monte Carlo é feita antes da aprovação do método",
          );
        }
        const previewScenarios = resolvePublicationPreviewScenarios(
          isRecord(body.sampleData) ? body.sampleData : undefined,
          existing.publicationEvidence,
          existing.methodFingerprint,
        );
        if (!previewScenarios || previewScenarios.length === 0) {
          throw invalid(
            "method_monte_carlo_no_scenarios",
            "Não há cenário de pré-visualização para validar: envie o método para aprovação ou informe os dados de exemplo",
          );
        }
        const refusal = monteCarloScenarioRefusal(previewScenarios);
        if (refusal !== null) throw monteCarloTooMuchWork(refusal);
        const active = await ctx.o
          .select({
            id: methodMonteCarloRun.id,
            methodId: methodMonteCarloRun.methodId,
          })
          .from(methodMonteCarloRun)
          .where(
            inArray(
              methodMonteCarloRun.status,
              ACTIVE_METHOD_MONTE_CARLO_RUN_STATUSES,
            ),
          );
        if (active.some((run) => run.methodId === existing.id)) {
          throw conflict(
            "method_monte_carlo_running",
            "Já há uma validação por Monte Carlo deste método em andamento",
          );
        }
        if (active.length > 0) {
          throw conflict(
            "method_monte_carlo_lab_busy",
            "Outra validação por Monte Carlo deste laboratório está em andamento: cada laboratório valida um método por vez. Tente de novo quando ela terminar",
          );
        }
        const slots = pricedMonteCarloResults(existing, previewScenarios);
        const [run] = await ctx.o
          .insert(methodMonteCarloRun)
          .values({
            organizationId: member.organizationId,
            methodId: existing.id,
            status: METHOD_MONTE_CARLO_RUN_MACHINE.requireTransition(
              null,
              "request",
              "QUEUED",
            ),
            contentFingerprint: methodContentFingerprint(existing),
            scenarios: previewScenarios,
            slots,
            requestedBy: session.user.id,
          })
          .returning();
        if (!run) {
          throw conflict(
            "method_monte_carlo_running",
            "Já há uma validação por Monte Carlo deste método em andamento",
          );
        }
        await ctx.emit({
          type: "METHOD_MONTE_CARLO_VALIDATION",
          runId: run.id,
          organizationId: member.organizationId,
        });
        await ctx.audit("method", existing.id, {
          action: "monte_carlo_validation_requested",
          changes: { runId: run.id, scenarios: previewScenarios.length },
        });
        return monteCarloRunView(run);
      },
    );
  },
);

mount(
  methodsRouter,
  PREFIX,
  methodEndpoints.monteCarloRun,
  async (c, { params }) => {
    const member = c.get("member");
    return await withOrg(
      member.organizationId,
      requestActor(c),
      async (ctx) => {
        const existing = await requireLabMethod(
          params.id,
          member.organizationId,
          ctx.o,
        );
        const [run] = await ctx.o
          .select()
          .from(methodMonteCarloRun)
          .where(eq(methodMonteCarloRun.methodId, existing.id))
          .orderBy(desc(methodMonteCarloRun.id))
          .limit(1);
        return run ? monteCarloRunView(run) : null;
      },
    );
  },
);

const UNEXAMINED_DOUBT_SCAN_LIMIT = 500;

mount(
  methodsRouter,
  PREFIX,
  methodEndpoints.unexaminedDoubtCalibrations,
  async (c, { params }) => {
    const member = c.get("member");
    return await withOrg(
      member.organizationId,
      requestActor(c),
      async (ctx) => {
        const existing = await requireLabMethod(
          params.id,
          member.organizationId,
          ctx.o,
        );
        const jobs = await ctx.o
          .select({
            publicId: calibrationJob.publicId,
            code: calibrationJob.jobId,
            status: calibrationJob.status,
            results: calibrationJob.results,
          })
          .from(calibrationJob)
          .where(
            sql`(${calibrationJob.methodSnapshot} ->> 'methodId')::integer = ${existing.id}`,
          )
          .orderBy(desc(calibrationJob.id))
          .limit(UNEXAMINED_DOUBT_SCAN_LIMIT);
        return jobs.flatMap((job) => {
          const doubts = unexaminedFirstOrderDoubtCodes(
            job.results,
            existing.publicationEvidence,
          );
          return doubts.length === 0
            ? []
            : [
                {
                  publicId: job.publicId,
                  code: job.code,
                  status: job.status,
                  doubts,
                },
              ];
        });
      },
    );
  },
);

mount(
  methodsRouter,
  PREFIX,
  methodEndpoints.cancelMonteCarlo,
  async (c, { params }) => {
    const member = c.get("member");
    return await withOrg(
      member.organizationId,
      requestActor(c),
      async (ctx) => {
        const existing = await requireLabMethod(
          params.id,
          member.organizationId,
          ctx.o,
        );
        const [active] = await ctx.o
          .select()
          .from(methodMonteCarloRun)
          .where(
            and(
              eq(methodMonteCarloRun.methodId, existing.id),
              inArray(
                methodMonteCarloRun.status,
                ACTIVE_METHOD_MONTE_CARLO_RUN_STATUSES,
              ),
            ),
          );
        if (!active) {
          throw conflict(
            "method_monte_carlo_not_running",
            "Não há validação por Monte Carlo deste método em andamento",
          );
        }
        const [cancelled] = await ctx.o
          .update(methodMonteCarloRun)
          .set({
            status: METHOD_MONTE_CARLO_RUN_MACHINE.requireTransition(
              active.status,
              "cancel",
              "CANCELLED",
            ),
            finishedAt: new Date(),
          })
          .where(
            and(
              eq(methodMonteCarloRun.id, active.id),
              eq(methodMonteCarloRun.status, active.status),
            ),
          )
          .returning();
        if (!cancelled) {
          throw conflict(
            "method_monte_carlo_not_running",
            "A validação por Monte Carlo terminou antes do cancelamento. Recarregue a página",
          );
        }
        await ctx.audit("method", existing.id, {
          action: "monte_carlo_validation_cancelled",
          changes: { runId: cancelled.id },
        });
        return monteCarloRunView(cancelled);
      },
    );
  },
);

mount(
  methodsRouter,
  PREFIX,
  methodEndpoints.requestApproval,
  async (c, { params }) => {
    const member = c.get("member");
    const session = c.get("session");
    const result = await withOrg(
      member.organizationId,
      requestActor(c),
      async (ctx) => {
        const existing = await requireLabMethod(
          params.id,
          member.organizationId,
          ctx.o,
        );
        const id = existing.id;

        if (
          !METHOD_MACHINE.canTransition(existing.status, "request_approval")
        ) {
          throw invalid(
            "method_not_submittable",
            "Apenas rascunhos podem ser enviados para aprovação",
          );
        }

        if (!existing.dataFields || existing.dataFields.length === 0) {
          throw invalid(
            "method_has_no_inputs",
            "Método deve ter pelo menos um campo de entrada",
          );
        }

        const body = toRecord(await c.req.json().catch(() => ({})));
        const previewScenarios = buildAdhocPreviewScenarios(
          isRecord(body.sampleData) ? body.sampleData : undefined,
        );
        const compileResult = compileDraftWithEngine(
          methodRecordToDraft(existing),
          methodEngine(),
          {
            requirePublishable: true,
            previewScenarios,
            includePreviewScenariosInFingerprint: false,
          },
        );
        if (!compileResult.ok) {
          throw methodCompileFailure(compileResult.diagnostics);
        }
        const uncertaintyDiagnostics = unmodeledUncertaintyDiagnostics({
          uncertaintyParams: existing.uncertaintyParams,
          compiledMethod: compileResult.method,
        });
        if (uncertaintyDiagnostics.length > 0) {
          throw methodCompileFailure(uncertaintyDiagnostics);
        }
        assertDimensionallyCoherent(existing, methodEngine());
        assertConformityDeclared(existing);

        const [updated] = await ctx.o
          .update(calibrationMethod)
          .set({
            status: METHOD_MACHINE.requireTargetOf(
              existing.status,
              "request_approval",
            ),
            technicalReviewedBy: null,
            approvedBy: null,
            publishedAt: null,
            publishedBy: null,
            compiledMethod: compileResult.method,
            methodFingerprint: compileResult.method.methodFingerprint,
            methodEngine: compileResult.method.engine,
            methodCompiledAt: new Date(),
            publicationEvidence: buildReviewPreviewEvidence({
              compiledMethod: compileResult.method,
              previewScenarios,
              previewResults: compileResult.previewResults,
              diagnostics: compileResult.diagnostics,
              compiledBy: session.user.id,
            }),
          })
          .where(
            and(
              eq(calibrationMethod.id, id),
              eq(calibrationMethod.status, existing.status),
            ),
          )
          .returning();
        if (!updated) {
          throw conflict(
            "status_transition_conflict",
            "O método mudou de status durante a operação. Recarregue e tente novamente.",
          );
        }

        await ctx.audit("method", id, {
          action: "request_approval",

          changes: {
            status: { old: "DRAFT", new: "PENDING_APPROVAL" },
            methodFingerprint: {
              old: existing.methodFingerprint,
              new: compileResult.method.methodFingerprint,
            },
          },
        });

        return updated;
      },
    );
    return result;
  },
);

mount(
  methodsRouter,
  PREFIX,
  methodEndpoints.technicalReview,
  [requireRole(["admin"])],
  async (c, { params }) => {
    const member = c.get("member");
    const session = c.get("session");
    const result = await withOrg(
      member.organizationId,
      requestActor(c),
      async (ctx) => {
        const existing = await requireLabMethod(
          params.id,
          member.organizationId,
          ctx.o,
        );
        const id = existing.id;

        if (
          !METHOD_MACHINE.canTransition(existing.status, "technical_review")
        ) {
          throw invalid(
            "method_not_reviewable",
            "Apenas métodos pendentes podem ser revisados",
          );
        }

        const [updated] = await ctx.o
          .update(calibrationMethod)
          .set({
            status: METHOD_MACHINE.requireTargetOf(
              existing.status,
              "technical_review",
            ),
            technicalReviewedBy: session.user.id,
          })
          .where(
            and(
              eq(calibrationMethod.id, id),
              eq(calibrationMethod.status, existing.status),
            ),
          )
          .returning();
        if (!updated) {
          throw conflict(
            "status_transition_conflict",
            "O método mudou de status durante a operação. Recarregue e tente novamente.",
          );
        }

        await ctx.audit("method", id, {
          action: "technical_review",

          changes: {
            status: { old: "PENDING_APPROVAL", new: "TECHNICAL_REVIEWED" },
            technicalReviewedBy: { old: null, new: session.user.id },
          },
        });

        return updated;
      },
    );
    return result;
  },
);

mount(
  methodsRouter,
  PREFIX,
  methodEndpoints.qualityApprove,
  [requireRole(["owner"])],
  async (c, { params }) => {
    const member = c.get("member");
    const session = c.get("session");
    const result = await withOrg(
      member.organizationId,
      requestActor(c),
      async (ctx) => {
        const existing = await requireLabMethod(
          params.id,
          member.organizationId,
          ctx.o,
        );
        const id = existing.id;

        if (!METHOD_MACHINE.canTransition(existing.status, "publish")) {
          throw invalid(
            "method_not_publishable",
            "Apenas métodos revisados podem ser aprovados",
          );
        }

        if (!existing.technicalReviewedBy) {
          throw invalid(
            "method_review_required",
            "Revisão técnica obrigatória antes da aprovação",
          );
        }

        if (existing.technicalReviewedBy === session.user.id) {
          throw invalid(
            "self_approval_blocked",
            "Revisão técnica e aprovação de qualidade devem ser feitas por usuários diferentes",
          );
        }

        if (!existing.dataFields || existing.dataFields.length === 0) {
          throw invalid(
            "method_has_no_inputs",
            "Método deve ter pelo menos um campo de entrada",
          );
        }

        const body = toRecord(await c.req.json().catch(() => ({})));
        const publishDraft = methodRecordToDraft({
          ...existing,
          status: "PUBLISHED",
        });
        const previewScenarios = resolvePublicationPreviewScenarios(
          isRecord(body.sampleData) ? body.sampleData : undefined,
          existing.publicationEvidence,
          existing.methodFingerprint,
        );
        const compileResult = compileDraftWithEngine(
          publishDraft,
          methodEngine(),
          {
            requirePublishable: true,
            previewScenarios,
            includePreviewScenariosInFingerprint: false,
          },
        );
        if (!compileResult.ok) {
          throw methodCompileFailure(compileResult.diagnostics);
        }
        const uncertaintyDiagnostics = unmodeledUncertaintyDiagnostics({
          uncertaintyParams: existing.uncertaintyParams,
          compiledMethod: compileResult.method,
        });
        if (uncertaintyDiagnostics.length > 0) {
          throw methodCompileFailure(uncertaintyDiagnostics);
        }
        assertDimensionallyCoherent(existing, methodEngine());
        assertConformityDeclared(existing);
        const confirmedFinding = assertMonteCarloValidated({
          stored: existing.monteCarloValidation,
          compiledMethod: compileResult.method,
          previewResults: compileResult.previewResults,
          previewScenarios,
          findingConfirmed: body.confirmsMonteCarloFinding === true,
        });
        const monteCarloConfirmation =
          confirmedFinding === null
            ? null
            : {
                finding: confirmedFinding,
                confirmedBy: session.user.id,
                confirmedAt: new Date().toISOString(),
              };
        const publicationEvidence = buildPublicationEvidence({
          methodId: existing.id,
          version: existing.version,
          compiledMethod: compileResult.method,
          previewScenarios,
          previewResults: compileResult.previewResults,
          diagnostics: compileResult.diagnostics,
          reviewedBy: existing.technicalReviewedBy,
          publishedBy: session.user.id,
          reasonForChange:
            typeof body.reasonForChange === "string"
              ? body.reasonForChange
              : null,
          certificateContent: existing.certificateContent,
          uncertaintyParams: existing.uncertaintyParams,
          measurementModels: existing.measurementModels,
          monteCarloValidation: existing.monteCarloValidation,
          monteCarloConfirmation,
          examinedFirstOrderDoubts: examinedFirstOrderDoubtCodes({
            stored: existing.monteCarloValidation,
            methodFingerprint: compileResult.method.methodFingerprint,
            engine: methodEngineIdentity(methodEngine()),
            previewScenarios: previewScenarios ?? [],
            previewResults: compileResult.previewResults,
          }),
        });

        await ctx.o
          .update(calibrationMethod)
          .set({
            status: METHOD_MACHINE.requireTargetOf("PUBLISHED", "supersede"),
            archivedAt: new Date(),
          })
          .where(
            and(
              eq(calibrationMethod.organizationId, member.organizationId),
              eq(calibrationMethod.name, existing.name),
              inArray(
                calibrationMethod.status,
                METHOD_MACHINE.allowedFrom("supersede"),
              ),
              ne(calibrationMethod.id, id),
            ),
          );

        const [published] = await ctx.o
          .update(calibrationMethod)
          .set({
            status: METHOD_MACHINE.requireTargetOf(existing.status, "publish"),
            publishedAt: new Date(),
            publishedBy: session.user.id,
            approvedBy: session.user.id,
            compiledMethod: compileResult.method,
            methodFingerprint: compileResult.method.methodFingerprint,
            methodEngine: compileResult.method.engine,
            methodCompiledAt: new Date(),
            publicationEvidence,
          })
          .where(
            and(
              eq(calibrationMethod.id, id),
              eq(calibrationMethod.status, existing.status),
            ),
          )
          .returning();
        if (!published) {
          throw conflict(
            "status_transition_conflict",
            "O método mudou de status durante a operação. Recarregue e tente novamente.",
          );
        }

        await ctx.audit("method", id, {
          action: "quality_approve",

          changes: {
            status: { old: "TECHNICAL_REVIEWED", new: "PUBLISHED" },
            methodFingerprint: {
              old: existing.methodFingerprint,
              new: compileResult.method.methodFingerprint,
            },
            ...(monteCarloConfirmation === null
              ? {}
              : { monteCarloConfirmation: monteCarloConfirmation.finding }),
          },
        });

        return published;
      },
    );
    return result;
  },
);

mount(
  methodsRouter,
  PREFIX,
  methodEndpoints.returnToDraft,
  [requireRole(["admin", "owner"])],
  async (c, { params, body: { reason } }) => {
    const member = c.get("member");
    const result = await withOrg(
      member.organizationId,
      requestActor(c),
      async (ctx) => {
        const existing = await requireLabMethod(
          params.id,
          member.organizationId,
          ctx.o,
        );
        const id = existing.id;

        if (!METHOD_MACHINE.canTransition(existing.status, "return_to_draft")) {
          throw invalid(
            "method_not_returnable",
            "Apenas métodos em aprovação podem retornar ao rascunho",
          );
        }

        const [updated] = await ctx.o
          .update(calibrationMethod)
          .set({
            status: METHOD_MACHINE.requireTargetOf(
              existing.status,
              "return_to_draft",
            ),
            technicalReviewedBy: null,
            approvedBy: null,
            publishedAt: null,
            publishedBy: null,
            compiledMethod: null,
            methodFingerprint: null,
            methodEngine: null,
            methodCompiledAt: null,
            publicationEvidence: null,
            monteCarloValidation: null,
          })
          .where(
            and(
              eq(calibrationMethod.id, id),
              eq(calibrationMethod.status, existing.status),
            ),
          )
          .returning();
        if (!updated) {
          throw conflict(
            "status_transition_conflict",
            "O método mudou de status durante a operação. Recarregue e tente novamente.",
          );
        }

        await ctx.audit("method", id, {
          action: "return_to_draft",

          changes: { status: { old: existing.status, new: "DRAFT" } },
          reason,
        });

        return updated;
      },
    );
    return result;
  },
);

mount(
  methodsRouter,
  PREFIX,
  methodEndpoints.publishDraft,
  [requireRole(["owner"])],
  async (c, { params }) => {
    const member = c.get("member");
    const session = c.get("session");
    const result = await withOrg(
      member.organizationId,
      requestActor(c),
      async (ctx) => {
        const existing = await requireLabMethod(
          params.id,
          member.organizationId,
          ctx.o,
        );
        const id = existing.id;

        if (!METHOD_MACHINE.canTransition(existing.status, "publish")) {
          throw invalid(
            "method_not_publishable",
            "Apenas métodos revisados podem ser publicados",
          );
        }

        if (!existing.technicalReviewedBy) {
          throw invalid(
            "method_review_required",
            "Revisão técnica obrigatória antes da publicação",
          );
        }

        if (existing.technicalReviewedBy === session.user.id) {
          throw invalid(
            "self_approval_blocked",
            "Revisão técnica e publicação devem ser feitas por usuários diferentes",
          );
        }

        if (!existing.dataFields || existing.dataFields.length === 0) {
          throw invalid(
            "method_has_no_inputs",
            "Método deve ter pelo menos um campo de entrada",
          );
        }

        const body = toRecord(await c.req.json().catch(() => ({})));
        const publishDraft = methodRecordToDraft({
          ...existing,
          status: "PUBLISHED",
        });
        const previewScenarios = resolvePublicationPreviewScenarios(
          isRecord(body.sampleData) ? body.sampleData : undefined,
          existing.publicationEvidence,
          existing.methodFingerprint,
        );
        const compileResult = compileDraftWithEngine(
          publishDraft,
          methodEngine(),
          {
            requirePublishable: true,
            previewScenarios,
            includePreviewScenariosInFingerprint: false,
          },
        );
        if (!compileResult.ok) {
          throw methodCompileFailure(compileResult.diagnostics);
        }
        const uncertaintyDiagnostics = unmodeledUncertaintyDiagnostics({
          uncertaintyParams: existing.uncertaintyParams,
          compiledMethod: compileResult.method,
        });
        if (uncertaintyDiagnostics.length > 0) {
          throw methodCompileFailure(uncertaintyDiagnostics);
        }
        assertDimensionallyCoherent(existing, methodEngine());
        assertConformityDeclared(existing);
        const confirmedFinding = assertMonteCarloValidated({
          stored: existing.monteCarloValidation,
          compiledMethod: compileResult.method,
          previewResults: compileResult.previewResults,
          previewScenarios,
          findingConfirmed: body.confirmsMonteCarloFinding === true,
        });
        const monteCarloConfirmation =
          confirmedFinding === null
            ? null
            : {
                finding: confirmedFinding,
                confirmedBy: session.user.id,
                confirmedAt: new Date().toISOString(),
              };
        const publicationEvidence = buildPublicationEvidence({
          methodId: existing.id,
          version: existing.version,
          compiledMethod: compileResult.method,
          previewScenarios,
          previewResults: compileResult.previewResults,
          diagnostics: compileResult.diagnostics,
          reviewedBy: existing.technicalReviewedBy,
          publishedBy: session.user.id,
          reasonForChange:
            typeof body.reasonForChange === "string"
              ? body.reasonForChange
              : null,
          certificateContent: existing.certificateContent,
          uncertaintyParams: existing.uncertaintyParams,
          measurementModels: existing.measurementModels,
          monteCarloValidation: existing.monteCarloValidation,
          monteCarloConfirmation,
          examinedFirstOrderDoubts: examinedFirstOrderDoubtCodes({
            stored: existing.monteCarloValidation,
            methodFingerprint: compileResult.method.methodFingerprint,
            engine: methodEngineIdentity(methodEngine()),
            previewScenarios: previewScenarios ?? [],
            previewResults: compileResult.previewResults,
          }),
        });

        await ctx.o
          .update(calibrationMethod)
          .set({
            status: METHOD_MACHINE.requireTargetOf("PUBLISHED", "supersede"),
            archivedAt: new Date(),
          })
          .where(
            and(
              eq(calibrationMethod.organizationId, member.organizationId),
              eq(calibrationMethod.name, existing.name),
              inArray(
                calibrationMethod.status,
                METHOD_MACHINE.allowedFrom("supersede"),
              ),
              ne(calibrationMethod.id, id),
            ),
          );

        const [published] = await ctx.o
          .update(calibrationMethod)
          .set({
            status: METHOD_MACHINE.requireTargetOf(existing.status, "publish"),
            publishedAt: new Date(),
            publishedBy: session.user.id,
            approvedBy: session.user.id,
            compiledMethod: compileResult.method,
            methodFingerprint: compileResult.method.methodFingerprint,
            methodEngine: compileResult.method.engine,
            methodCompiledAt: new Date(),
            publicationEvidence,
          })
          .where(
            and(
              eq(calibrationMethod.id, id),
              eq(calibrationMethod.status, existing.status),
            ),
          )
          .returning();
        if (!published) {
          throw conflict(
            "status_transition_conflict",
            "O método mudou de status durante a operação. Recarregue e tente novamente.",
          );
        }

        await ctx.audit("method", id, {
          action: "publish",

          changes: {
            status: { old: existing.status, new: "PUBLISHED" },
            methodFingerprint: {
              old: existing.methodFingerprint,
              new: compileResult.method.methodFingerprint,
            },
            ...(monteCarloConfirmation === null
              ? {}
              : { monteCarloConfirmation: monteCarloConfirmation.finding }),
          },
        });

        return published;
      },
    );
    return result;
  },
);

mount(methodsRouter, PREFIX, methodEndpoints.archive, async (c, { params }) => {
  const member = c.get("member");
  const result = await withOrg(
    member.organizationId,
    requestActor(c),
    async (ctx) => {
      const existing = await requireLabMethod(
        params.id,
        member.organizationId,
        ctx.o,
      );
      const id = existing.id;

      if (!METHOD_MACHINE.canTransition(existing.status, "archive")) {
        throw invalid(
          "method_not_archivable",
          "Apenas métodos publicados podem ser arquivados",
        );
      }

      const [archived] = await ctx.o
        .update(calibrationMethod)
        .set({
          status: METHOD_MACHINE.requireTargetOf(existing.status, "archive"),
          archivedAt: new Date(),
        })
        .where(
          and(
            eq(calibrationMethod.id, id),
            eq(calibrationMethod.status, existing.status),
          ),
        )
        .returning();
      if (!archived) {
        throw conflict(
          "status_transition_conflict",
          "O método mudou de status durante a operação. Recarregue e tente novamente.",
        );
      }

      await ctx.audit("method", id, {
        action: "archive",

        changes: { status: { old: "PUBLISHED", new: "ARCHIVED" } },
      });

      return archived;
    },
  );
  return result;
});

mount(
  methodsRouter,
  PREFIX,
  methodEndpoints.createNewVersion,
  async (c, { params }) => {
    const member = c.get("member");
    const session = c.get("session");
    const result = await withOrg(
      member.organizationId,
      requestActor(c),
      async (ctx) => {
        const existing = await requireLabMethod(
          params.id,
          member.organizationId,
          ctx.o,
        );

        if (existing.status !== "PUBLISHED") {
          throw invalid(
            "method_not_versionable",
            "Novas versões so podem ser criadas a partir de métodos publicados",
          );
        }

        const [existingDraft] = await ctx.o
          .select()
          .from(calibrationMethod)
          .where(
            and(
              eq(calibrationMethod.organizationId, member.organizationId),
              eq(calibrationMethod.name, existing.name),
              eq(calibrationMethod.status, "DRAFT"),
            ),
          )
          .limit(1);

        if (existingDraft) {
          throw invalid(
            "method_draft_exists",
            "Já existe um rascunho para este método. Edite o rascunho existente ou exclua-o antes de criar uma nova versão.",
            { details: { existingDraftId: existingDraft.id } },
          );
        }

        const [maxVersion] = await ctx.o
          .select({ maxVersion: calibrationMethod.version })
          .from(calibrationMethod)
          .where(
            and(
              eq(calibrationMethod.organizationId, member.organizationId),
              eq(calibrationMethod.name, existing.name),
            ),
          )
          .orderBy(desc(calibrationMethod.version))
          .limit(1);

        const newVersion = (maxVersion?.maxVersion || existing.version) + 1;

        const [newMethod] = await ctx.o
          .insert(calibrationMethod)
          .values({
            organizationId: member.organizationId,
            assetTypeId: existing.assetTypeId,
            name: existing.name,
            description: existing.description,
            version: newVersion,
            status: "DRAFT",
            dataFields: existing.dataFields,
            variableBindings: existing.variableBindings ?? [],
            formulas: existing.formulas,
            measurementModels: existing.measurementModels ?? [],
            coverage: existing.coverage,
            pooledRepeatabilities: existing.pooledRepeatabilities ?? [],
            curveFits: existing.curveFits ?? [],
            validations: normalizeMethodValidationsInput(existing.validations),
            uncertaintyParams: existing.uncertaintyParams,
            certificateContent: existing.certificateContent,
            parentId: existing.id,
            createdBy: session.user.id,
          })
          .returning();

        if (!newMethod) {
          throw new Error("Erro ao criar nova versão");
        }

        await ctx.audit("method", newMethod.id, {
          action: "new_version",

          changes: {
            parentId: existing.id,
            parentVersion: existing.version,
            newVersion,
          },
        });

        return normalizeMethodRecord(newMethod);
      },
    );
    return result;
  },
);

methodsRouter.delete(
  "/:id",
  ...withLabPermission({ template: ["delete"] }),
  async (c) => {
    const member = c.get("member");
    const result = await withOrg(
      member.organizationId,
      requestActor(c),
      async (ctx) => {
        const existing = await requireLabMethod(
          c.req.param("id"),
          member.organizationId,
          ctx.o,
        );
        const id = existing.id;

        if (!isMethodDraft(existing.status)) {
          throw invalid(
            "method_not_deletable",
            "Apenas rascunhos podem ser excluidos. métodos publicados devem ser arquivados.",
          );
        }

        await ctx.audit("method", id, {
          action: "delete",

          changes: { method: { old: existing, new: null } },
        });

        await ctx.o
          .delete(calibrationMethod)
          .where(eq(calibrationMethod.id, id));

        return { success: true };
      },
    );
    return c.json(result, 200);
  },
);

methodsRouter.get(
  "/:id/versions",
  ...withLabPermission({ template: ["read"] }),
  async (c) => {
    const member = c.get("member");
    return await orgDb(member.organizationId).transaction(async (tx) => {
      const id = await requireMethodRouteId(
        c.req.param("id"),
        member.organizationId,
        tx,
      );

      const [method] = await tx
        .select({ name: calibrationMethod.name })
        .from(calibrationMethod)
        .where(
          and(
            eq(calibrationMethod.id, id),
            eq(calibrationMethod.organizationId, member.organizationId),
          ),
        )
        .limit(1);

      if (!method) {
        throw notFound("method_not_found", "Método não encontrado");
      }

      const versions = await tx
        .select({
          id: calibrationMethod.id,
          publicId: calibrationMethod.publicId,
          version: calibrationMethod.version,
          status: calibrationMethod.status,
          createdAt: calibrationMethod.createdAt,
          publishedAt: calibrationMethod.publishedAt,
          archivedAt: calibrationMethod.archivedAt,
        })
        .from(calibrationMethod)
        .where(
          and(
            eq(calibrationMethod.organizationId, member.organizationId),
            eq(calibrationMethod.name, method.name),
          ),
        )
        .orderBy(desc(calibrationMethod.version));

      return c.json({ data: versions });
    });
  },
);

mount(methodsRouter, PREFIX, methodEndpoints.audit, async (c, { params }) => {
  const member = c.get("member");
  return await orgDb(member.organizationId).transaction(async (tx) => {
    const id = await requireMethodRouteId(params.id, member.organizationId, tx);

    const [method] = await tx
      .select({ id: calibrationMethod.id })
      .from(calibrationMethod)
      .where(
        and(
          eq(calibrationMethod.id, id),
          eq(calibrationMethod.organizationId, member.organizationId),
        ),
      )
      .limit(1);

    if (!method) {
      throw notFound("method_not_found", "Método não encontrado");
    }

    const logs = await tx
      .select({
        id: methodAuditLog.id,
        action: methodAuditLog.action,
        changes: methodAuditLog.changes,
        performedAt: methodAuditLog.performedAt,
        performedByName: user.name,
        reason: methodAuditLog.reason,
      })
      .from(methodAuditLog)
      .leftJoin(user, eq(methodAuditLog.performedBy, user.id))
      .where(eq(methodAuditLog.methodId, id))
      .orderBy(desc(methodAuditLog.performedAt));

    return { data: logs };
  });
});

mountMethodValidationRecord(methodsRouter, PREFIX);
