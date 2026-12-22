import {
  CONFORMITY_RESULTS_KEY,
  conformityMargin,
  decidePoint,
  decisionRuleOf,
  ilacGuardBandOf,
  type ConformityDistribution,
  type ConformityPoint,
  type ConformityRecord,
  type ConformityTable,
  type DecisionRule,
  type PointDecision,
} from "@calibra-facil/shared/decision-rule";
import {
  ENGINE_WORKING_PRECISION,
  canonicalDecimalText,
  compareDecimalText,
  decimalOfRational,
  divideRationals,
  rationalOfDecimal,
  signOfDecimal,
  subtractDecimals,
  toExactDecimal,
  truncateToInteger,
  type ExactDecimal,
} from "@calibra-facil/shared/decimal";
import {
  recordedDominantDistribution,
  recordedResultSource,
  reportedResultSets,
  reportedValues,
  resultValueOutput,
  type ReportedMethodLike,
  type ReportedOutput,
  type ReportedResultSet,
  type ReportedResultSource,
} from "@calibra-facil/shared/measurement-report";
import { isRecord } from "@calibra-facil/shared/record";
import type { MethodEngine } from "./engine";
import { runOfficialExecution } from "./execution-core";
import type { CompiledMethod } from "./types";

export { CONFORMITY_RESULTS_KEY };

type BoundedDistribution = Exclude<ConformityDistribution["kind"], "student_t">;

const STANDARDIZED_CDF: Readonly<
  Record<BoundedDistribution, (z: string) => string>
> = {
  rectangular: (z) => `min(1, max(0, (1 + (${z}) / sqrt(3)) / 2))`,
  triangular: (z) => {
    const c = `min(1, max(-1, (${z}) / sqrt(6)))`;
    return `(1 / 2 + ${c} - ${c} * abs(${c}) / 2)`;
  },
  uShaped: (z) => `(1 / 2 + asin(min(1, max(-1, (${z}) / sqrt(2)))) / pi())`,
};

function engineText(value: ExactDecimal): string {
  return canonicalDecimalText(value);
}

function quotient(numerator: ExactDecimal, denominator: ExactDecimal): string {
  return engineText(
    decimalOfRational(
      divideRationals(
        rationalOfDecimal(numerator),
        rationalOfDecimal(denominator),
      ),
      ENGINE_WORKING_PRECISION,
    ),
  );
}

function studentCdf(
  engine: MethodEngine,
  t: string,
  degreesOfFreedom: string,
): string | null {
  const [outcome] = engine.batch([
    { op: "statistics.studentTCdf", input: { t, degreesOfFreedom } },
  ]);
  return outcome?.ok ? outcome.result.cdf : null;
}

function evaluate(
  engine: MethodEngine,
  formula: string,
  values: Record<string, string>,
): string | null {
  const [outcome] = engine.batch([
    { op: "formula.evaluate", input: { formula, values } },
  ]);
  return outcome?.ok ? outcome.result.value : null;
}

function complement(probability: string | null): string | null {
  if (probability === null) return null;
  const exact = toExactDecimal(probability);
  const one = toExactDecimal("1");
  return exact === null || one === null
    ? null
    : engineText(subtractDecimals(one, exact));
}

export type ConformanceInput = {
  readonly value: string;
  readonly lowerLimit: string | null;
  readonly upperLimit: string | null;
  readonly combinedStandardUncertainty: string;
  readonly distribution: ConformityDistribution;
};

export function conformanceProbability(
  engine: MethodEngine,
  input: ConformanceInput,
): string | null {
  const value = toExactDecimal(input.value);
  const u = toExactDecimal(input.combinedStandardUncertainty);
  if (value === null || u === null || signOfDecimal(u) <= 0) return null;
  const distribution = input.distribution;
  if (distribution.kind === "student_t") {
    const below = (limit: string | null): string | null => {
      if (limit === null) return null;
      const exact = toExactDecimal(limit);
      return exact === null
        ? null
        : studentCdf(
            engine,
            quotient(subtractDecimals(exact, value), u),
            distribution.degreesOfFreedom,
          );
    };
    const upper = input.upperLimit === null ? "1" : below(input.upperLimit);
    const lower = input.lowerLimit === null ? "0" : below(input.lowerLimit);
    const exactUpper = upper === null ? null : toExactDecimal(upper);
    const exactLower = lower === null ? null : toExactDecimal(lower);
    return exactUpper === null || exactLower === null
      ? null
      : engineText(subtractDecimals(exactUpper, exactLower));
  }
  const cdf = STANDARDIZED_CDF[distribution.kind];
  const values: Record<string, string> = {
    y: input.value,
    u: input.combinedStandardUncertainty,
  };
  const upper = input.upperLimit === null ? "1" : cdf(`(upper_limit - y) / u`);
  const lower = input.lowerLimit === null ? "0" : cdf(`(lower_limit - y) / u`);
  if (input.upperLimit !== null) values.upper_limit = input.upperLimit;
  if (input.lowerLimit !== null) values.lower_limit = input.lowerLimit;
  return evaluate(engine, `${upper} - ${lower}`, values);
}

export function decisionRiskOf(
  rule: DecisionRule,
  decision: PointDecision,
  probability: string | null,
): string | null {
  if (rule.kind === "guarded_rejection") {
    return decision === "fail" ? probability : null;
  }
  return decision === "pass" ? complement(probability) : null;
}

function bearsRiskClaim(rule: DecisionRule, decision: PointDecision): boolean {
  return rule.kind === "guarded_rejection"
    ? decision === "fail"
    : decision === "pass";
}

function truncatedDegreesOfFreedom(value: unknown): string | null {
  if (value === "Infinity") return "Infinity";
  const exact = toExactDecimal(value);
  if (exact === null) return null;
  const whole = truncateToInteger(exact);
  return whole >= 1n ? whole.toString() : null;
}

function modelEntry(
  output: ReportedOutput,
  source: ReportedResultSource,
  index: number,
): {
  model: ReportedResultSource["models"][number];
  row: Record<string, unknown>;
} | null {
  const model = source.models.find((entry) => entry.key === output.key);
  if (!model) return null;
  const rows = Array.isArray(model.result) ? model.result : [model.result];
  const row = rows[index];
  return isRecord(row) ? { model, row } : null;
}

function dominantDiagnostic(
  row: Record<string, unknown>,
): ConformityDistribution | null {
  const diagnostics = Array.isArray(row.diagnostics) ? row.diagnostics : [];
  for (const diagnostic of diagnostics) {
    if (
      !isRecord(diagnostic) ||
      diagnostic.code !== "DIAG_DOMINANT_NON_NORMAL_CONTRIBUTION" ||
      !isRecord(diagnostic.params)
    ) {
      continue;
    }
    const { quantity, distribution } = diagnostic.params;
    if (
      typeof quantity === "string" &&
      (distribution === "rectangular" ||
        distribution === "triangular" ||
        distribution === "uShaped")
    ) {
      return { kind: distribution, quantity };
    }
  }
  return null;
}

export function rowDistribution(
  set: ReportedResultSet,
  source: ReportedResultSource,
  index: number,
  effectiveDegreesOfFreedom: string | null,
): ConformityDistribution | null {
  const expanded = set.outputs.expanded_uncertainty;
  if (expanded?.source.kind === "model") {
    const entry = modelEntry(expanded, source, index);
    if (entry === null) return null;
    const annotated = recordedDominantDistribution(entry.model, index);
    if (annotated) {
      return { kind: annotated.distribution, quantity: annotated.quantity };
    }
    const diagnosed = dominantDiagnostic(entry.row);
    if (diagnosed) return diagnosed;
    const stated = entry.row.coverageDegreesOfFreedom;
    if (typeof stated === "string") {
      return { kind: "student_t", degreesOfFreedom: stated };
    }
    const truncated = truncatedDegreesOfFreedom(
      entry.row.effectiveDegreesOfFreedom,
    );
    return truncated === null
      ? null
      : { kind: "student_t", degreesOfFreedom: truncated };
  }
  const truncated = truncatedDegreesOfFreedom(effectiveDegreesOfFreedom);
  return truncated === null
    ? null
    : { kind: "student_t", degreesOfFreedom: truncated };
}

function valuesOf(
  output: ReportedOutput | undefined,
  source: ReportedResultSource,
): Array<string | null> {
  return output ? reportedValues(output, source) : [];
}

function evaluateTable(
  engine: MethodEngine,
  rule: DecisionRule,
  set: ReportedResultSet,
  source: ReportedResultSource,
): ConformityTable | null {
  const valueOutput = resultValueOutput(set);
  const lowerOutput = set.outputs.tolerance_lower_limit;
  const upperOutput = set.outputs.tolerance_upper_limit;
  if (!valueOutput || (!lowerOutput && !upperOutput)) return null;
  const values = valuesOf(valueOutput, source);
  const lowers = valuesOf(lowerOutput, source);
  const uppers = valuesOf(upperOutput, source);
  const expanded = valuesOf(set.outputs.expanded_uncertainty, source);
  const combined = valuesOf(set.outputs.combined_standard_uncertainty, source);
  const degrees = valuesOf(set.outputs.effective_degrees_of_freedom, source);
  const points: ConformityPoint[] = [];
  values.forEach((value, row) => {
    if (value === null) return;
    const lowerLimit = lowerOutput ? (lowers[row] ?? null) : null;
    const upperLimit = upperOutput ? (uppers[row] ?? null) : null;
    const expandedUncertainty = expanded[row] ?? null;
    const combinedStandardUncertainty = combined[row] ?? null;
    const limits = { lower: lowerLimit, upper: upperLimit };
    const decision = decidePoint(rule, {
      value,
      ...limits,
      expandedUncertainty,
    });
    const margin = conformityMargin(value, limits);
    const distribution =
      combinedStandardUncertainty === null
        ? null
        : rowDistribution(set, source, row, degrees[row] ?? null);
    const probability =
      distribution === null || combinedStandardUncertainty === null
        ? null
        : conformanceProbability(engine, {
            value,
            lowerLimit,
            upperLimit,
            combinedStandardUncertainty,
            distribution,
          });
    const risk = decisionRiskOf(rule, decision, probability);
    points.push({
      row,
      value,
      lowerLimit,
      upperLimit,
      expandedUncertainty,
      combinedStandardUncertainty,
      decision,
      margin: margin === null ? null : engineText(margin),
      distribution,
      conformanceProbability: probability,
      decisionRisk: risk,
    });
  });
  return {
    tableKey: set.tableKey ?? "",
    phase: set.phase,
    valueKey: valueOutput.key,
    points,
  };
}

export function evaluateConformity(input: {
  engine: MethodEngine;
  rule: DecisionRule;
  method: ReportedMethodLike;
  results: Readonly<Record<string, unknown>>;
}): ConformityRecord {
  const source = recordedResultSource(input.results);
  const tables = reportedResultSets(input.method).flatMap((set) => {
    const table = evaluateTable(input.engine, input.rule, set, source);
    return table === null ? [] : [table];
  });
  const band = ilacGuardBandOf(input.rule);
  const points = tables.flatMap((table) => table.points);
  const claimHolds =
    band !== null &&
    points.length > 0 &&
    points.every(
      (point) =>
        point.decision !== "undetermined" &&
        (!bearsRiskClaim(input.rule, point.decision) ||
          (point.decisionRisk !== null &&
            compareDecimalText(point.decisionRisk, band.bound) <= 0)),
    );
  return {
    rule: input.rule,
    risk:
      input.rule.kind === "guarded_rejection" ? "false_reject" : "false_accept",
    ilacBound: band?.bound ?? null,
    claimHolds,
    tables,
  };
}

export function declaresToleranceLimits(method: ReportedMethodLike): boolean {
  return reportedResultSets(method).some(
    (set) =>
      set.outputs.tolerance_lower_limit !== undefined ||
      set.outputs.tolerance_upper_limit !== undefined,
  );
}

export function withConformityRecord(params: {
  readonly engine: MethodEngine;
  readonly methodSnapshot: unknown;
  readonly results: Record<string, unknown>;
}): Record<string, unknown> {
  const rule = decisionRuleOf(params.methodSnapshot);
  if (rule === null) return params.results;
  const snapshot = isRecord(params.methodSnapshot) ? params.methodSnapshot : {};
  return {
    ...params.results,
    [CONFORMITY_RESULTS_KEY]: evaluateConformity({
      engine: params.engine,
      rule,
      method: {
        formulas: Array.isArray(snapshot.formulas) ? snapshot.formulas : [],
        measurementModels: Array.isArray(snapshot.measurementModels)
          ? snapshot.measurementModels
          : [],
      },
      results: params.results,
    }),
  };
}

export function runRecordedOfficialExecution(
  compiledMethod: CompiledMethod,
  sources: Parameters<typeof runOfficialExecution>[1] & {
    readonly methodSnapshot: unknown;
  },
): ReturnType<typeof runOfficialExecution> {
  const { methodSnapshot, ...execution } = sources;
  const official = runOfficialExecution(compiledMethod, execution);
  return {
    execution: official.execution,
    results: withConformityRecord({
      engine: sources.engine,
      methodSnapshot,
      results: official.results,
    }),
  };
}
