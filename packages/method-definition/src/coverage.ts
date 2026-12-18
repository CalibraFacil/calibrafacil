import { errorDiagnostic } from "./diagnostics";
import { callArgumentTexts, mentionsIdentifier } from "./expression";
import type { MethodNamespace } from "./namespace";
import {
  COVERAGE_FACTOR_NAME,
  COVERAGE_PROBABILITY_NAME,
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

export function coverageBindings(
  coverage: MethodCoverage | undefined,
): ReadonlyMap<string, string> {
  if (coverage === undefined) return new Map();
  return coverage.kind === "probability"
    ? new Map([[COVERAGE_PROBABILITY_NAME, coverage.probability]])
    : new Map([[COVERAGE_FACTOR_NAME, coverage.factor]]);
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
  for (const name of [COVERAGE_PROBABILITY_NAME, COVERAGE_FACTOR_NAME]) {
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
    draft.formulas.some((formula) =>
      mentionsIdentifier(formula.expression, name),
    ) ||
    draft.acceptanceCriteria.some((criterion) =>
      mentionsIdentifier(criterion.expression, name),
    );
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
