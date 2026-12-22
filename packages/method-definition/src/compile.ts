import { compileCurveFits } from "./curve-fit";
import { validatePhaseBlocks } from "./phase-blocks";
import type { MethodDiagnosticCode } from "./diagnostic-codes";
import type {
  DecimalText,
  FormulaCheckResult,
  Outcome,
  SyntaxNode,
} from "@calibra-facil/math-engine";
import { isPositiveDecimal } from "@calibra-facil/shared";
import {
  coverageBindings,
  validateCoverage,
  validateFixedCoverageFactors,
} from "./coverage";
import { validateInputRoles } from "./input-roles";
import { validateReportingRoles } from "./reporting-roles";
import { splitComparison } from "./criteria";
import {
  degreesOfFreedomDiagnostics,
  type FormulaTree,
} from "./degrees-of-freedom";
import { readDecimal } from "./decimal";
import { errorDiagnostic, hasErrors } from "./diagnostics";
import { engineFailureOf, methodEngineIdentity } from "./engine";
import {
  canonicalAggregateText,
  parseAggregates,
  reductionText,
  renameIdentifiers,
  replaceAggregates,
  type AggregateCall,
  bindIdentifiers,
} from "./expression";
import { canonicalJson, fingerprintJson } from "./fingerprint";
import {
  buildMethodNamespace,
  isRowScopedReference,
  isSeriesName,
  resolveAggregateItem,
  resolveDirect,
  type MethodNamespace,
  type OwnerKind,
} from "./namespace";
import { jointGroups } from "./links";
import { parseMethodDraft } from "./normalize";
import { activationOf, orderSteps } from "./plan";
import { runMethodPreview } from "./preview";
import { deepFreezeJsonLike } from "./safety";
import {
  METHOD_DEFINITION_CORE_VERSION,
  type CompiledBound,
  type CompiledCoverage,
  type CompiledFormulaDefinition,
  type CompiledMeasurementModelDefinition,
  type CompiledMethod,
  type CompiledQuantity,
  type CompiledRelationship,
  type CompiledUncertainty,
  type CompiledValue,
  type CompileMethodOptions,
  type CompileMethodResult,
  type EvaluationPlan,
  type MethodDiagnostic,
  type MethodDraft,
  type MethodMeasurementModel,
  type MethodPooledRepeatability,
  type MethodQuantity,
  type MethodValue,
  type NormalizedAcceptanceCriterion,
  type PlanActivation,
  type PlanCriterion,
  type PlanListItem,
  type PlanOrigin,
  type PlanReference,
  type PlanScope,
  type PlanStep,
  type QuantitySource,
} from "./types";

type Owner = {
  readonly kind: OwnerKind;
  readonly key: string;
  readonly stepName: string;
  readonly scope: PlanScope;
  readonly activation?: PlanActivation;
  readonly origin: PlanOrigin;
  readonly path: string;
  readonly failureCode: MethodDiagnosticCode;
  readonly subject: string;
};

type PreparedExpression = {
  readonly owner: Owner;
  readonly evaluationId: number;
  readonly displayId?: number;
  readonly series: readonly { placeholder: string; call: AggregateCall }[];
  readonly displayCalls: readonly {
    placeholder: string;
    call: AggregateCall;
  }[];
  readonly fixedItemNames: readonly string[];
};

type FinishedExpression = {
  readonly owner: Owner;
  readonly tree: SyntaxNode;
  readonly roundedNames: ReadonlySet<string>;
  readonly normalForm: string;
  readonly evaluationNormalForm: string;
  readonly variables: string[];
  readonly references: Record<string, PlanReference>;
  readonly steps: PlanStep[];
  readonly dependsOnModels: boolean;
};

type CompileContext = {
  readonly draft: MethodDraft;
  readonly namespace: MethodNamespace;
  readonly diagnostics: MethodDiagnostic[];
  readonly texts: string[];
  readonly steps: Map<string, PlanStep>;
  counter: number;
};

const NON_SMOOTH_FUNCTIONS = new Set([
  "abs",
  "floor",
  "ceil",
  "round",
  "min",
  "max",
  "if_zero",
  "student_t_inverse_2t",
]);

function requestCheck(context: CompileContext, text: string): number {
  context.texts.push(text);
  return context.texts.length - 1;
}

function nextName(context: CompileContext, prefix: string): string {
  context.counter += 1;
  return `_${prefix}${context.counter}`;
}

function scopeOf(scope: MethodDraft["formulas"][number]["scope"]): PlanScope {
  return scope?.kind === "table_row"
    ? { kind: "row", table: scope.tableKey }
    : { kind: "scalar" };
}

function referenceToStep(scope: PlanScope, name: string): PlanReference {
  return scope.kind === "row"
    ? { kind: "rowStep", table: scope.table, name }
    : { kind: "step", name };
}

function fixedItemText(call: AggregateCall): string[] {
  return call.items.map((item) =>
    item.kind === "name" ? item.name : `(${item.value})`,
  );
}

function prepareExpression(
  context: CompileContext,
  owner: Owner,
  text: string,
): PreparedExpression | undefined {
  const parsed = parseAggregates(text, (name) =>
    isSeriesName(context.namespace, name, owner.kind),
  );
  if (!parsed.ok) {
    context.diagnostics.push(
      errorDiagnostic(
        "METHOD_AGGREGATE_INVALID",
        `${owner.subject}: ${parsed.problem}`,
        owner.path,
      ),
    );
    return undefined;
  }
  const series: { placeholder: string; call: AggregateCall }[] = [];
  const fixedItemNames: string[] = [];
  let valid = true;
  const evaluationText = replaceAggregates(text, parsed.calls, (call) => {
    const fixed = call.items.every(
      (item) =>
        item.kind === "literal" ||
        !(call.list
          ? itemIsSeries(context, owner, item.name, false)
          : itemIsSeries(context, owner, item.name, true)),
    );
    if (!fixed) {
      const placeholder = nextName(context, "g");
      series.push({ placeholder, call });
      return placeholder;
    }
    if (call.fn === "std" && call.items.length <= call.ddof) {
      valid = false;
      context.diagnostics.push(
        errorDiagnostic(
          "METHOD_AGGREGATE_TOO_FEW_VALUES",
          `${owner.subject}: ${canonicalAggregateText(call)} needs more than ${call.ddof} values`,
          owner.path,
        ),
      );
    }
    for (const item of call.items) {
      if (item.kind === "name") fixedItemNames.push(item.name);
    }
    return `(${reductionText(call.fn, call.ddof, fixedItemText(call)) ?? "0"})`;
  });
  if (!valid) return undefined;
  const displayCalls = parsed.calls.map((call, index) => ({
    placeholder: `_d${index}`,
    call,
  }));
  return {
    owner,
    evaluationId: requestCheck(context, evaluationText),
    ...(parsed.calls.length > 0
      ? {
          displayId: requestCheck(
            context,
            replaceAggregates(
              text,
              parsed.calls,
              (_call, index) => `_d${index}`,
            ),
          ),
        }
      : {}),
    series,
    displayCalls,
    fixedItemNames,
  };
}

function itemIsSeries(
  context: CompileContext,
  owner: Owner,
  name: string,
  wholeOperand: boolean,
): boolean {
  const resolution = resolveAggregateItem(
    context.namespace,
    name,
    owner.scope,
    owner.kind,
    owner.key,
    wholeOperand,
  );
  return resolution.ok && "series" in resolution;
}

function reportCheckFailure(
  context: CompileContext,
  owner: Owner,
  outcome: Outcome<FormulaCheckResult>,
): boolean {
  if (outcome.ok) return false;
  context.diagnostics.push({
    ...errorDiagnostic(owner.failureCode, outcome.error.message, owner.path),
    engine: engineFailureOf(outcome.error),
  });
  return true;
}

function finishExpression(
  context: CompileContext,
  prepared: PreparedExpression,
  checks: readonly Outcome<FormulaCheckResult>[],
): FinishedExpression | undefined {
  const { owner } = prepared;
  const evaluation = checks[prepared.evaluationId];
  if (
    evaluation === undefined ||
    reportCheckFailure(context, owner, evaluation)
  ) {
    return undefined;
  }
  const display =
    prepared.displayId === undefined ? undefined : checks[prepared.displayId];
  if (display !== undefined && reportCheckFailure(context, owner, display)) {
    return undefined;
  }
  if (!evaluation.ok) return undefined;
  const placeholders = new Set(
    prepared.series.map((entry) => entry.placeholder),
  );
  const references: Record<string, PlanReference> = {};
  const methodVariables = new Set<string>();
  let failed = false;
  let dependsOnModels = false;
  for (const name of evaluation.result.variables) {
    if (placeholders.has(name)) continue;
    methodVariables.add(name);
    const resolution = resolveDirect(
      context.namespace,
      name,
      owner.scope,
      owner.kind,
      owner.key,
    );
    if (!resolution.ok) {
      failed = true;
      context.diagnostics.push(
        errorDiagnostic(
          resolution.problem.code,
          resolution.problem.message,
          owner.path,
        ),
      );
      continue;
    }
    if (resolution.reference.kind === "model") dependsOnModels = true;
    references[name] = resolution.reference;
  }
  const steps: PlanStep[] = [];
  for (const { placeholder, call } of prepared.series) {
    const items: PlanListItem[] = [];
    for (const item of call.items) {
      if (item.kind === "literal") {
        items.push({ kind: "literal", value: item.value });
        continue;
      }
      methodVariables.add(item.name);
      const resolution = resolveAggregateItem(
        context.namespace,
        item.name,
        owner.scope,
        owner.kind,
        owner.key,
        !call.list,
      );
      if (!resolution.ok) {
        failed = true;
        context.diagnostics.push(
          errorDiagnostic(
            resolution.problem.code,
            resolution.problem.message,
            owner.path,
          ),
        );
        continue;
      }
      if ("series" in resolution) {
        if (resolution.series.kind === "rowModels") dependsOnModels = true;
        items.push({ kind: "series", series: resolution.series });
      } else {
        if (resolution.reference.kind === "model") dependsOnModels = true;
        items.push({ kind: "reference", reference: resolution.reference });
      }
    }
    const rowScoped = items.some(
      (item) =>
        item.kind === "reference" && isRowScopedReference(item.reference),
    );
    const scope: PlanScope = rowScoped ? owner.scope : { kind: "scalar" };
    steps.push({
      kind: "aggregate",
      name: placeholder,
      scope,
      reduce: call.fn,
      ddof: call.ddof,
      items,
      ...(owner.activation ? { activation: owner.activation } : {}),
      origin: { kind: "aggregate", owner: owner.stepName },
    });
    references[placeholder] = referenceToStep(scope, placeholder);
  }
  if (failed) return undefined;
  for (const name of prepared.fixedItemNames) methodVariables.add(name);
  const canonicalByPlaceholder = new Map(
    prepared.displayCalls.map((entry) => [
      entry.placeholder,
      canonicalAggregateText(entry.call),
    ]),
  );
  const normalForm =
    display !== undefined && display.ok
      ? renameIdentifiers(
          display.result.normalForm,
          (name) => canonicalByPlaceholder.get(name) ?? name,
        )
      : evaluation.result.normalForm;
  steps.unshift({
    kind: "formula",
    name: owner.stepName,
    scope: owner.scope,
    formula: evaluation.result.normalForm,
    references,
    ...(owner.activation ? { activation: owner.activation } : {}),
    origin: owner.origin,
  });
  return {
    owner,
    tree: evaluation.result.tree,
    roundedNames: new Set(
      prepared.series
        .filter((entry) => entry.call.fn === "std")
        .map((entry) => entry.placeholder),
    ),
    normalForm,
    evaluationNormalForm: evaluation.result.normalForm,
    variables: [...methodVariables].sort(),
    references,
    steps,
    dependsOnModels,
  };
}

export function compileMethodDraft(
  input: unknown,
  options: CompileMethodOptions,
): CompileMethodResult {
  let draft: MethodDraft;
  try {
    draft = parseMethodDraft(input);
  } catch (error) {
    return {
      ok: false,
      diagnostics: [
        errorDiagnostic(
          "METHOD_SHAPE_INVALID",
          error instanceof Error ? error.message : "Invalid method draft",
          "draft",
        ),
      ],
    };
  }

  const engine = options.engine;
  const diagnostics: MethodDiagnostic[] = [];
  const context: CompileContext = {
    draft,
    namespace: buildMethodNamespace(draft),
    diagnostics,
    texts: [],
    steps: new Map(),
    counter: 0,
  };

  validateNamespace(context);
  validatePooledRepeatabilities(context);
  diagnostics.push(...validateCoverage(draft, context.namespace));
  const publishing = { publishing: options.requirePublishable === true };
  diagnostics.push(...validateReportingRoles(draft, publishing));
  diagnostics.push(...validateInputRoles(draft, publishing));
  diagnostics.push(...validatePhaseBlocks(draft));
  const coverage = coverageBindings(draft, engine);
  diagnostics.push(...validateFixedCoverageFactors(draft, engine));

  const formulaJobs = draft.formulas.map((formula) =>
    prepareExpression(
      context,
      {
        kind: "formula",
        key: formula.key,
        stepName: formula.key,
        scope: scopeOf(formula.scope),
        ...activationFor(formula.metadata),
        origin: { kind: "formula", key: formula.key },
        path: `formulas.${formula.key}`,
        failureCode: "FORMULA_COMPILE_FAILED",
        subject: `Formula ${formula.key}`,
      },
      bindIdentifiers(formula.expression, coverage),
    ),
  );
  validateTableScopes(context);

  const modelJobs = draft.measurementModels.map((model) =>
    prepareModel(context, model),
  );

  const criterionJobs = draft.acceptanceCriteria.map((criterion) => {
    const comparison = splitComparison(criterion.expression);
    if (!comparison) {
      diagnostics.push(
        errorDiagnostic(
          "ACCEPTANCE_CRITERION_COMPILE_FAILED",
          "Acceptance criterion expression must be a boolean comparison",
          `acceptanceCriteria.${criterion.key}`,
        ),
      );
      return undefined;
    }
    const side = (which: "left" | "right", text: string) =>
      prepareExpression(
        context,
        {
          kind: "criterion",
          key: criterion.key,
          stepName: nextName(context, "s"),
          scope: { kind: "scalar" },
          ...activationFor(criterion.metadata),
          origin: { kind: "criterion", key: criterion.key, side: which },
          path: `acceptanceCriteria.${criterion.key}`,
          failureCode: "ACCEPTANCE_CRITERION_COMPILE_FAILED",
          subject: `Acceptance criterion ${criterion.key}`,
        },
        bindIdentifiers(text, coverage),
      );
    return {
      criterion,
      operator: comparison.operator,
      left: side("left", comparison.left),
      right: side("right", comparison.right),
    };
  });

  const checks: readonly Outcome<FormulaCheckResult>[] =
    context.texts.length === 0
      ? []
      : engine.batch(
          context.texts.map((formula) => ({
            op: "formula.check" as const,
            input: { formula },
          })),
        );

  const compiledFormulas: CompiledFormulaDefinition[] = [];
  const formulaRoots: string[] = [];
  const formulaTrees: FormulaTree[] = [];
  draft.formulas.forEach((formula, index) => {
    const job = formulaJobs[index];
    const finished = job ? finishExpression(context, job, checks) : undefined;
    if (!finished) return;
    formulaTrees.push({
      key: formula.key,
      tree: finished.tree,
      roundedNames: finished.roundedNames,
    });
    registerSteps(context, finished.steps);
    formulaRoots.push(formula.key);
    compiledFormulas.push({
      key: formula.key,
      label: formula.label,
      expression: formula.expression,
      ...(formula.scope ? { scope: formula.scope } : {}),
      normalForm: finished.normalForm,
      formulaFingerprint: fingerprintJson(
        {
          key: formula.key,
          normalForm: finished.normalForm,
          scope: formula.scope ?? { kind: "scalar" },
        },
        "formula",
      ),
      variables: finished.variables,
      ...(formula.outputUnit ? { outputUnit: formula.outputUnit } : {}),
      ...(formula.outputKind ? { outputKind: formula.outputKind } : {}),
      ...(formula.reporting ? { reporting: formula.reporting } : {}),
      ...(formula.metadata ? { metadata: formula.metadata } : {}),
    });
  });

  diagnostics.push(...degreesOfFreedomDiagnostics(formulaTrees));

  const fieldRoots: string[] = [];
  const compiledModels: CompiledMeasurementModelDefinition[] = [];
  draft.measurementModels.forEach((model, index) => {
    const job = modelJobs[index];
    if (!job) return;
    const compiled = finishModel(context, model, job, checks, fieldRoots);
    if (compiled) compiledModels.push(compiled);
  });

  const linked = jointGroups(compiledModels, draft.measurementModels);
  diagnostics.push(...linked.diagnostics);

  const compiledCriteria: NormalizedAcceptanceCriterion[] = [];
  const planCriteria: PlanCriterion[] = [];
  const earlyCriterionRoots: string[] = [];
  const lateCriterionSteps = new Map<string, PlanStep>();
  const lateCriterionRoots: string[] = [];
  for (const job of criterionJobs) {
    if (!job || !job.left || !job.right) continue;
    const left = finishExpression(context, job.left, checks);
    const right = finishExpression(context, job.right, checks);
    if (!left || !right) continue;
    const late = left.dependsOnModels || right.dependsOnModels;
    for (const step of [...left.steps, ...right.steps]) {
      if (late) lateCriterionSteps.set(step.name, step);
      else context.steps.set(step.name, step);
    }
    (late ? lateCriterionRoots : earlyCriterionRoots).push(
      left.owner.stepName,
      right.owner.stepName,
    );
    const normalForm = `${left.normalForm} ${job.operator} ${right.normalForm}`;
    const variables = [
      ...new Set([...left.variables, ...right.variables]),
    ].sort();
    const activation = activationOf(job.criterion.metadata);
    planCriteria.push({
      key: job.criterion.key,
      operator: job.operator,
      left: left.owner.stepName,
      right: right.owner.stepName,
      stage: late ? "afterModels" : "formulas",
      ...(activation ? { activation } : {}),
    });
    compiledCriteria.push({
      ...job.criterion,
      normalForm,
      variables,
      criterionFingerprint: fingerprintJson(
        { kind: "acceptance_criterion", normalForm, variables },
        "acceptance-criterion",
      ),
    });
  }

  const statisticRoots = addStatisticSteps(context, [
    ...[...context.steps.values()].flatMap(stepReferences),
    ...[...lateCriterionSteps.values()].flatMap(stepReferences),
    ...compiledModels.flatMap(modelReferences),
  ]);
  const ordered = orderSteps(
    [...formulaRoots, ...fieldRoots, ...earlyCriterionRoots, ...statisticRoots],
    context.steps,
  );
  for (const cycle of ordered.cycles) {
    diagnostics.push(
      errorDiagnostic(
        "FORMULA_CYCLE",
        `Formula dependency cycle detected: ${cycle.join(" -> ")}`,
        `formulas.${cycle[0] ?? ""}`,
      ),
    );
  }
  const lateOrdered = orderSteps(lateCriterionRoots, lateCriterionSteps);

  const plan: EvaluationPlan = {
    formulaSteps: ordered.steps,
    models: compiledModels.map((model) => {
      const activation = activationOf(model.metadata);
      return { key: model.key, ...(activation ? { activation } : {}) };
    }),
    ...(linked.groups.length > 0 ? { jointGroups: linked.groups } : {}),
    criterionSteps: lateOrdered.steps,
    criteria: planCriteria,
  };

  const curveFits = compileCurveFits(draft);
  diagnostics.push(...curveFits.diagnostics);

  const previewScenarios = options.previewScenarios ?? draft.previewScenarios;
  if (options.requirePublishable && previewScenarios.length === 0) {
    diagnostics.push(
      errorDiagnostic(
        "PREVIEW_REQUIRED",
        "Publishing requires at least one valid preview scenario",
        "previewScenarios",
      ),
    );
  }

  if (hasErrors(diagnostics)) {
    return { ok: false, diagnostics, draft };
  }

  const identity = methodEngineIdentity(engine);
  const { status: _workflowStatus, ...draftContent } = draft;
  const methodForFingerprint = {
    ...draftContent,
    previewScenarios:
      options.includePreviewScenariosInFingerprint === false
        ? []
        : draft.previewScenarios,
    formulas: compiledFormulas.map(
      ({ expression: _expression, ...rest }) => rest,
    ),
    measurementModels: compiledModels.map(
      ({ expression: _expression, ...rest }) => rest,
    ),
    acceptanceCriteria: compiledCriteria.map(
      ({ expression: _expression, ...rest }) => rest,
    ),
    plan,
    engineContract: identity.contractVersion,
    coreVersion: METHOD_DEFINITION_CORE_VERSION,
  };
  const normalizedMethodJson = canonicalJson(methodForFingerprint);

  const compiledMethod: CompiledMethod = deepFreezeJsonLike({
    methodId: draft.id,
    methodVersion: draft.version,
    status: "compiled",
    engine: identity,
    coreVersion: METHOD_DEFINITION_CORE_VERSION,
    normalizedMethodJson,
    methodFingerprint: fingerprintJson(methodForFingerprint, "method"),
    inputs: draft.inputs,
    formulas: compiledFormulas,
    measurementModels: compiledModels,
    ...(draft.pooledRepeatabilities
      ? { pooledRepeatabilities: draft.pooledRepeatabilities }
      : {}),
    ...(curveFits.fits.length > 0 ? { curveFits: curveFits.fits } : {}),
    acceptanceCriteria: compiledCriteria,
    ...(draft.coverage ? { coverage: draft.coverage } : {}),
    plan,
    diagnostics: diagnostics.map(storedDiagnostic),
  });

  const previewResults = previewScenarios.map((scenario) =>
    runMethodPreview(compiledMethod, scenario, { engine }),
  );
  const previewDiagnostics = previewResults.flatMap(
    (result) => result.diagnostics,
  );

  if (options.requirePublishable) {
    let positivePreviewPassed = false;
    for (const [index, result] of previewResults.entries()) {
      const scenario = previewScenarios[index];
      if (!result.passed) {
        diagnostics.push(
          errorDiagnostic(
            "PREVIEW_FAILED",
            `Preview scenario ${result.scenarioKey} did not pass`,
            `previewScenarios.${result.scenarioKey}`,
          ),
        );
      }
      if (scenario?.expectFailure) continue;
      if (result.passed) positivePreviewPassed = true;
      for (const criterion of result.acceptanceCriteriaResults) {
        if (!criterion.passed && criterion.severity === "blocking") {
          diagnostics.push(
            errorDiagnostic(
              "BLOCKING_ACCEPTANCE_CRITERION_FAILED",
              criterion.message,
              `acceptanceCriteria.${criterion.key}`,
            ),
          );
        }
      }
    }
    if (!positivePreviewPassed) {
      diagnostics.push(
        errorDiagnostic(
          "POSITIVE_PREVIEW_REQUIRED",
          "Publishing requires at least one passing positive preview scenario",
          "previewScenarios",
        ),
      );
    }
  }

  if (hasErrors(diagnostics)) {
    return {
      ok: false,
      diagnostics: [...diagnostics, ...previewDiagnostics],
      draft,
    };
  }

  const allDiagnostics = [...diagnostics, ...previewDiagnostics];
  return {
    ok: true,
    method: deepFreezeJsonLike({
      ...compiledMethod,
      diagnostics: allDiagnostics.map(storedDiagnostic),
    }),
    previewResults,
    diagnostics: allDiagnostics,
  };
}

function storedDiagnostic(
  diagnostic: MethodDiagnostic,
): CompiledMethod["diagnostics"][number] {
  return {
    code: diagnostic.code,
    severity: diagnostic.severity,
    message: diagnostic.message,
    ...(diagnostic.path ? { path: diagnostic.path } : {}),
    ...(diagnostic.details ? { details: diagnostic.details } : {}),
  };
}

function activationFor(metadata: MethodDraft["formulas"][number]["metadata"]): {
  activation?: PlanActivation;
} {
  const activation = activationOf(metadata);
  return activation ? { activation } : {};
}

function registerSteps(
  context: CompileContext,
  steps: readonly PlanStep[],
): void {
  for (const step of steps) context.steps.set(step.name, step);
}

function validateNamespace(context: CompileContext): void {
  const keys = new Map<string, string>();
  const addUnique = (key: string, kind: string) => {
    const existing = keys.get(key);
    if (existing) {
      context.diagnostics.push(
        errorDiagnostic(
          "DUPLICATE_METHOD_KEY",
          `Key ${key} is used by both ${existing} and ${kind}`,
          key,
        ),
      );
    }
    keys.set(key, kind);
  };
  for (const input of context.draft.inputs) addUnique(input.key, "input");
  for (const formula of context.draft.formulas)
    addUnique(formula.key, "formula");
  for (const model of context.draft.measurementModels) {
    addUnique(model.key, "measurementModel");
  }
  for (const pooled of context.draft.pooledRepeatabilities ?? []) {
    addUnique(pooled.key, "pooledRepeatability");
  }
  for (const fit of context.draft.curveFits ?? []) {
    addUnique(fit.key, "curveFit");
  }
  for (const input of context.draft.inputs) {
    if (input.kind !== "table") continue;
    const columnKeys = new Set<string>();
    for (const column of input.columns) {
      if (columnKeys.has(column.key)) {
        context.diagnostics.push(
          errorDiagnostic(
            "DUPLICATE_TABLE_COLUMN_KEY",
            `Duplicate table column key ${column.key}`,
            `inputs.${input.key}.columns.${column.key}`,
          ),
        );
      }
      columnKeys.add(column.key);
    }
  }
}

function validateTableScopes(context: CompileContext): void {
  for (const formula of context.draft.formulas) {
    if (formula.scope?.kind !== "table_row") continue;
    if (!context.namespace.numericColumns.has(formula.scope.tableKey)) {
      context.diagnostics.push(
        errorDiagnostic(
          "ROW_FORMULA_TABLE_UNKNOWN",
          `Row formula ${formula.key} references unknown table ${formula.scope.tableKey}`,
          `formulas.${formula.key}.scope.tableKey`,
        ),
      );
    }
  }
}

function stepReferences(step: PlanStep): PlanReference[] {
  return step.kind === "formula"
    ? Object.values(step.references)
    : step.items.flatMap((item) =>
        item.kind === "reference" ? [item.reference] : [],
      );
}

function valueReferences(value: CompiledValue | undefined): PlanReference[] {
  return value?.kind === "reference" ? [value.reference] : [];
}

function modelReferences(
  model: CompiledMeasurementModelDefinition,
): PlanReference[] {
  const references: PlanReference[] = [];
  const bound = (given: CompiledBound) =>
    given.kind === "halfWidth"
      ? valueReferences(given.halfWidth)
      : [...valueReferences(given.lower), ...valueReferences(given.upper)];
  for (const quantity of model.quantities) {
    references.push(
      ...valueReferences(quantity.estimate),
      ...valueReferences(quantity.degreesOfFreedom),
      ...valueReferences(quantity.sensitivity),
    );
    const uncertainty = quantity.uncertainty;
    switch (uncertainty.kind) {
      case "standard":
        references.push(
          ...valueReferences(
            "variance" in uncertainty
              ? uncertainty.variance
              : uncertainty.standardUncertainty,
          ),
        );
        break;
      case "typeA":
        if ("spread" in uncertainty) {
          references.push(
            ...valueReferences(uncertainty.spread.value),
            ...valueReferences(uncertainty.averagedReadings),
          );
        } else if (uncertainty.observations.kind === "values") {
          references.push(
            ...uncertainty.observations.values.flatMap(valueReferences),
          );
        }
        break;
      case "normal":
        references.push(
          ...valueReferences(uncertainty.expandedUncertainty),
          ...valueReferences(uncertainty.coverageFactor),
        );
        break;
      case "custom":
        references.push(
          ...valueReferences(uncertainty.divisor),
          ...bound(uncertainty.bound),
        );
        break;
      case "trapezoidal":
        references.push(
          ...valueReferences(uncertainty.beta),
          ...bound(uncertainty.bound),
        );
        break;
      case "curvilinearTrapezoid":
        references.push(
          ...valueReferences(uncertainty.limitHalfWidth),
          ...bound(uncertainty.bound),
        );
        break;
      case "measurementModel":
        break;
      default:
        references.push(...bound(uncertainty.bound));
    }
  }
  for (const relationship of model.relationships) {
    references.push(...valueReferences(relationship.value));
  }
  if (model.coverage.kind === "factor") {
    references.push(...valueReferences(model.coverage.factor));
  }
  return references;
}

function addStatisticSteps(
  context: CompileContext,
  references: readonly PlanReference[],
): string[] {
  const added: string[] = [];
  for (const reference of references) {
    if (reference.kind !== "step" || context.steps.has(reference.name))
      continue;
    const kind = context.namespace.names.get(reference.name);
    if (kind?.kind !== "statistic" || kind.statistic === "count") continue;
    const input = context.namespace.inputs.get(reference.name);
    const activation = activationOf(input?.metadata);
    context.steps.set(reference.name, {
      kind: "aggregate",
      name: reference.name,
      scope: { kind: "scalar" },
      reduce: kind.statistic === "sample_stddev" ? "std" : kind.statistic,
      ddof: kind.statistic === "sample_stddev" ? 1 : 0,
      items: [
        {
          kind: "series",
          series: { kind: "column", table: kind.table, column: kind.column },
        },
      ],
      ...(activation ? { activation } : {}),
      origin: { kind: "statistic", input: reference.name },
    });
    added.push(reference.name);
  }
  return added;
}

type ModelField = {
  readonly path: string;
  readonly value: MethodValue;
  readonly allowInfinity: boolean;
  prepared?: PreparedExpression;
};

type PreparedModel = {
  readonly expressionId: number;
  readonly fields: Map<string, ModelField>;
};

function modelFieldOwner(
  context: CompileContext,
  model: MethodMeasurementModel,
  field: string,
): Owner {
  const activation = activationOf(model.metadata);
  return {
    kind: "modelField",
    key: model.key,
    stepName: nextName(context, "f"),
    scope: scopeOf(model.scope),
    ...(activation ? { activation } : {}),
    origin: { kind: "modelField", model: model.key, field },
    path: `measurementModels.${model.key}.${field}`,
    failureCode: "MEASUREMENT_MODEL_COMPILE_FAILED",
    subject: `Measurement model ${model.key}`,
  };
}

function isInfinityText(value: MethodValue): boolean {
  return value === "Infinity";
}

function collectModelFields(model: MethodMeasurementModel): ModelField[] {
  const fields: ModelField[] = [];
  const add = (
    path: string,
    value: MethodValue | undefined,
    allowInfinity = false,
  ) => {
    if (value !== undefined) fields.push({ path, value, allowInfinity });
  };
  for (const quantity of model.quantities) {
    const base = `quantities.${quantity.symbol}`;
    if (quantity.source?.kind === "constant") {
      add(`${base}.source.value`, quantity.source.value);
    }
    const uncertainty = quantity.uncertainty;
    const at = `${base}.uncertainty`;
    switch (uncertainty.kind) {
      case "standard":
        if (uncertainty.variance !== undefined) {
          add(`${at}.variance`, uncertainty.variance);
        } else {
          add(`${at}.standardUncertainty`, uncertainty.standardUncertainty);
        }
        break;
      case "typeA":
        if (uncertainty.observations === undefined) {
          add(`${at}.standardDeviation`, uncertainty.standardDeviation);
          add(`${at}.variance`, uncertainty.variance);
          add(`${at}.averagedReadings`, uncertainty.averagedReadings);
        } else if (uncertainty.observations.kind === "values") {
          uncertainty.observations.sources.forEach((source, index) => {
            if (source.kind === "constant") {
              add(`${at}.observations.sources.${index}.value`, source.value);
            }
          });
        }
        break;
      case "normal":
        add(`${at}.expandedUncertainty`, uncertainty.expandedUncertainty);
        add(`${at}.coverageFactor`, uncertainty.coverageFactor);
        break;
      case "measurementModel":
        break;
      default:
        if (uncertainty.kind === "custom")
          add(`${at}.divisor`, uncertainty.divisor);
        if (uncertainty.kind === "trapezoidal")
          add(`${at}.beta`, uncertainty.beta);
        if (uncertainty.kind === "curvilinearTrapezoid")
          add(`${at}.limitHalfWidth`, uncertainty.limitHalfWidth);
        if (uncertainty.limits) {
          add(`${at}.limits.lower`, uncertainty.limits.lower);
          add(`${at}.limits.upper`, uncertainty.limits.upper);
        } else {
          add(`${at}.halfWidth`, uncertainty.halfWidth);
        }
    }
    add(`${base}.degreesOfFreedom`, quantity.degreesOfFreedom, true);
    add(`${base}.sensitivity`, quantity.sensitivity);
  }
  (model.relationships ?? []).forEach((relationship, index) => {
    add(`relationships.${index}.value`, relationship.value);
  });
  if (model.coverageFactor !== undefined)
    add("coverageFactor", model.coverageFactor);
  return fields;
}

function prepareModel(
  context: CompileContext,
  model: MethodMeasurementModel,
): PreparedModel | undefined {
  try {
    validateMeasurementModelSources(model, context);
  } catch (error) {
    context.diagnostics.push(
      errorDiagnostic(
        "MEASUREMENT_MODEL_COMPILE_FAILED",
        error instanceof Error
          ? error.message
          : `Measurement model ${model.key} failed to compile`,
        `measurementModels.${model.key}`,
      ),
    );
    return undefined;
  }
  if (!validateTypeASpreads(context, model)) return undefined;
  const fields = new Map<string, ModelField>();
  for (const field of collectModelFields(model)) {
    if (readDecimal(field.value).ok) {
      fields.set(field.path, field);
      continue;
    }
    if (field.allowInfinity && isInfinityText(field.value)) {
      fields.set(field.path, field);
      continue;
    }
    const prepared = prepareExpression(
      context,
      modelFieldOwner(context, model, field.path),
      String(field.value),
    );
    fields.set(field.path, prepared ? { ...field, prepared } : field);
    if (!prepared) return undefined;
  }
  return {
    expressionId: requestCheck(context, model.expression),
    fields,
  };
}

function collectNonSmoothSymbols(
  node: SyntaxNode,
  inside: boolean,
  found: Map<string, string>,
  functionName: string,
): void {
  switch (node.kind) {
    case "literal":
      return;
    case "variable":
      if (inside && !found.has(node.name)) found.set(node.name, functionName);
      return;
    case "negate":
      collectNonSmoothSymbols(node.operand, inside, found, functionName);
      return;
    case "binary":
      collectNonSmoothSymbols(node.left, inside, found, functionName);
      collectNonSmoothSymbols(node.right, inside, found, functionName);
      return;
    case "call": {
      const nonSmooth = NON_SMOOTH_FUNCTIONS.has(node.function);
      for (const argument of node.arguments) {
        collectNonSmoothSymbols(
          argument,
          inside || nonSmooth,
          found,
          inside ? functionName : node.function,
        );
      }
    }
  }
}

function finishModel(
  context: CompileContext,
  model: MethodMeasurementModel,
  prepared: PreparedModel,
  checks: readonly Outcome<FormulaCheckResult>[],
  fieldRoots: string[],
): CompiledMeasurementModelDefinition | undefined {
  const path = `measurementModels.${model.key}`;
  const check = checks[prepared.expressionId];
  if (check === undefined) return undefined;
  if (!check.ok) {
    context.diagnostics.push({
      ...errorDiagnostic(
        "MEASUREMENT_MODEL_COMPILE_FAILED",
        check.error.message,
        path,
      ),
      engine: engineFailureOf(check.error),
    });
    return undefined;
  }
  const symbols = new Set(model.quantities.map((quantity) => quantity.symbol));
  const unknown = check.result.variables.filter((name) => !symbols.has(name));
  let failed = false;
  if (unknown.length > 0) {
    failed = true;
    context.diagnostics.push(
      errorDiagnostic(
        "MEASUREMENT_MODEL_COMPILE_FAILED",
        `Measurement model ${model.key} references unknown variable ${unknown.join(", ")}`,
        path,
      ),
    );
  }
  const used = new Set(check.result.variables);
  const nonSmooth = new Map<string, string>();
  collectNonSmoothSymbols(check.result.tree, false, nonSmooth, "");
  for (const quantity of model.quantities) {
    if (quantity.sensitivity !== undefined) continue;
    if (!used.has(quantity.symbol)) {
      failed = true;
      context.diagnostics.push(
        errorDiagnostic(
          "MEASUREMENT_MODEL_QUANTITY_UNUSED",
          `Measurement model ${model.key}: quantity ${quantity.symbol} is not used by the model equation; give it an explicit sensitivity or remove it`,
          `${path}.quantities.${quantity.symbol}`,
        ),
      );
    }
    const functionName = nonSmooth.get(quantity.symbol);
    if (functionName !== undefined) {
      failed = true;
      context.diagnostics.push(
        errorDiagnostic(
          "MEASUREMENT_MODEL_NON_SMOOTH_QUANTITY",
          `Measurement model ${model.key}: quantity ${quantity.symbol} appears inside ${functionName}(), which has no derivative; give it an explicit sensitivity`,
          `${path}.quantities.${quantity.symbol}`,
        ),
      );
    }
  }

  const scope = scopeOf(model.scope);
  const values = new Map<string, CompiledValue>();
  for (const [fieldPath, field] of prepared.fields) {
    const reading = readDecimal(field.value);
    if (reading.ok) {
      values.set(fieldPath, { kind: "decimal", value: reading.text });
      continue;
    }
    if (field.allowInfinity && isInfinityText(field.value)) {
      values.set(fieldPath, { kind: "infinity" });
      continue;
    }
    if (!field.prepared) {
      failed = true;
      continue;
    }
    const finished = finishExpression(context, field.prepared, checks);
    if (!finished) {
      failed = true;
      continue;
    }
    const [variable] = finished.variables;
    const direct =
      finished.steps.length === 1 &&
      finished.variables.length === 1 &&
      variable !== undefined &&
      finished.evaluationNormalForm === variable
        ? finished.references[variable]
        : undefined;
    if (direct) {
      values.set(fieldPath, { kind: "reference", reference: direct });
      continue;
    }
    registerSteps(context, finished.steps);
    fieldRoots.push(finished.owner.stepName);
    values.set(fieldPath, {
      kind: "reference",
      reference: referenceToStep(scope, finished.owner.stepName),
    });
  }
  if (model.coverageProbability !== undefined) {
    if (model.degreesOfFreedomRule === undefined) {
      failed = true;
      context.diagnostics.push(
        errorDiagnostic(
          "MEASUREMENT_MODEL_DEGREES_OF_FREEDOM_RULE_MISSING",
          `Measurement model ${model.key} states a coverage probability without the rule for the degrees of freedom its coverage factor is taken at: truncated (EA-4/02 Appendix E, NIT-DICLA-021 Appendix E) or fractional (GUM G.6.4 allows either)`,
          `${path}.degreesOfFreedomRule`,
        ),
      );
    }
    if (model.dominantContributionCoverage === undefined) {
      failed = true;
      context.diagnostics.push(
        errorDiagnostic(
          "MEASUREMENT_MODEL_DOMINANT_CONTRIBUTION_COVERAGE_MISSING",
          `Measurement model ${model.key} states a coverage probability without saying which coverage factor it takes when one rectangular, triangular or U-shaped contribution dominates: that distribution's own factor (EA-4/02 S9.14, EURAMET cg-18 B4) or Student's t`,
          `${path}.dominantContributionCoverage`,
        ),
      );
    }
  }
  if (failed) return undefined;

  const valueAt = (fieldPath: string): CompiledValue => {
    const value = values.get(fieldPath);
    if (value === undefined) throw new Error(`no value at ${fieldPath}`);
    return value;
  };
  const optionalValueAt = (fieldPath: string): CompiledValue | undefined =>
    values.get(fieldPath);

  try {
    const quantities = model.quantities.map((quantity) =>
      compileQuantity(
        context,
        model,
        quantity,
        scope,
        valueAt,
        optionalValueAt,
      ),
    );
    const relationships: CompiledRelationship[] = (
      model.relationships ?? []
    ).map((relationship, index) => ({
      kind: relationship.kind,
      between: relationship.between,
      value: valueAt(`relationships.${index}.value`),
    }));
    const coverage: CompiledCoverage =
      model.coverageProbability !== undefined
        ? {
            kind: "probability",
            probability: probabilityText(model.coverageProbability),
            degreesOfFreedomRule: declared(
              model.degreesOfFreedomRule,
              "degreesOfFreedomRule",
            ),
            dominantContributionCoverage: declared(
              model.dominantContributionCoverage,
              "dominantContributionCoverage",
            ),
          }
        : {
            kind: "factor",
            factor: valueAt("coverageFactor"),
            probability: probabilityText(model.coverageFactorProbability),
          };
    const compiled = {
      key: model.key,
      label: model.label,
      measurand: model.measurand,
      ...(model.scope ? { scope: model.scope } : {}),
      expression: model.expression,
      normalForm: check.result.normalForm,
      variables: [...check.result.variables],
      quantities,
      relationships,
      coverage,
      ...(model.outputUnit ? { outputUnit: model.outputUnit } : {}),
      ...(model.metadata ? { metadata: model.metadata } : {}),
    };
    const { expression: _expression, ...fingerprinted } = compiled;
    return {
      ...compiled,
      ...(model.reporting ? { reporting: model.reporting } : {}),
      modelFingerprint: fingerprintJson(fingerprinted, "measurement-model"),
    };
  } catch (error) {
    context.diagnostics.push(
      errorDiagnostic(
        "MEASUREMENT_MODEL_COMPILE_FAILED",
        error instanceof Error
          ? error.message
          : `Measurement model ${model.key} failed to compile`,
        path,
      ),
    );
    return undefined;
  }
}

function declared<T>(value: T | undefined, field: string): T {
  if (value === undefined) throw new Error(`${field} is not declared`);
  return value;
}

function probabilityText(value: MethodValue) {
  const reading = readDecimal(value);
  if (!reading.ok)
    throw new Error(`coverage probability ${String(value)} is not a decimal`);
  return reading.text;
}

function compileQuantity(
  context: CompileContext,
  model: MethodMeasurementModel,
  quantity: MethodQuantity,
  scope: PlanScope,
  valueAt: (path: string) => CompiledValue,
  optionalValueAt: (path: string) => CompiledValue | undefined,
): CompiledQuantity {
  const base = `quantities.${quantity.symbol}`;
  const at = `${base}.uncertainty`;
  const source = (item: QuantitySource, path: string): CompiledValue =>
    item.kind === "constant"
      ? valueAt(path)
      : {
          kind: "reference",
          reference: sourceReference(context, model, item, scope),
        };
  const bound = (
    uncertainty: Extract<
      MethodQuantity["uncertainty"],
      {
        kind:
          | "rectangular"
          | "triangular"
          | "uShaped"
          | "custom"
          | "trapezoidal"
          | "curvilinearTrapezoid";
      }
    >,
  ): CompiledBound =>
    uncertainty.limits
      ? {
          kind: "limits",
          lower: valueAt(`${at}.limits.lower`),
          upper: valueAt(`${at}.limits.upper`),
        }
      : { kind: "halfWidth", halfWidth: valueAt(`${at}.halfWidth`) };
  let uncertainty: CompiledUncertainty;
  let pooledDegreesOfFreedom: CompiledValue | undefined;
  const declared = quantity.uncertainty;
  switch (declared.kind) {
    case "standard":
      uncertainty =
        declared.variance !== undefined
          ? { kind: "standard", variance: valueAt(`${at}.variance`) }
          : {
              kind: "standard",
              standardUncertainty: valueAt(`${at}.standardUncertainty`),
            };
      break;
    case "typeA":
      if (declared.observations === undefined) {
        const averagedReadings = valueAt(`${at}.averagedReadings`);
        if (declared.pooled !== undefined) {
          const pooled = pooledRepeatabilityOf(context, declared.pooled);
          pooledDegreesOfFreedom = {
            kind: "decimal",
            value: decimalTextOf(pooled.degreesOfFreedom),
          };
          uncertainty = {
            kind: "typeA",
            spread: {
              kind: "standardDeviation",
              value: {
                kind: "decimal",
                value: decimalTextOf(pooled.standardDeviation),
              },
            },
            averagedReadings,
            pooled: pooled.key,
          };
        } else {
          uncertainty = {
            kind: "typeA",
            spread:
              declared.variance !== undefined
                ? { kind: "variance", value: valueAt(`${at}.variance`) }
                : {
                    kind: "standardDeviation",
                    value: valueAt(`${at}.standardDeviation`),
                  },
            averagedReadings,
          };
        }
        break;
      }
      uncertainty = {
        kind: "typeA",
        observations:
          declared.observations.kind === "series"
            ? {
                kind: "series",
                series: {
                  kind: "observations",
                  input: declared.observations.inputKey,
                },
              }
            : {
                kind: "values",
                values: declared.observations.sources.map((item, index) =>
                  source(item, `${at}.observations.sources.${index}.value`),
                ),
              },
      };
      break;
    case "normal":
      uncertainty = {
        kind: "normal",
        expandedUncertainty: valueAt(`${at}.expandedUncertainty`),
        coverageFactor: valueAt(`${at}.coverageFactor`),
      };
      break;
    case "custom":
      uncertainty = {
        kind: "custom",
        divisor: valueAt(`${at}.divisor`),
        bound: bound(declared),
      };
      break;
    case "trapezoidal":
      uncertainty = {
        kind: "trapezoidal",
        beta: valueAt(`${at}.beta`),
        bound: bound(declared),
      };
      break;
    case "curvilinearTrapezoid":
      uncertainty = {
        kind: "curvilinearTrapezoid",
        limitHalfWidth: valueAt(`${at}.limitHalfWidth`),
        bound: bound(declared),
      };
      break;
    case "measurementModel":
      uncertainty = { kind: "measurementModel", model: declared.key };
      break;
    default:
      uncertainty = { kind: declared.kind, bound: bound(declared) };
  }
  const estimate = quantity.source
    ? source(quantity.source, `${base}.source.value`)
    : undefined;
  const degreesOfFreedom =
    pooledDegreesOfFreedom ?? optionalValueAt(`${base}.degreesOfFreedom`);
  const sensitivity = optionalValueAt(`${base}.sensitivity`);
  return {
    symbol: quantity.symbol,
    ...(quantity.label ? { label: quantity.label } : {}),
    ...(estimate ? { estimate } : {}),
    uncertainty,
    ...(degreesOfFreedom ? { degreesOfFreedom } : {}),
    ...(sensitivity ? { sensitivity } : {}),
    ...(quantity.unit ? { unit: quantity.unit } : {}),
    ...(quantity.shared !== undefined ? { shared: quantity.shared } : {}),
  };
}

function pooledRepeatabilityOf(
  context: CompileContext,
  key: string,
): MethodPooledRepeatability {
  const pooled = context.draft.pooledRepeatabilities?.find(
    (item) => item.key === key,
  );
  if (pooled === undefined) {
    throw new Error(`no pooled repeatability ${key}`);
  }
  return pooled;
}

function decimalTextOf(value: MethodValue): DecimalText {
  const reading = readDecimal(value);
  if (!reading.ok) throw new Error(`${String(value)} is not a decimal`);
  return reading.text;
}

function validatePooledRepeatabilities(context: CompileContext): void {
  for (const pooled of context.draft.pooledRepeatabilities ?? []) {
    const path = `pooledRepeatabilities.${pooled.key}`;
    const deviation = readDecimal(pooled.standardDeviation);
    if (!deviation.ok || deviation.text.startsWith("-")) {
      context.diagnostics.push(
        errorDiagnostic(
          "POOLED_REPEATABILITY_INVALID",
          `Pooled repeatability ${pooled.key}: the standard deviation of one reading is a decimal of at least zero`,
          `${path}.standardDeviation`,
          { field: "standardDeviation" },
        ),
      );
    }
    if (!isPositiveDecimal(pooled.degreesOfFreedom)) {
      context.diagnostics.push(
        errorDiagnostic(
          "POOLED_REPEATABILITY_INVALID",
          `Pooled repeatability ${pooled.key}: its degrees of freedom are a decimal greater than zero`,
          `${path}.degreesOfFreedom`,
          { field: "degreesOfFreedom" },
        ),
      );
    }
  }
}

function validateTypeASpreads(
  context: CompileContext,
  model: MethodMeasurementModel,
): boolean {
  let valid = true;
  for (const quantity of model.quantities) {
    const uncertainty = quantity.uncertainty;
    if (uncertainty.kind !== "typeA" || uncertainty.observations !== undefined)
      continue;
    const path = `measurementModels.${model.key}.quantities.${quantity.symbol}`;
    if (uncertainty.pooled !== undefined) {
      const known = context.draft.pooledRepeatabilities?.some(
        (item) => item.key === uncertainty.pooled,
      );
      if (!known) {
        valid = false;
        context.diagnostics.push(
          errorDiagnostic(
            "MEASUREMENT_MODEL_POOLED_REPEATABILITY_UNKNOWN",
            `Measurement model ${model.key}: quantity ${quantity.symbol} takes the pooled repeatability ${uncertainty.pooled}, which the method does not declare`,
            `${path}.uncertainty.pooled`,
            { pooled: uncertainty.pooled },
          ),
        );
      }
      if (quantity.degreesOfFreedom !== undefined) {
        valid = false;
        context.diagnostics.push(
          errorDiagnostic(
            "MEASUREMENT_MODEL_POOLED_DEGREES_OF_FREEDOM_STATED",
            `Measurement model ${model.key}: quantity ${quantity.symbol} takes its degrees of freedom from the pooled repeatability ${uncertainty.pooled}; remove the ones it states`,
            `${path}.degreesOfFreedom`,
          ),
        );
      }
      continue;
    }
    if (quantity.degreesOfFreedom === undefined) {
      valid = false;
      context.diagnostics.push(
        errorDiagnostic(
          "MEASUREMENT_MODEL_TYPE_A_DEGREES_OF_FREEDOM_MISSING",
          `Measurement model ${model.key}: quantity ${quantity.symbol} states its repeatability by a standard deviation or a variance of one reading, and needs the degrees of freedom of that standard deviation (n − 1 for the n readings it came from)`,
          `${path}.degreesOfFreedom`,
        ),
      );
    }
  }
  return valid;
}

function sourceReference(
  context: CompileContext,
  model: MethodMeasurementModel,
  source: Exclude<QuantitySource, { kind: "constant" }>,
  scope: PlanScope,
): PlanReference {
  if (source.kind === "table_column") {
    return { kind: "cell", table: source.tableKey, column: source.columnKey };
  }
  const resolution = resolveDirect(
    context.namespace,
    source.key,
    scope,
    "modelField",
    model.key,
  );
  if (!resolution.ok) {
    throw new Error(
      `Measurement model ${model.key}: quantity source ${source.key}: ${resolution.problem.message}`,
    );
  }
  return resolution.reference;
}

function validateMeasurementModelSources(
  model: MethodMeasurementModel,
  context: CompileContext,
): void {
  const quantitySymbols = new Set<string>();
  const modelScope = model.scope ?? { kind: "scalar" as const };
  if (
    modelScope.kind === "table_row" &&
    !context.namespace.numericColumns.has(modelScope.tableKey)
  ) {
    throw new Error(
      `Measurement model ${model.key} references unknown table ${modelScope.tableKey}`,
    );
  }
  for (const quantity of model.quantities) {
    if (quantitySymbols.has(quantity.symbol)) {
      throw new Error(`Duplicate quantity symbol ${quantity.symbol}`);
    }
    quantitySymbols.add(quantity.symbol);
    if (quantity.source) {
      validateQuantitySource(quantity.source, quantity.symbol, model, context);
    }
    if (
      quantity.uncertainty.kind === "typeA" &&
      quantity.uncertainty.observations !== undefined
    ) {
      const observations = quantity.uncertainty.observations;
      if (observations.kind === "series") {
        const observationsInput = context.namespace.inputs.get(
          observations.inputKey,
        );
        if (!observationsInput) {
          throw new Error(
            `Type A quantity ${quantity.symbol} references unknown observations input ${observations.inputKey}`,
          );
        }
        if (observationsInput.kind !== "repeated_observation") {
          throw new Error(
            `Type A quantity ${quantity.symbol} observations input ${observations.inputKey} must be repeated_observation`,
          );
        }
      } else {
        for (const source of observations.sources) {
          validateQuantitySource(source, quantity.symbol, model, context);
        }
      }
    }
  }
  for (const relationship of model.relationships ?? []) {
    for (const symbol of relationship.between) {
      if (!quantitySymbols.has(symbol)) {
        throw new Error(
          `Measurement model ${model.key}: relationship names unknown quantity ${symbol}`,
        );
      }
    }
  }
}

function validateQuantitySource(
  source: QuantitySource,
  symbol: string,
  model: MethodMeasurementModel,
  context: CompileContext,
): void {
  if (source.kind === "constant") return;

  if (source.kind === "input") {
    const input = context.namespace.inputs.get(source.key);
    if (!input) {
      throw new Error(
        `Quantity ${symbol} references unknown input ${source.key}`,
      );
    }
    if (input.kind === "table") {
      throw new Error(
        `Quantity ${symbol} input source ${source.key} must be scalar`,
      );
    }
    return;
  }

  if (source.kind === "formula") {
    const dependency = context.draft.formulas.find(
      (formula) => formula.key === source.key,
    );
    if (!dependency) {
      throw new Error(
        `Quantity ${symbol} references unknown formula ${source.key}`,
      );
    }
    if (
      dependency.scope?.kind === "table_row" &&
      model.scope?.kind !== "table_row"
    ) {
      throw new Error(
        `Quantity ${symbol} references row formula ${source.key}; scalar measurement models require an aggregate scalar formula`,
      );
    }
    if (
      model.scope?.kind === "table_row" &&
      dependency.scope?.kind === "table_row" &&
      dependency.scope.tableKey !== model.scope.tableKey
    ) {
      throw new Error(
        `Quantity ${symbol} references row formula ${source.key} from table ${dependency.scope.tableKey}`,
      );
    }
    return;
  }

  const columns = context.namespace.numericColumns.get(source.tableKey);
  const tableInput = context.namespace.inputs.get(source.tableKey);
  if (!columns || tableInput?.kind !== "table") {
    throw new Error(
      `Quantity ${symbol} references unknown table ${source.tableKey}`,
    );
  }
  if (model.scope?.kind !== "table_row") {
    throw new Error(
      `Quantity ${symbol} table column source requires a table-row measurement model`,
    );
  }
  if (model.scope.tableKey !== source.tableKey) {
    throw new Error(
      `Quantity ${symbol} references table ${source.tableKey} outside model scope ${model.scope.tableKey}`,
    );
  }
  const column = tableInput.columns.find(
    (item) => item.key === source.columnKey,
  );
  if (!column) {
    throw new Error(
      `Quantity ${symbol} references unknown column ${source.columnKey}`,
    );
  }
  if (column.type !== "number") {
    throw new Error(
      `Quantity ${symbol} column source ${source.columnKey} must be numeric`,
    );
  }
}
