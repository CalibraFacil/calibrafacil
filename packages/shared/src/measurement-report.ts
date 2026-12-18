export type ReportedFormulaLike = {
  outputKey: string;
  expression?: string | null;
  reporting?: { role?: string | null } | null;
};

function referencesKey(expression: string, key: string): boolean {
  const escaped = key.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(`(?<![\\w.])${escaped}(?![\\w.])`).test(expression);
}

export function effectiveDegreesOfFreedomKeys(
  formulas: ReadonlyArray<ReportedFormulaLike>,
): Set<string> {
  const coverage = formulas.filter(
    (formula) => formula.reporting?.role === "coverage_factor",
  );
  const keys = new Set<string>();
  for (const formula of formulas) {
    if (formula.reporting?.role !== "auxiliary") continue;
    if (
      coverage.some((factor) =>
        referencesKey(factor.expression ?? "", formula.outputKey),
      )
    ) {
      keys.add(formula.outputKey);
    }
  }
  return keys;
}

export function combinedUncertaintyKeys(
  formulas: ReadonlyArray<ReportedFormulaLike>,
): Set<string> {
  const expanded = formulas.filter(
    (formula) => formula.reporting?.role === "expanded_uncertainty",
  );
  const keys = new Set<string>();
  for (const formula of formulas) {
    const role = formula.reporting?.role;
    if (role === "coverage_factor" || role === "expanded_uncertainty") continue;
    if (
      expanded.some((uncertainty) =>
        referencesKey(uncertainty.expression ?? "", formula.outputKey),
      )
    ) {
      keys.add(formula.outputKey);
    }
  }
  return keys;
}
