import type {
  MethodValidationRecordData,
  RecordChange,
  RecordComparison,
  RecordCoverage,
  RecordDiagnostic,
  RecordDominantContribution,
  RecordFit,
  RecordEvaluationKind,
  RecordEvaluationParameter,
  RecordLaboratoryValidation,
  RecordModel,
  RecordMonteCarlo,
  RecordMonteCarloEndpoint,
  RecordMonteCarloRun,
  RecordQuantity,
  RecordResult,
  RecordScenario,
  RecordTransition,
  RecordVersionChanges,
} from "@calibra-facil/documents";
import { isRecordDiagnosticCode } from "@calibra-facil/documents";
import {
  FIRST_ORDER_DOUBT_CODES,
  compileMethodDraft,
  parseMethodPreviewScenario,
  productFormatToMethodDraft,
  type MethodDraft,
  type MethodEngine,
  type MethodMeasurementModel,
  type MethodPooledRepeatability,
  type MethodPreviewScenario,
  type MethodQuantity,
  normalizedErrorOf,
} from "@calibra-facil/method-definition";
import { LABORATORY_VALIDATION_ACTION } from "./laboratory-validation";
import { parseDecisionRule } from "@calibra-facil/shared/decision-rule";
import { isRecord } from "@calibra-facil/shared/record";
import { formatSharePercent } from "@calibra-facil/shared/decimal";
import {
  curveFitEquation,
  curveFitParameterSymbol,
  modelBudgetLines,
  recordedDominantDistribution,
  recordedFitResults,
} from "@calibra-facil/shared/measurement-report";

const RECORDED_KEY = "__compiledExecution";
import {
  LaboratoryMethodValidationSchema,
  type LaboratoryMethodValidation,
} from "@calibra-facil/schemas";

export type StoredMethodVersion = {
  id: number;
  name: string;
  version: number;
  status: string;
  templateKey: string | null;
  templateVersion: number | null;
  dataFields: unknown;
  variableBindings: unknown;
  formulas: unknown;
  measurementModels: unknown;
  coverage: unknown;
  pooledRepeatabilities: unknown;
  curveFits: unknown;
  validations: unknown;
  certificateContent: unknown;
  methodFingerprint: string | null;
  publicationEvidence: unknown;
  monteCarloValidation: unknown;
};

export type StoredMethodEvent = {
  id: number;
  action: string;
  changes: unknown;
  performedByName: string | null;
  performedAt: Date;
};

export type ValidationRecordSource = {
  labName: string;
  timeZone: string;
  method: StoredMethodVersion;
  previous: StoredMethodVersion | null;
  previousVersion: number | null;
  events: readonly StoredMethodEvent[];
  templateAwaitsValidation: boolean;
  templateName: string | null;
  scope: MethodValidationRecordData["method"]["scope"];
};

const RESULT_FIELDS = [
  ["value", "value"],
  ["u_c", "combinedStandardUncertainty"],
  ["nu_eff", "effectiveDegreesOfFreedom"],
  ["k", "coverageFactor"],
  ["U", "expandedUncertainty"],
] as const;

const DOUBT_CODES: ReadonlySet<string> = new Set(FIRST_ORDER_DOUBT_CODES);

function text(value: unknown): string | null {
  if (typeof value === "string") return value;
  if (typeof value === "number" && Number.isFinite(value)) return String(value);
  return null;
}

function records(value: unknown): Record<string, unknown>[] {
  return Array.isArray(value) ? value.filter(isRecord) : [];
}

function rowsOf(value: unknown): Record<string, unknown>[] {
  if (Array.isArray(value)) return value.filter(isRecord);
  return isRecord(value) ? [value] : [];
}

export function storedDraft(method: StoredMethodVersion): MethodDraft {
  return productFormatToMethodDraft({
    id: String(method.id),
    version: method.version,
    name: method.name,
    status: method.status,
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

type Evidence = {
  kind: "publication" | "technical_review";
  record: Record<string, unknown>;
  scenarios: MethodPreviewScenario[];
  results: Record<string, unknown>[];
};

function storedEvidence(method: StoredMethodVersion): Evidence | null {
  const evidence = method.publicationEvidence;
  if (
    !isRecord(evidence) ||
    method.methodFingerprint === null ||
    evidence.methodFingerprint !== method.methodFingerprint
  ) {
    return null;
  }
  const scenarios = records(evidence.previewScenarios).flatMap((scenario) => {
    const parsed = parseMethodPreviewScenario(scenario);
    return parsed ? [parsed] : [];
  });
  return {
    kind:
      evidence.kind === "review_preview" ? "technical_review" : "publication",
    record: evidence,
    scenarios,
    results: records(evidence.previewResults),
  };
}

const IDENTIFIER = /\b[A-Za-z_][A-Za-z0-9_]*\b(?!\s*\()/g;

function labelledExpression(
  expression: string,
  label: (name: string) => string | null,
): string {
  return expression.replace(IDENTIFIER, (name) => {
    const found = label(name);
    return found === null || found === name ? name : `“${found}”`;
  });
}

function nameLabel(
  draft: MethodDraft,
  table: string | null,
): (name: string) => string | null {
  return (name) => {
    const formula = draft.formulas.find((candidate) => candidate.key === name);
    if (formula) return formula.label;
    const input = draft.inputs.find((candidate) => candidate.key === name);
    if (input) return input.label;
    for (const candidate of draft.inputs) {
      if (candidate.kind !== "table") continue;
      if (table !== null && candidate.key !== table) continue;
      const column = candidate.columns.find((item) => item.key === name);
      if (column) return column.label;
    }
    const pooled = draft.pooledRepeatabilities?.find(
      (candidate) => candidate.key === name,
    );
    return pooled?.label ?? null;
  };
}

function quantityParameters(
  quantity: MethodQuantity,
  pooled: MethodPooledRepeatability | undefined,
  label: (name: string) => string | null,
): RecordQuantity["parameters"] {
  const parameter = (
    name: RecordEvaluationParameter,
    value: unknown,
  ): RecordQuantity["parameters"] => {
    const written = text(value);
    return written === null
      ? []
      : [{ name, value: labelledExpression(written, label) }];
  };
  const uncertainty = quantity.uncertainty;
  switch (uncertainty.kind) {
    case "standard":
      return uncertainty.variance !== undefined
        ? parameter("variance", uncertainty.variance)
        : parameter("standardUncertainty", uncertainty.standardUncertainty);
    case "typeA":
      if (uncertainty.observations === undefined) {
        const spread =
          uncertainty.pooled !== undefined
            ? parameter("standardDeviation", pooled?.standardDeviation)
            : uncertainty.variance !== undefined
              ? parameter("variance", uncertainty.variance)
              : parameter("standardDeviation", uncertainty.standardDeviation);
        return [
          ...spread,
          ...parameter("averagedReadings", uncertainty.averagedReadings),
        ];
      }
      return uncertainty.observations.kind === "series"
        ? [{ name: "observations", value: uncertainty.observations.inputKey }]
        : parameter("observations", uncertainty.observations.sources.length);
    case "normal":
      return [
        ...parameter("expandedUncertainty", uncertainty.expandedUncertainty),
        ...parameter("coverageFactor", uncertainty.coverageFactor),
      ];
    case "measurementModel":
      return [];
    default: {
      const bound =
        "halfWidth" in uncertainty
          ? parameter("halfWidth", uncertainty.halfWidth)
          : [
              ...parameter("lower", uncertainty.limits.lower),
              ...parameter("upper", uncertainty.limits.upper),
            ];
      switch (uncertainty.kind) {
        case "custom":
          return [...parameter("divisor", uncertainty.divisor), ...bound];
        case "trapezoidal":
          return [...bound, ...parameter("beta", uncertainty.beta)];
        case "curvilinearTrapezoid":
          return [
            ...bound,
            ...parameter("limitHalfWidth", uncertainty.limitHalfWidth),
          ];
        default:
          return bound;
      }
    }
  }
}

type Labels = {
  table: (key: string) => string;
  column: (table: string, column: string) => string;
  formula: (key: string) => string;
  input: (key: string) => string;
  model: (key: string) => string;
};

function labelsOf(draft: MethodDraft): Labels {
  const input = (key: string) =>
    draft.inputs.find((candidate) => candidate.key === key);
  return {
    table: (key) => input(key)?.label ?? key,
    column: (table, column) => {
      const found = input(table);
      return found?.kind === "table"
        ? (found.columns.find((candidate) => candidate.key === column)?.label ??
            column)
        : column;
    },
    formula: (key) =>
      draft.formulas.find((candidate) => candidate.key === key)?.label ?? key,
    model: (key) =>
      draft.measurementModels.find((candidate) => candidate.key === key)
        ?.label ?? key,
    input: (key) => input(key)?.label ?? key,
  };
}

const BUDGET_EVALUATIONS: readonly RecordEvaluationKind[] = [
  "standard",
  "typeA",
  "normal",
  "rectangular",
  "triangular",
  "uShaped",
  "trapezoidal",
  "curvilinearTrapezoid",
  "custom",
  "influences",
];

function budgetEvaluation(kind: unknown): RecordEvaluationKind | null {
  return BUDGET_EVALUATIONS.find((known) => known === kind) ?? null;
}

function evaluationOf(quantity: MethodQuantity): RecordEvaluationKind {
  const uncertainty = quantity.uncertainty;
  if (uncertainty.kind !== "typeA" || uncertainty.observations !== undefined) {
    return uncertainty.kind;
  }
  return uncertainty.pooled === undefined ? "typeAStated" : "typeAPooled";
}

function pooledOf(
  quantity: MethodQuantity,
  draft: MethodDraft,
): MethodPooledRepeatability | undefined {
  const uncertainty = quantity.uncertainty;
  return uncertainty.kind === "typeA" && uncertainty.pooled !== undefined
    ? draft.pooledRepeatabilities?.find(
        (candidate) => candidate.key === uncertainty.pooled,
      )
    : undefined;
}

function tableOf(scope: MethodMeasurementModel["scope"]): string | null {
  return scope?.kind === "table_row" ? scope.tableKey : null;
}

function recordQuantity(
  quantity: MethodQuantity,
  labels: Labels,
  draft: MethodDraft,
  table: MethodMeasurementModel["scope"],
): RecordQuantity {
  const source = quantity.source;
  const pooled = pooledOf(quantity, draft);
  return {
    symbol: quantity.symbol,
    label: quantity.label ?? null,
    unit: quantity.unit ?? null,
    source:
      source === undefined
        ? quantity.uncertainty.kind === "typeA"
          ? { kind: "observations" }
          : null
        : source.kind === "table_column"
          ? {
              kind: "column",
              table: labels.table(source.tableKey),
              column: labels.column(source.tableKey, source.columnKey),
            }
          : source.kind === "constant"
            ? { kind: "constant", value: text(source.value) ?? "" }
            : source.kind === "formula"
              ? { kind: "formula", key: labels.formula(source.key) }
              : { kind: "input", key: labels.input(source.key) },
    evaluation: evaluationOf(quantity),
    parameters: quantityParameters(
      quantity,
      pooled,
      nameLabel(draft, tableOf(table)),
    ),
    pooled: pooled ? { label: pooled.label, basis: pooled.basis } : null,
    linkedModel:
      quantity.uncertainty.kind === "measurementModel"
        ? labels.model(quantity.uncertainty.key)
        : null,
    degreesOfFreedom: text(
      quantity.degreesOfFreedom ?? pooled?.degreesOfFreedom,
    ),
  };
}

function modelCoverage(model: MethodMeasurementModel): RecordCoverage {
  if ("coverageFactor" in model && model.coverageFactor !== undefined) {
    return {
      kind: "factor",
      factor: text(model.coverageFactor) ?? "",
      probability: text(model.coverageFactorProbability) ?? "",
    };
  }
  return {
    kind: "probability",
    probability: text(model.coverageProbability) ?? "",
    degreesOfFreedomRule: model.degreesOfFreedomRule ?? null,
    dominantContributionCoverage: model.dominantContributionCoverage ?? null,
  };
}

function recordModel(
  model: MethodMeasurementModel,
  labels: Labels,
  draft: MethodDraft,
): RecordModel {
  const phase = model.reporting?.phase ?? null;
  return {
    key: model.key,
    label: model.label,
    measurand: model.measurand ?? model.key,
    expression: model.expression,
    unit: model.outputUnit ?? null,
    table:
      model.scope?.kind === "table_row"
        ? labels.table(model.scope.tableKey)
        : null,
    phase,
    coverage: modelCoverage(model),
    quantities: model.quantities.map((quantity) =>
      recordQuantity(quantity, labels, draft, model.scope),
    ),
  };
}

function methodCoverage(draft: MethodDraft): RecordCoverage | null {
  const coverage = draft.coverage;
  if (coverage === undefined) return null;
  return coverage.kind === "factor"
    ? {
        kind: "factor",
        factor: text(coverage.factor) ?? "",
        probability: text(coverage.probability) ?? "",
      }
    : {
        kind: "probability",
        probability: text(coverage.probability) ?? "",
        degreesOfFreedomRule: coverage.degreesOfFreedomRule ?? null,
        dominantContributionCoverage: null,
      };
}

function flattenInputs(
  inputs: Record<string, unknown>,
  labels: Labels,
): RecordScenario["inputs"] {
  return Object.keys(inputs)
    .toSorted()
    .flatMap((key) => {
      const value = inputs[key];
      if (Array.isArray(value)) {
        return value.flatMap((row, index) =>
          isRecord(row)
            ? Object.keys(row)
                .toSorted()
                .map((column) => ({
                  name: `${labels.table(key)} ${index + 1} · ${labels.column(key, column)}`,
                  value: text(row[column]) ?? JSON.stringify(row[column]),
                }))
            : [
                {
                  name: `${labels.input(key)} ${index + 1}`,
                  value: text(row) ?? "",
                },
              ],
        );
      }
      return [
        {
          name: labels.input(key),
          value: text(value) ?? JSON.stringify(value),
        },
      ];
    });
}

function diagnosticsOf(row: Record<string, unknown>): RecordDiagnostic[] {
  const codes = records(row.diagnostics).flatMap((diagnostic) => {
    const code = text(diagnostic.code);
    return code !== null && isRecordDiagnosticCode(code) ? [code] : [];
  });
  return [...new Set(codes)].map((code) => ({
    code,
    action: DOUBT_CODES.has(code) ? "monte_carlo" : "shown_at_review",
  }));
}

function dominantOf(
  entry: Record<string, unknown>,
  row: Record<string, unknown>,
  index: number,
): RecordDominantContribution | null {
  const dominant = recordedDominantDistribution(
    { result: entry.result, dominantDistribution: entry.dominantDistribution },
    index,
  );
  if (dominant?.taken !== "distribution_factor") return null;
  const lines = modelBudgetLines(row);
  const nameOf = (symbol: string) =>
    lines.find((line) => line.symbol === symbol)?.label ?? symbol;
  return {
    quantity: nameOf(dominant.quantity),
    distribution: dominant.distribution,
    enlargedQuantities: dominant.enlargedQuantities.map(nameOf),
  };
}

function modelResults(
  preview: Record<string, unknown>,
  models: readonly MethodMeasurementModel[],
): RecordResult[] {
  return records(preview.measurementModelResults).flatMap((entry) => {
    const key = text(entry.key) ?? "";
    const model = models.find((candidate) => candidate.key === key);
    const rows = rowsOf(entry.result);
    const tabular = Array.isArray(entry.result);
    return rows.map((row, index) => ({
      modelKey: key,
      modelLabel: model?.label ?? key,
      row: tabular ? index : null,
      unit: model?.outputUnit ?? null,
      value: text(row.value) ?? "",
      combinedStandardUncertainty: text(row.combinedStandardUncertainty) ?? "",
      effectiveDegreesOfFreedom: text(row.effectiveDegreesOfFreedom) ?? "",
      coverageFactor: text(row.coverageFactor) ?? "",
      coverageDegreesOfFreedom: text(row.coverageDegreesOfFreedom),
      expandedUncertainty: text(row.expandedUncertainty) ?? "",
      dominant: dominantOf(entry, row, index),
      budget: records(row.budget).map((line) => ({
        symbol: text(line.symbol) ?? "",
        label: isRecord(line.metadata) ? text(line.metadata.label) : null,
        evaluation: budgetEvaluation(line.kind),
        estimate: text(line.estimate) ?? "",
        standardUncertainty: text(line.standardUncertainty) ?? "",
        sensitivity: text(line.sensitivity) ?? "",
        share: text(line.share) ?? "",
        degreesOfFreedom: text(line.degreesOfFreedom) ?? "",
      })),
      diagnostics: diagnosticsOf(row),
    }));
  });
}

function recordFits(
  preview: Record<string, unknown>,
  draft: MethodDraft,
): RecordFit[] {
  return recordedFitResults({ [RECORDED_KEY]: preview }).flatMap((result) => {
    const fit = draft.curveFits?.find(
      (candidate) => candidate.key === result.key,
    );
    if (!fit) return [];
    const center = text(fit.center === undefined ? null : String(fit.center));
    let largestShare: string | null = null;
    for (const point of result.points) {
      if (
        point.sharedVariance !== null &&
        (largestShare === null ||
          Number(point.sharedVariance) > Number(largestShare))
      ) {
        largestShare = point.sharedVariance;
      }
    }
    return [
      {
        title: fit.label,
        equation: curveFitEquation(
          result.parameters.map((parameter) => parameter.power),
          center === null || Number(center) === 0 ? null : center,
        ),
        uncertainty: fit.uncertainty,
        points: result.points.length,
        low: result.range?.low ?? null,
        high: result.range?.high ?? null,
        xUnit: fit.xUnit ?? null,
        unit: fit.outputUnit ?? null,
        parameters: result.parameters.map((parameter) => ({
          symbol: curveFitParameterSymbol(parameter.power),
          value: parameter.value,
          standardUncertainty: parameter.standardUncertainty,
        })),
        chiSquared: result.residualSumOfSquares,
        degreesOfFreedom: result.residualDegreesOfFreedom,
        residualStandardDeviation: result.residualStandardDeviation,
        refit:
          result.refit === null
            ? null
            : {
                standardDeviation: result.refit.standardDeviation,
                firstChiSquared: result.refit.firstChiSquared,
              },
        largestSharedShare:
          largestShare === null ? null : formatSharePercent(largestShare),
        resultFingerprint: result.resultFingerprint,
      },
    ];
  });
}

function recordScenarios(
  evidence: Evidence,
  draft: MethodDraft,
): RecordScenario[] {
  return evidence.scenarios.map((scenario) => {
    const preview =
      evidence.results.find((result) => result.scenarioKey === scenario.key) ??
      {};
    return {
      key: scenario.key,
      label: scenario.label,
      inputs: flattenInputs(scenario.inputs, labelsOf(draft)),
      results: modelResults(preview, draft.measurementModels),
      fits: recordFits(preview, draft),
      formulaResults: records(preview.formulaResults).map((formula) => {
        const key = text(formula.key) ?? "";
        const values = Array.isArray(formula.value)
          ? formula.value.map((value) => text(value) ?? "")
          : [text(formula.value) ?? ""];
        return {
          key,
          label:
            draft.formulas.find((candidate) => candidate.key === key)?.label ??
            null,
          values,
        };
      }),
    };
  });
}

function intervalEnd(value: unknown, end: "low" | "high"): string | null {
  return isRecord(value) ? text(value[end]) : null;
}

const DIRECTIONS = ["wider", "shorter", "equal"] as const;
const STATES = ["within", "undecided", "beyond"] as const;
const DELTA_BASES = ["gum", "secondOrder", "monteCarlo"] as const;
const SERIES = ["observations", "stated"] as const;

function oneOf<const T extends string>(
  allowed: readonly T[],
  value: unknown,
): T | null {
  return allowed.find((item) => item === value) ?? null;
}

function recordEndpoint(value: unknown): RecordMonteCarloEndpoint | null {
  if (!isRecord(value)) return null;
  const direction = oneOf(DIRECTIONS, value.direction);
  const state = oneOf(STATES, value.state);
  const difference = text(value.difference);
  return direction === null || state === null || difference === null
    ? null
    : { direction, difference, state };
}

function recordTypeA(value: unknown): RecordMonteCarloRun["typeA"] {
  if (!isRecord(value) || value.explains !== true) return null;
  const outcome = isRecord(value.outcome) ? value.outcome : {};
  const assessment = isRecord(outcome.assessment) ? outcome.assessment : {};
  return {
    quantities: records(value.quantities).flatMap((quantity) => {
      const symbol = text(quantity.symbol);
      const readings = text(quantity.readings);
      const degreesOfFreedom = text(quantity.degreesOfFreedom);
      const series = oneOf(SERIES, quantity.series);
      return symbol === null ||
        readings === null ||
        degreesOfFreedom === null ||
        series === null
        ? []
        : [{ symbol, readings, degreesOfFreedom, series }];
    }),
    asNormal: text(assessment.outcome) ?? "",
  };
}

function monteCarloConfirmation(
  evidence: unknown,
  nameOf: (userId: string) => string,
): RecordMonteCarlo["confirmation"] {
  const confirmation = isRecord(evidence)
    ? evidence.monteCarloConfirmation
    : null;
  if (!isRecord(confirmation)) return null;
  const finding = confirmation.finding;
  const by = text(confirmation.confirmedBy);
  const at = text(confirmation.confirmedAt);
  return by === null ||
    at === null ||
    (finding !== "optimistic" && finding !== "optimisticTypeA")
    ? null
    : { finding, by: nameOf(by), at };
}

function recordMonteCarlo(
  stored: unknown,
  methodFingerprint: string,
  publicationEvidence: unknown,
  nameOf: (userId: string) => string,
): RecordMonteCarlo | null {
  if (!isRecord(stored) || stored.methodFingerprint !== methodFingerprint) {
    return null;
  }
  return {
    verdict: text(stored.verdict) ?? "",
    ranBy: nameOf(text(stored.ranBy) ?? ""),
    ranAt: text(stored.ranAt) ?? "",
    confirmation: monteCarloConfirmation(publicationEvidence, nameOf),
    runs: records(stored.runs).map((run) => {
      const outcome = isRecord(run.outcome) ? run.outcome : {};
      const assessment = isRecord(outcome.assessment) ? outcome.assessment : {};
      const monteCarlo = isRecord(outcome.monteCarlo) ? outcome.monteCarlo : {};
      const againstGum = isRecord(monteCarlo.againstGum)
        ? monteCarlo.againstGum
        : {};
      const typeA = recordTypeA(outcome.typeA);
      const assessed = text(assessment.outcome) ?? "";
      const row = run.row;
      return {
        scenarioLabel: text(run.scenarioLabel) ?? "",
        modelLabel: text(run.modelLabel) ?? "",
        row: typeof row === "number" ? row : null,
        unit: text(run.unit),
        outcome:
          outcome.kind === "run"
            ? assessed === "optimistic" && typeA !== null
              ? "optimisticTypeA"
              : assessed
            : (text(outcome.kind) ?? ""),
        gumLow: intervalEnd(outcome.gumInterval, "low"),
        gumHigh: intervalEnd(outcome.gumInterval, "high"),
        monteCarloLow: intervalEnd(monteCarlo.symmetricInterval, "low"),
        monteCarloHigh: intervalEnd(monteCarlo.symmetricInterval, "high"),
        trials: text(monteCarlo.trials),
        trialCap: text(monteCarlo.trialCap),
        delta: text(againstGum.delta),
        deltaBasis: oneOf(DELTA_BASES, assessment.deltaBasis),
        low: recordEndpoint(assessment.low),
        high: recordEndpoint(assessment.high),
        typeA,
      };
    }),
  };
}

function versionChanges(
  source: ValidationRecordSource,
  scenarios: readonly RecordScenario[],
  evidence: Evidence,
  engine: MethodEngine,
): RecordVersionChanges {
  if (source.previousVersion === null) return { kind: "first" };
  const previous = source.previous;
  if (previous === null) {
    return {
      kind: "parent_unavailable",
      previousVersion: source.previousVersion,
    };
  }
  let draft: MethodDraft;
  try {
    draft = storedDraft(previous);
  } catch {
    return { kind: "parent_unavailable", previousVersion: previous.version };
  }
  const compiled = compileMethodDraft(draft, {
    engine,
    previewScenarios: evidence.scenarios,
    includePreviewScenariosInFingerprint: false,
  });
  if (!compiled.ok) {
    return { kind: "parent_unavailable", previousVersion: previous.version };
  }
  const changes: RecordChange[] = [];
  const unevaluated: { scenarioLabel: string; reason: string }[] = [];
  for (const scenario of scenarios) {
    const preview = compiled.previewResults.find(
      (result) => result.scenarioKey === scenario.key,
    );
    const failure = preview?.diagnostics.find(
      (diagnostic) => diagnostic.severity === "error",
    );
    if (!preview || failure) {
      unevaluated.push({
        scenarioLabel: scenario.label,
        reason: failure?.code ?? "PREVIEW_FAILED",
      });
      continue;
    }
    const before = modelResults(
      JSON.parse(JSON.stringify(preview)),
      draft.measurementModels,
    );
    for (const after of scenario.results) {
      const match = before.find(
        (result) =>
          result.modelKey === after.modelKey && result.row === after.row,
      );
      if (!match) continue;
      for (const [quantity, field] of RESULT_FIELDS) {
        if (match[field] !== after[field]) {
          changes.push({
            scenarioLabel: scenario.label,
            modelLabel: after.modelLabel,
            row: after.row,
            quantity,
            before: match[field],
            after: after[field],
          });
        }
      }
    }
  }
  return {
    kind: "compared",
    previousVersion: previous.version,
    previousFingerprint: previous.methodFingerprint,
    sameDefinition:
      previous.methodFingerprint !== null &&
      previous.methodFingerprint === source.method.methodFingerprint,
    changes,
    unevaluated,
  };
}

function comparedResult(
  scenarios: readonly RecordScenario[],
  comparison: LaboratoryMethodValidation["comparisons"][number],
) {
  const scenario = scenarios.find(
    (candidate) => candidate.key === comparison.scenarioKey,
  );
  const result = scenario?.results.find(
    (candidate) =>
      candidate.modelKey === comparison.resultKey &&
      candidate.row === comparison.row,
  );
  return {
    scenario,
    result: result === undefined || result.value === null ? null : result,
  };
}

export function unresolvedComparisons(
  method: StoredMethodVersion,
  validation: LaboratoryMethodValidation,
): number[] | null {
  const evidence = storedEvidence(method);
  if (evidence === null) return null;
  const scenarios = recordScenarios(evidence, storedDraft(method));
  return validation.comparisons.flatMap((comparison, index) =>
    comparedResult(scenarios, comparison).result === null ? [index] : [],
  );
}

function laboratoryValidation(
  events: readonly StoredMethodEvent[],
  methodFingerprint: string,
  scenarios: readonly RecordScenario[],
  engine: MethodEngine,
): RecordLaboratoryValidation | null {
  const latest = events
    .filter(
      (event) =>
        event.action === LABORATORY_VALIDATION_ACTION &&
        isRecord(event.changes) &&
        event.changes.methodFingerprint === methodFingerprint,
    )
    .at(-1);
  if (!latest || !isRecord(latest.changes)) return null;
  const parsed = LaboratoryMethodValidationSchema.safeParse(
    latest.changes.validation,
  );
  if (!parsed.success) return null;
  const validation = parsed.data;
  const comparisons: RecordComparison[] = validation.comparisons.map(
    (comparison) => {
      const { scenario, result } = comparedResult(scenarios, comparison);
      const value = result?.value ?? null;
      const expanded = result?.expandedUncertainty ?? null;
      return {
        scenarioLabel: scenario?.label ?? comparison.scenarioKey,
        resultLabel: result?.modelLabel ?? comparison.resultKey,
        row: comparison.row,
        unit: result?.unit ?? null,
        value,
        expandedUncertainty: expanded,
        referenceValue: comparison.referenceValue,
        referenceExpandedUncertainty:
          comparison.referenceExpandedUncertainty ?? null,
        ...(value === null
          ? { difference: null, normalizedError: null, agrees: null }
          : normalizedErrorOf(engine, {
              value,
              expandedUncertainty: expanded,
              referenceValue: comparison.referenceValue,
              referenceExpandedUncertainty:
                comparison.referenceExpandedUncertainty ?? null,
            })),
      };
    },
  );
  return {
    intendedUse: validation.intendedUse,
    requirements: validation.requirements,
    reference: validation.reference,
    comparisons,
    statement: validation.statement,
    recordedBy: latest.performedByName ?? "—",
    recordedAt: latest.performedAt.toISOString(),
  };
}

export type ValidationRecordOutcome =
  | { ok: true; data: MethodValidationRecordData }
  | { ok: false; reason: "no_evidence" };

export function methodValidationRecordData(
  source: ValidationRecordSource,
  engine: MethodEngine,
  nameOf: (userId: string) => string,
): ValidationRecordOutcome {
  const method = source.method;
  const evidence = storedEvidence(method);
  if (evidence === null || method.methodFingerprint === null) {
    return { ok: false, reason: "no_evidence" };
  }
  const draft = storedDraft(method);
  const scenarios = recordScenarios(evidence, draft);
  const rule = parseDecisionRule(
    isRecord(method.certificateContent)
      ? method.certificateContent.decisionRule
      : undefined,
  );
  const transitions: RecordTransition[] = source.events
    .filter((event) => event.action !== "update")
    .map((event) => ({
      action: event.action,
      by: event.performedByName ?? "—",
      at: event.performedAt.toISOString(),
    }));
  return {
    ok: true,
    data: {
      lab: { name: source.labName },
      timeZone: source.timeZone,
      method: {
        name: method.name,
        version: method.version,
        status: method.status,
        templateName: source.templateName,
        templateVersion: method.templateVersion,
        templateAwaitsValidation: source.templateAwaitsValidation,
        scope: source.scope,
      },
      evidence: {
        kind: evidence.kind,
        compiledAt: text(evidence.record.compiledAt) ?? "",
      },
      identity: {
        applicationRelease: text(evidence.record.applicationRelease),
        engineVersion: text(evidence.record.engineVersion) ?? "",
        contractVersion: text(evidence.record.engineContractVersion) ?? "",
        moduleSha256: text(evidence.record.engineModuleSha256) ?? "",
        methodFingerprint: method.methodFingerprint,
        publicationFingerprint: text(evidence.record.publicationFingerprint),
      },
      coverage: methodCoverage(draft),
      decisionRule:
        rule === null
          ? null
          : {
              kind: rule.kind,
              specification: rule.specification,
              guardBandMultiplier:
                rule.kind === "simple_acceptance"
                  ? null
                  : rule.guardBand.multiplier,
              guardBandBasis:
                rule.kind === "simple_acceptance" ? null : rule.guardBand.basis,
              conformanceProbabilityOnCertificate:
                rule.conformanceProbabilityOnCertificate,
            },
      models: draft.measurementModels.map((model) =>
        recordModel(model, labelsOf(draft), draft),
      ),
      formulas: draft.formulas.map((formula) => ({
        key: formula.key,
        label: formula.label,
        expression: labelledExpression(
          formula.expression,
          nameLabel(
            draft,
            formula.scope?.kind === "table_row" ? formula.scope.tableKey : null,
          ),
        ),
        unit: formula.outputUnit ?? null,
      })),
      scenarios,
      linkedModels: draft.measurementModels
        .filter((model) =>
          model.quantities.some(
            (quantity) => quantity.uncertainty.kind === "measurementModel",
          ),
        )
        .map((model) => model.label),
      monteCarlo: recordMonteCarlo(
        method.monteCarloValidation,
        method.methodFingerprint,
        method.publicationEvidence,
        nameOf,
      ),
      transitions,
      changes: versionChanges(source, scenarios, evidence, engine),
      laboratoryValidation: laboratoryValidation(
        source.events,
        method.methodFingerprint,
        scenarios,
        engine,
      ),
    },
  };
}
