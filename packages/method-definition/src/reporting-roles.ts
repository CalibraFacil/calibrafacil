import {
  reportedResultSets,
  resultValueOutput,
  type ReportedResultSet,
  type ResultRowRole,
} from "@calibra-facil/shared/measurement-report";
import { errorDiagnostic } from "./diagnostics";
import { callArgumentTexts } from "./expression";
import type { MethodDiagnostic, MethodDraft } from "./types";

const T_QUANTILE = "student_t_inverse_2t";

const UNCERTAINTY_ROLES: ReadonlySet<string> = new Set([
  "expanded_uncertainty",
  "combined_standard_uncertainty",
  "coverage_factor",
  "effective_degrees_of_freedom",
]);

const NEEDS_EXPANDED_UNCERTAINTY: readonly ResultRowRole[] = [
  "combined_standard_uncertainty",
  "coverage_factor",
  "effective_degrees_of_freedom",
];

function pathOf(
  draft: MethodDraft,
  key: string,
): `formulas.${string}` | `measurementModels.${string}` {
  return draft.measurementModels.some((model) => model.key === key)
    ? `measurementModels.${key}`
    : `formulas.${key}`;
}

function rowDetails(set: ReportedResultSet) {
  return {
    table: set.tableKey ?? "",
    phase: set.phase ?? "",
  };
}

function duplicatedRoles(
  draft: MethodDraft,
  diagnostics: MethodDiagnostic[],
): void {
  const seen = new Map<string, string>();
  const declare = (
    key: string,
    role: string | undefined,
    tableKey: string | null,
    phase: string | undefined,
    supplied: readonly string[],
  ) => {
    if (!role || role === "auxiliary" || role === "uncertainty_component") {
      return;
    }
    for (const claimed of [role, ...supplied]) {
      if (tableKey === null && !UNCERTAINTY_ROLES.has(claimed)) continue;
      const slot = `${tableKey ?? ""}\u0000${phase ?? ""}\u0000${claimed}`;
      const first = seen.get(slot);
      if (first === undefined) {
        seen.set(slot, key);
        continue;
      }
      diagnostics.push(
        errorDiagnostic(
          "REPORTING_ROLE_DUPLICATED",
          `${first} and ${key} both declare ${claimed} for the same result row`,
          pathOf(draft, key),
          { role: claimed, first, second: key },
        ),
      );
    }
  };
  for (const model of draft.measurementModels) {
    declare(
      model.key,
      model.reporting?.role,
      model.scope?.kind === "table_row" ? model.scope.tableKey : null,
      model.reporting?.phase,
      model.reporting?.role === "auxiliary" || !model.reporting?.role
        ? []
        : [
            "expanded_uncertainty",
            "combined_standard_uncertainty",
            "coverage_factor",
            "effective_degrees_of_freedom",
          ],
    );
  }
  for (const formula of draft.formulas) {
    declare(
      formula.key,
      formula.reporting?.role,
      formula.scope?.kind === "table_row" ? formula.scope.tableKey : null,
      formula.reporting?.phase,
      [],
    );
  }
}

export function validateReportingRoles(draft: MethodDraft): MethodDiagnostic[] {
  const diagnostics: MethodDiagnostic[] = [];
  duplicatedRoles(draft, diagnostics);

  const sets = reportedResultSets({
    formulas: draft.formulas.map((formula) => ({
      outputKey: formula.key,
      label: formula.label,
      unit: formula.outputUnit ?? null,
      scope: formula.scope ?? null,
      reporting: formula.reporting ?? null,
    })),
    measurementModels: draft.measurementModels.map((model) => ({
      key: model.key,
      label: model.label,
      outputUnit: model.outputUnit ?? null,
      scope: model.scope ?? null,
      reporting: model.reporting ?? null,
    })),
  });

  const formulaByKey = new Map(
    draft.formulas.map((formula) => [formula.key, formula]),
  );

  for (const set of sets) {
    const outputs = set.outputs;
    const expanded = outputs.expanded_uncertainty;
    const value = resultValueOutput(set);
    if (!expanded) {
      for (const role of NEEDS_EXPANDED_UNCERTAINTY) {
        const output = outputs[role];
        if (!output) continue;
        diagnostics.push(
          errorDiagnostic(
            "REPORTING_EXPANDED_UNCERTAINTY_MISSING",
            `${output.key} declares ${role}, but its result row declares no expanded uncertainty`,
            pathOf(draft, output.key),
            { role, ...rowDetails(set) },
          ),
        );
      }
      continue;
    }
    if (!value) {
      diagnostics.push(
        errorDiagnostic(
          "REPORTING_RESULT_VALUE_MISSING",
          `${expanded.key} declares the expanded uncertainty of a result row that declares no result value (primary_result, measured_value or mean_indication)`,
          pathOf(draft, expanded.key),
          rowDetails(set),
        ),
      );
    }
    if (expanded.source.kind === "model") continue;

    const coverageFactor = outputs.coverage_factor;
    const degrees = outputs.effective_degrees_of_freedom;
    if (draft.coverage?.kind === "probability" && !coverageFactor) {
      diagnostics.push(
        errorDiagnostic(
          "REPORTING_COVERAGE_FACTOR_MISSING",
          `The method states a coverage probability, but the result row of ${expanded.key} declares no coverage factor`,
          pathOf(draft, expanded.key),
          rowDetails(set),
        ),
      );
    }
    if (draft.coverage?.kind === "probability" && coverageFactor && !degrees) {
      diagnostics.push(
        errorDiagnostic(
          "REPORTING_DEGREES_OF_FREEDOM_MISSING",
          `The coverage factor ${coverageFactor.key} corresponds to the stated probability only for its degrees of freedom; declare the formula that computes them as effective_degrees_of_freedom`,
          pathOf(draft, coverageFactor.key),
          rowDetails(set),
        ),
      );
    }
    const kFormula = coverageFactor
      ? formulaByKey.get(coverageFactor.key)
      : undefined;
    if (kFormula && degrees) {
      for (const call of callArgumentTexts(kFormula.expression, T_QUANTILE)) {
        const argument = (call[1] ?? "").trim();
        if (argument === degrees.key) continue;
        diagnostics.push(
          errorDiagnostic(
            "REPORTING_T_QUANTILE_NOT_DECLARED_DEGREES_OF_FREEDOM",
            `${kFormula.key} calls ${T_QUANTILE} with ${argument || "nothing"} as its degrees of freedom, but the row declares ${degrees.key}`,
            `formulas.${kFormula.key}`,
            { declared: degrees.key, written: argument },
          ),
        );
      }
    }
  }

  for (const formula of draft.formulas) {
    if (formula.reporting?.role === "coverage_factor") continue;
    if (callArgumentTexts(formula.expression, T_QUANTILE).length === 0) {
      continue;
    }
    diagnostics.push(
      errorDiagnostic(
        "REPORTING_T_QUANTILE_OUTSIDE_COVERAGE_FACTOR",
        `${formula.key} calls ${T_QUANTILE} but is not declared as the coverage factor of its result row`,
        `formulas.${formula.key}`,
      ),
    );
  }

  return diagnostics;
}
