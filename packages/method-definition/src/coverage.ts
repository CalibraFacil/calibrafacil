import { errorDiagnostic } from "./diagnostics";
import { engineCoverageFactorOf, type MethodEngine } from "./engine";
import {
  INFINITE_DEGREES_OF_FREEDOM_ARGUMENT,
  compareDecimalText,
  reportedCoverageFactorText,
} from "@calibra-facil/shared/decimal";
import { readDecimal } from "./decimal";
import { callArgumentTexts, mentionsIdentifier } from "./expression";
import type { MethodNamespace } from "./namespace";
import {
  COVERAGE_FACTOR_NAME,
  COVERAGE_PROBABILITY_NAME,
  NORMAL_COVERAGE_FACTOR_NAME,
  type MethodCoverage,
  type MethodDiagnostic,
  type MethodDraft,
} from "./types";

const T_QUANTILE = "student_t_inverse_2t";

const COVERAGE_ROLES: ReadonlySet<string> = new Set([
  "expanded_uncertainty",
  "coverage_factor",
]);

const COVERAGE_PROBABILITY_ARGUMENT = `1 - ${COVERAGE_PROBABILITY_NAME}`;

function normalCoverageFactor(
  probability: string,
  engine: MethodEngine,
): string | null {
  const statement = engineCoverageFactorOf(engine)(
    probability,
    INFINITE_DEGREES_OF_FREEDOM_ARGUMENT,
    "truncated",
  );
  return statement !== null && typeof statement === "object"
    ? statement.coverageFactor
    : null;
}

export function coverageBindings(
  draft: MethodDraft,
  engine: MethodEngine,
): ReadonlyMap<string, string> {
  const coverage = draft.coverage;
  if (coverage === undefined) return new Map();
  if (coverage.kind === "factor") {
    return new Map([[COVERAGE_FACTOR_NAME, coverage.factor]]);
  }
  const bindings = new Map([[COVERAGE_PROBABILITY_NAME, coverage.probability]]);
  if (!mentionedAnywhere(draft, NORMAL_COVERAGE_FACTOR_NAME)) return bindings;
  const normal = normalCoverageFactor(coverage.probability, engine);
  if (normal !== null) bindings.set(NORMAL_COVERAGE_FACTOR_NAME, normal);
  return bindings;
}

type FixedFactorClaim = {
  path: string;
  factor: unknown;
  probability: unknown;
};

function fixedFactorClaims(draft: MethodDraft): FixedFactorClaim[] {
  const claims: FixedFactorClaim[] = [];
  if (draft.coverage?.kind === "factor") {
    claims.push({
      path: "coverage",
      factor: draft.coverage.factor,
      probability: draft.coverage.probability,
    });
  }
  for (const model of draft.measurementModels) {
    if (model.coverageFactor === undefined) continue;
    claims.push({
      path: `measurementModels.${model.key}.coverageFactor`,
      factor: model.coverageFactor,
      probability: model.coverageFactorProbability,
    });
  }
  return claims;
}

export function validateFixedCoverageFactors(
  draft: MethodDraft,
  engine: MethodEngine,
): MethodDiagnostic[] {
  const diagnostics: MethodDiagnostic[] = [];
  for (const claim of fixedFactorClaims(draft)) {
    const factor = readDecimal(claim.factor);
    const probability = readDecimal(claim.probability);
    if (!factor.ok || !probability.ok) continue;
    const normal = normalCoverageFactor(probability.text, engine);
    const stated = reportedCoverageFactorText(factor.text);
    const needed = normal === null ? null : reportedCoverageFactorText(normal);
    if (stated === null || needed === null) continue;
    if (compareDecimalText(stated, needed) >= 0) continue;
    diagnostics.push(
      errorDiagnostic(
        "METHOD_COVERAGE_FACTOR_BELOW_NORMAL",
        `The fixed coverage factor ${stated} is below ${needed}, the factor of a normal distribution for the stated probability ${probability.text}: no number of degrees of freedom makes the statement true`,
        claim.path,
        { factor: stated, normalFactor: needed, probability: probability.text },
      ),
    );
  }
  return diagnostics;
}

function mentionedAnywhere(draft: MethodDraft, name: string): boolean {
  return (
    draft.formulas.some((formula) =>
      mentionsIdentifier(formula.expression, name),
    ) ||
    draft.acceptanceCriteria.some((criterion) =>
      mentionsIdentifier(criterion.expression, name),
    )
  );
}

function readerName(coverage: MethodCoverage): string {
  return coverage.kind === "probability"
    ? COVERAGE_PROBABILITY_NAME
    : COVERAGE_FACTOR_NAME;
}

export function validateCoverage(
  draft: MethodDraft,
  namespace: MethodNamespace,
): MethodDiagnostic[] {
  const diagnostics: MethodDiagnostic[] = [];
  for (const name of [
    COVERAGE_PROBABILITY_NAME,
    COVERAGE_FACTOR_NAME,
    NORMAL_COVERAGE_FACTOR_NAME,
  ]) {
    if (namespace.names.has(name)) {
      diagnostics.push(
        errorDiagnostic(
          "METHOD_COVERAGE_NAME_TAKEN",
          `${name} is the name a method's coverage declaration is read by; rename the key that uses it`,
          "coverage",
          { name },
        ),
      );
    }
  }

  const callsT = draft.formulas.some(
    (formula) => callArgumentTexts(formula.expression, T_QUANTILE).length > 0,
  );
  const reportsCoverage = draft.formulas.some((formula) =>
    COVERAGE_ROLES.has(formula.reporting?.role ?? ""),
  );
  const coverage = draft.coverage;
  const readsNormal = mentionedAnywhere(draft, NORMAL_COVERAGE_FACTOR_NAME);
  if (readsNormal && coverage?.kind !== "probability") {
    diagnostics.push(
      errorDiagnostic(
        "METHOD_NORMAL_COVERAGE_WITHOUT_PROBABILITY",
        `${NORMAL_COVERAGE_FACTOR_NAME} is the normal coverage factor of the method's coverage probability; the method states no probability`,
        "coverage",
        { name: NORMAL_COVERAGE_FACTOR_NAME },
      ),
    );
  }
  if (coverage === undefined) {
    if (callsT || reportsCoverage) {
      diagnostics.push(
        errorDiagnostic(
          "METHOD_COVERAGE_UNDECLARED",
          "A method whose formulas produce an expanded uncertainty or call student_t_inverse_2t states its coverage: a probability or a fixed coverage factor",
          "coverage",
        ),
      );
    }
    return diagnostics;
  }

  if (coverage.kind === "probability") {
    if (coverage.degreesOfFreedomRule === undefined) {
      diagnostics.push(
        errorDiagnostic(
          "METHOD_COVERAGE_DEGREES_OF_FREEDOM_RULE_MISSING",
          "The method states a coverage probability without the rule for the degrees of freedom its coverage factor is taken at: truncated (EA-4/02 Appendix E, NIT-DICLA-021 Appendix E) or fractional (GUM G.6.4 allows either)",
          "coverage.degreesOfFreedomRule",
        ),
      );
    } else if (coverage.degreesOfFreedomRule === "fractional" && callsT) {
      diagnostics.push(
        errorDiagnostic(
          "METHOD_COVERAGE_FRACTIONAL_RULE_IN_FORMULA",
          `The method declares the fractional rule, but ${T_QUANTILE} takes k at the integer part of ν, as a spreadsheet's TINV; a coverage factor at a fractional ν comes from a measurement model`,
          "coverage.degreesOfFreedomRule",
        ),
      );
    }
  }

  for (const formula of draft.formulas) {
    for (const call of callArgumentTexts(formula.expression, T_QUANTILE)) {
      const first = call[0] ?? "";
      if (
        coverage.kind === "factor" ||
        first !== COVERAGE_PROBABILITY_ARGUMENT
      ) {
        diagnostics.push(
          errorDiagnostic(
            "METHOD_COVERAGE_NOT_READ",
            coverage.kind === "factor"
              ? `Formula ${formula.key} computes a t quantile, but the method fixes its coverage factor`
              : `Formula ${formula.key} must call ${T_QUANTILE}(${COVERAGE_PROBABILITY_ARGUMENT}, ν): the probability is the method's declaration, written once`,
            `formulas.${formula.key}`,
            { kind: coverage.kind, written: first },
          ),
        );
      }
    }
  }

  const name = readerName(coverage);
  const read =
    mentionedAnywhere(draft, name) ||
    (coverage.kind === "probability" && readsNormal);
  if (!read) {
    diagnostics.push(
      errorDiagnostic(
        "METHOD_COVERAGE_NOT_READ",
        `No formula reads ${name}: the declared coverage would not be the one the calculation used`,
        "coverage",
        { kind: coverage.kind, written: "" },
      ),
    );
  }
  return diagnostics;
}
