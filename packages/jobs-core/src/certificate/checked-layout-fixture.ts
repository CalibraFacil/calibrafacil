import type {
  CertificateJobData,
  MethodFormula,
} from "@calibra-facil/certificate-data";
import {
  canonicalDecimalText,
  decimalOfRational,
  divideRationals,
  ENGINE_WORKING_PRECISION,
  rationalOfDecimal,
  readReportValue,
  type CoverageFactorOf,
} from "@calibra-facil/shared/decimal";
import {
  buildCheckedCertificateLayoutData,
  type BuildLayoutDataOptions,
  type LayoutDataResult,
} from "./layout-data";
import { withStatedCoverage } from "./stated-coverage";
import { REFERENCE_QUANTILES } from "./reference-quantiles";

const referenceCoverageFactorOf: CoverageFactorOf = (
  probability,
  degreesOfFreedom,
  rule,
) => {
  const whole = Math.floor(Number(degreesOfFreedom));
  if (rule === "truncated" && degreesOfFreedom !== "Infinity" && whole < 1) {
    return "below_one";
  }
  const taken =
    rule === "truncated" && degreesOfFreedom !== "Infinity"
      ? String(whole)
      : degreesOfFreedom;
  const key = `${probability}|${taken}`;
  const known = REFERENCE_QUANTILES[key];
  if (known === undefined) {
    throw new Error(`no reference quantile for ${key}`);
  }
  return { coverageFactor: known, coverageDegreesOfFreedom: taken };
};

function quotientText(numerator: unknown, denominator: unknown): string | null {
  const top = readReportValue(numerator);
  const bottom = readReportValue(denominator);
  if (top === null || bottom === null || bottom.coefficient === 0n) return null;
  return canonicalDecimalText(
    decimalOfRational(
      divideRationals(rationalOfDecimal(top), rationalOfDecimal(bottom)),
      ENGINE_WORKING_PRECISION,
    ),
  );
}

function listOf(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [value];
}

function sameRow(a: MethodFormula, b: MethodFormula): boolean {
  return (
    JSON.stringify(a.scope ?? null) === JSON.stringify(b.scope ?? null) &&
    (a.reporting?.phase ?? null) === (b.reporting?.phase ?? null)
  );
}

function withCombinedUncertainty<J extends CertificateJobData>(job: J): J {
  const formulas = job.methodSnapshot?.formulas ?? [];
  const results: Record<string, unknown> = { ...job.results };
  const added: MethodFormula[] = [];
  for (const expanded of formulas) {
    if (expanded.reporting?.role !== "expanded_uncertainty") continue;
    const siblings = formulas.filter((other) => sameRow(other, expanded));
    if (
      siblings.some(
        (other) => other.reporting?.role === "combined_standard_uncertainty",
      )
    ) {
      continue;
    }
    const factor = siblings.find(
      (other) => other.reporting?.role === "coverage_factor",
    );
    const declaredFactor = (() => {
      const envelope = results.__compiledExecution;
      if (typeof envelope !== "object" || envelope === null) return null;
      const coverage = Reflect.get(envelope, "coverage");
      return typeof coverage === "object" &&
        coverage !== null &&
        Reflect.get(coverage, "kind") === "factor"
        ? Reflect.get(coverage, "factor")
        : null;
    })();
    const factors = factor
      ? listOf(results[factor.outputKey])
      : listOf(results[expanded.outputKey]).map(() => declaredFactor);
    const key = `${expanded.outputKey}__u_c`;
    results[key] = listOf(results[expanded.outputKey]).map((value, index) =>
      quotientText(value, factors[index]),
    );
    added.push({
      outputKey: key,
      expression: `${expanded.outputKey} / k`,
      ...(expanded.unit ? { unit: expanded.unit } : {}),
      ...(expanded.scope ? { scope: expanded.scope } : {}),
      reporting: {
        role: "combined_standard_uncertainty",
        group: "uncertainty_budget",
        ...(expanded.reporting?.phase
          ? { phase: expanded.reporting.phase }
          : {}),
      },
    });
  }
  if (added.length === 0) return job;
  return {
    ...job,
    methodSnapshot: {
      ...job.methodSnapshot,
      formulas: [...formulas, ...added],
    },
    results,
  };
}

export function checkedJob<J extends CertificateJobData>(job: J): J {
  const checked = withStatedCoverage(
    withCombinedUncertainty(job),
    referenceCoverageFactorOf,
  );
  if (!checked.ok) {
    throw new Error(`coverage refused: ${JSON.stringify(checked.gaps)}`);
  }
  return checked.job;
}

export function buildCheckedLayoutData(
  job: CertificateJobData,
  options: BuildLayoutDataOptions = {},
): LayoutDataResult {
  return buildCheckedCertificateLayoutData(
    withCombinedUncertainty(job),
    referenceCoverageFactorOf,
    options,
  );
}
