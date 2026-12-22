import {
  DECIMAL_ZERO,
  addDecimals,
  compareDecimals,
  isZeroDecimal,
  multiplyDecimals,
  negateDecimal,
  signOfDecimal,
  subtractDecimals,
  toExactDecimal,
  type ExactDecimal,
} from "./decimal";
import { isRecord } from "./record";
import { uiText, uiTextRecord } from "./ui-text.js";

export const DECISION_RULE_KINDS = [
  "simple_acceptance",
  "guarded_acceptance",
  "guarded_rejection",
  "non_binary",
] as const;

export type DecisionRuleKind = (typeof DECISION_RULE_KINDS)[number];

export const GUARD_BAND_BASES = ["ilac_g8", "customer_agreed"] as const;

export type GuardBandBasis = (typeof GUARD_BAND_BASES)[number];

export type DecisionRisk = "false_accept" | "false_reject";

export type IlacGuardBand = {
  readonly multiplier: string;
  readonly risk: DecisionRisk;
  readonly bound: string;
};

export const ILAC_G8_GUARD_BANDS: Readonly<
  Record<
    Exclude<DecisionRuleKind, "simple_acceptance">,
    readonly IlacGuardBand[]
  >
> = {
  guarded_acceptance: [
    { multiplier: "3", risk: "false_accept", bound: "0.000001" },
    { multiplier: "1.5", risk: "false_accept", bound: "0.0016" },
    { multiplier: "1", risk: "false_accept", bound: "0.025" },
    { multiplier: "0.83", risk: "false_accept", bound: "0.05" },
  ],
  non_binary: [
    { multiplier: "3", risk: "false_accept", bound: "0.000001" },
    { multiplier: "1.5", risk: "false_accept", bound: "0.0016" },
    { multiplier: "1", risk: "false_accept", bound: "0.025" },
    { multiplier: "0.83", risk: "false_accept", bound: "0.05" },
  ],
  guarded_rejection: [
    { multiplier: "1", risk: "false_reject", bound: "0.025" },
  ],
};

export const SIMPLE_ACCEPTANCE_BOUND: IlacGuardBand = {
  multiplier: "0",
  risk: "false_accept",
  bound: "0.5",
};

export type GuardBand = {
  readonly basis: GuardBandBasis;
  readonly multiplier: string;
};

export type DecisionRule =
  | {
      readonly kind: "simple_acceptance";
      readonly specification: string;
      readonly conformanceProbabilityOnCertificate: boolean;
    }
  | {
      readonly kind: Exclude<DecisionRuleKind, "simple_acceptance">;
      readonly guardBand: GuardBand;
      readonly specification: string;
      readonly conformanceProbabilityOnCertificate: boolean;
    };

export type PointDecision =
  | "pass"
  | "conditional_pass"
  | "conditional_fail"
  | "fail"
  | "undetermined";

export const DECISION_RULE_LABELS: Record<DecisionRuleKind, string> =
  uiTextRecord({
    simple_acceptance: uiText("Aceitação simples (sem banda de guarda)"),
    guarded_acceptance: uiText(
      "Aceitação com banda de guarda (binária: conforme ou não conforme)",
    ),
    guarded_rejection: uiText(
      "Rejeição com banda de guarda (binária, a banda fica fora da tolerância)",
    ),
    non_binary: uiText(
      "Regra não binária (conforme, conforme condicional, não conforme condicional, não conforme)",
    ),
  });

export const GUARD_BAND_BASIS_LABELS: Record<GuardBandBasis, string> =
  uiTextRecord({
    ilac_g8: uiText("Um valor da ILAC-G8"),
    customer_agreed: uiText("Um valor acordado com o cliente"),
  });

export function isDecisionRuleKind(value: unknown): value is DecisionRuleKind {
  return (
    typeof value === "string" &&
    DECISION_RULE_KINDS.some((kind) => kind === value)
  );
}

function isGuardBandBasis(value: unknown): value is GuardBandBasis {
  return (
    typeof value === "string" &&
    GUARD_BAND_BASES.some((basis) => basis === value)
  );
}

export function ilacGuardBandOf(rule: DecisionRule): IlacGuardBand | null {
  if (rule.kind === "simple_acceptance") return SIMPLE_ACCEPTANCE_BOUND;
  if (rule.guardBand.basis !== "ilac_g8") return null;
  const multiplier = toExactDecimal(rule.guardBand.multiplier);
  if (multiplier === null) return null;
  return (
    ILAC_G8_GUARD_BANDS[rule.kind].find((band) => {
      const candidate = toExactDecimal(band.multiplier);
      return candidate !== null && compareDecimals(candidate, multiplier) === 0;
    }) ?? null
  );
}

export function guardBandMultiplierOf(rule: DecisionRule): ExactDecimal | null {
  if (rule.kind === "simple_acceptance") return DECIMAL_ZERO;
  const multiplier = toExactDecimal(rule.guardBand.multiplier);
  return multiplier !== null && signOfDecimal(multiplier) > 0
    ? multiplier
    : null;
}

export function decisionRuleProblem(rule: DecisionRule): string | null {
  if (rule.specification.trim() === "") return "specification_missing";
  if (rule.kind === "simple_acceptance") return null;
  if (guardBandMultiplierOf(rule) === null) return "multiplier_not_positive";
  if (rule.guardBand.basis === "ilac_g8" && ilacGuardBandOf(rule) === null) {
    return "multiplier_not_in_ilac_g8";
  }
  return null;
}

export function parseDecisionRule(value: unknown): DecisionRule | null {
  if (!isRecord(value) || !isDecisionRuleKind(value.kind)) return null;
  if (typeof value.specification !== "string") return null;
  if (typeof value.conformanceProbabilityOnCertificate !== "boolean") {
    return null;
  }
  const base = {
    specification: value.specification,
    conformanceProbabilityOnCertificate:
      value.conformanceProbabilityOnCertificate,
  };
  if (value.kind === "simple_acceptance") {
    return { kind: "simple_acceptance", ...base };
  }
  const band = value.guardBand;
  if (
    !isRecord(band) ||
    !isGuardBandBasis(band.basis) ||
    typeof band.multiplier !== "string"
  ) {
    return null;
  }
  return {
    kind: value.kind,
    guardBand: { basis: band.basis, multiplier: band.multiplier },
    ...base,
  };
}

export function decisionRuleOf(methodSnapshot: unknown): DecisionRule | null {
  if (!isRecord(methodSnapshot)) return null;
  const content = methodSnapshot.certificateContent;
  if (!isRecord(content)) return null;
  return parseDecisionRule(content.decisionRule);
}

export type ToleranceLimits = {
  readonly lower: unknown;
  readonly upper: unknown;
};

export type PointMeasurement = ToleranceLimits & {
  readonly value: unknown;
  readonly expandedUncertainty: unknown;
};

type ExactLimits = {
  lower: ExactDecimal | null;
  upper: ExactDecimal | null;
};

function exactLimitsOf(limits: ToleranceLimits): ExactLimits | null {
  const lower =
    limits.lower === null || limits.lower === undefined
      ? null
      : toExactDecimal(limits.lower);
  const upper =
    limits.upper === null || limits.upper === undefined
      ? null
      : toExactDecimal(limits.upper);
  if (lower === null && limits.lower !== null && limits.lower !== undefined) {
    return null;
  }
  if (upper === null && limits.upper !== null && limits.upper !== undefined) {
    return null;
  }
  if (lower === null && upper === null) return null;
  if (lower !== null && upper !== null && compareDecimals(lower, upper) > 0) {
    return null;
  }
  return { lower, upper };
}

function within(
  value: ExactDecimal,
  limits: ExactLimits,
  offset: ExactDecimal,
): boolean {
  const aboveLower =
    limits.lower === null ||
    compareDecimals(value, addDecimals(limits.lower, offset)) >= 0;
  const belowUpper =
    limits.upper === null ||
    compareDecimals(value, subtractDecimals(limits.upper, offset)) <= 0;
  return aboveLower && belowUpper;
}

export function conformityMargin(
  value: unknown,
  limits: ToleranceLimits,
): ExactDecimal | null {
  const exactValue = toExactDecimal(value);
  const exact = exactLimitsOf(limits);
  if (exactValue === null || exact === null) return null;
  const distances = [
    exact.lower === null ? null : subtractDecimals(exactValue, exact.lower),
    exact.upper === null ? null : subtractDecimals(exact.upper, exactValue),
  ].filter((distance): distance is ExactDecimal => distance !== null);
  const [first, ...rest] = distances;
  if (first === undefined) return null;
  return rest.reduce(
    (smallest, distance) =>
      compareDecimals(distance, smallest) < 0 ? distance : smallest,
    first,
  );
}

export function decidePoint(
  rule: DecisionRule,
  point: PointMeasurement,
): PointDecision {
  const value = toExactDecimal(point.value);
  const limits = exactLimitsOf(point);
  if (value === null || limits === null) return "undetermined";
  const zero = DECIMAL_ZERO;
  if (rule.kind === "simple_acceptance") {
    return within(value, limits, zero) ? "pass" : "fail";
  }
  const multiplier = guardBandMultiplierOf(rule);
  const uncertainty = toExactDecimal(point.expandedUncertainty);
  if (multiplier === null || uncertainty === null) return "undetermined";
  const magnitude =
    signOfDecimal(uncertainty) < 0 ? negateDecimal(uncertainty) : uncertainty;
  if (isZeroDecimal(magnitude)) {
    return within(value, limits, zero) ? "pass" : "fail";
  }
  const guard = multiplyDecimals(multiplier, magnitude);
  if (rule.kind === "guarded_acceptance") {
    return within(value, limits, guard) ? "pass" : "fail";
  }
  if (rule.kind === "guarded_rejection") {
    return within(value, limits, negateDecimal(guard)) ? "pass" : "fail";
  }
  if (within(value, limits, guard)) return "pass";
  if (within(value, limits, zero)) return "conditional_pass";
  if (within(value, limits, negateDecimal(guard))) return "conditional_fail";
  return "fail";
}

export function isNonConformingDecision(decision: PointDecision): boolean {
  return decision === "fail" || decision === "conditional_fail";
}

export type PointsConformity = "CONFORMING" | "NON_CONFORMING" | "UNKNOWN";

export type PointsDecision = {
  conformity: PointsConformity;
  decisions: PointDecision[];
  pointsTotal: number;
  pointsWithin: number;
};

function isWithin(decision: PointDecision): boolean {
  return decision === "pass" || decision === "conditional_pass";
}

export function summarizeDecisions(
  decisions: readonly PointDecision[],
): PointsDecision {
  const pointsTotal = decisions.length;
  const conformity: PointsConformity =
    pointsTotal === 0
      ? "UNKNOWN"
      : decisions.some(isNonConformingDecision)
        ? "NON_CONFORMING"
        : decisions.some((decision) => decision === "undetermined")
          ? "UNKNOWN"
          : "CONFORMING";
  return {
    conformity,
    decisions: [...decisions],
    pointsTotal,
    pointsWithin: decisions.filter(isWithin).length,
  };
}

export const CONFORMITY_RESULTS_KEY = "__conformity";

export const CONFORMITY_DISTRIBUTIONS = [
  "student_t",
  "rectangular",
  "triangular",
  "uShaped",
] as const;

export type ConformityDistribution =
  | { readonly kind: "student_t"; readonly degreesOfFreedom: string }
  | {
      readonly kind: "rectangular" | "triangular" | "uShaped";
      readonly quantity: string;
    };

export type ConformityPoint = {
  readonly row: number;
  readonly value: string;
  readonly lowerLimit: string | null;
  readonly upperLimit: string | null;
  readonly expandedUncertainty: string | null;
  readonly combinedStandardUncertainty: string | null;
  readonly decision: PointDecision;
  readonly margin: string | null;
  readonly distribution: ConformityDistribution | null;
  readonly conformanceProbability: string | null;
  readonly decisionRisk: string | null;
};

export type ConformityTable = {
  readonly tableKey: string;
  readonly phase: "before" | "after" | null;
  readonly valueKey: string;
  readonly points: readonly ConformityPoint[];
};

export type ConformityRecord = {
  readonly rule: DecisionRule;
  readonly risk: DecisionRisk;
  readonly ilacBound: string | null;
  readonly claimHolds: boolean;
  readonly tables: readonly ConformityTable[];
};

const POINT_DECISIONS: readonly PointDecision[] = [
  "pass",
  "conditional_pass",
  "conditional_fail",
  "fail",
  "undetermined",
];

function isPointDecision(value: unknown): value is PointDecision {
  return POINT_DECISIONS.some((decision) => decision === value);
}

function nullableText(value: unknown): string | null | undefined {
  if (value === null) return null;
  return typeof value === "string" ? value : undefined;
}

function distributionOf(
  value: unknown,
): ConformityDistribution | null | undefined {
  if (value === null) return null;
  if (!isRecord(value)) return undefined;
  if (
    value.kind === "student_t" &&
    typeof value.degreesOfFreedom === "string"
  ) {
    return { kind: "student_t", degreesOfFreedom: value.degreesOfFreedom };
  }
  if (
    (value.kind === "rectangular" ||
      value.kind === "triangular" ||
      value.kind === "uShaped") &&
    typeof value.quantity === "string"
  ) {
    return { kind: value.kind, quantity: value.quantity };
  }
  return undefined;
}

function conformityPointOf(value: unknown): ConformityPoint | null {
  if (!isRecord(value) || typeof value.row !== "number") return null;
  if (typeof value.value !== "string" || !isPointDecision(value.decision)) {
    return null;
  }
  const lowerLimit = nullableText(value.lowerLimit);
  const upperLimit = nullableText(value.upperLimit);
  const expandedUncertainty = nullableText(value.expandedUncertainty);
  const combinedStandardUncertainty = nullableText(
    value.combinedStandardUncertainty,
  );
  const margin = nullableText(value.margin);
  const conformanceProbability = nullableText(value.conformanceProbability);
  const decisionRisk = nullableText(value.decisionRisk);
  const distribution = distributionOf(value.distribution);
  if (
    lowerLimit === undefined ||
    upperLimit === undefined ||
    expandedUncertainty === undefined ||
    combinedStandardUncertainty === undefined ||
    margin === undefined ||
    conformanceProbability === undefined ||
    decisionRisk === undefined ||
    distribution === undefined
  ) {
    return null;
  }
  return {
    row: value.row,
    value: value.value,
    lowerLimit,
    upperLimit,
    expandedUncertainty,
    combinedStandardUncertainty,
    decision: value.decision,
    margin,
    distribution,
    conformanceProbability,
    decisionRisk,
  };
}

function conformityTableOf(value: unknown): ConformityTable | null {
  if (!isRecord(value) || typeof value.tableKey !== "string") return null;
  if (typeof value.valueKey !== "string" || !Array.isArray(value.points)) {
    return null;
  }
  const phase =
    value.phase === "before" || value.phase === "after" ? value.phase : null;
  if (value.phase !== null && phase === null) return null;
  const points = value.points.map(conformityPointOf);
  if (points.some((point) => point === null)) return null;
  return {
    tableKey: value.tableKey,
    phase,
    valueKey: value.valueKey,
    points: points.filter((point): point is ConformityPoint => point !== null),
  };
}

export function parseConformityRecord(value: unknown): ConformityRecord | null {
  if (!isRecord(value)) return null;
  const rule = parseDecisionRule(value.rule);
  if (rule === null) return null;
  if (value.risk !== "false_accept" && value.risk !== "false_reject") {
    return null;
  }
  const ilacBound = nullableText(value.ilacBound);
  if (ilacBound === undefined || typeof value.claimHolds !== "boolean") {
    return null;
  }
  if (!Array.isArray(value.tables)) return null;
  const tables = value.tables.map(conformityTableOf);
  if (tables.some((table) => table === null)) return null;
  return {
    rule,
    risk: value.risk,
    ilacBound,
    claimHolds: value.claimHolds,
    tables: tables.filter((table): table is ConformityTable => table !== null),
  };
}

export function recordedConformity(
  results: Readonly<Record<string, unknown>> | null | undefined,
): ConformityRecord | null {
  return parseConformityRecord(results?.[CONFORMITY_RESULTS_KEY]);
}

export function conformityTableIn(
  record: ConformityRecord | null,
  phases: ReadonlyArray<"before" | "after" | null>,
): ConformityTable | null {
  if (record === null) return null;
  for (const phase of phases) {
    const table = record.tables.find(
      (candidate) => candidate.phase === phase && candidate.points.length > 0,
    );
    if (table) return table;
  }
  return null;
}
