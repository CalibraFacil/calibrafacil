import {
  certificateMessages,
  fillMessage,
  type CertificateMessages,
} from "@calibra-facil/documents";
import { formatNumber } from "@calibra-facil/shared/format";
import { formatCoverageFactorValue } from "@calibra-facil/shared/measurement-report";
import { isRecord } from "@calibra-facil/shared/record";

const DEFAULT_COVERAGE_PROBABILITY = 0.95;

export type CoverageRowFacts = {
  coverageFactor?: string | null;
  effectiveDegreesOfFreedom?: string | null;
};

function uniqueNonNull(
  values: ReadonlyArray<string | null | undefined>,
): string[] {
  return [
    ...new Set(
      values.filter(
        (value): value is string => value !== null && value !== undefined,
      ),
    ),
  ];
}

export function formatCoveragePercent(probability: number): string {
  return formatNumber(Math.round(probability * 10000) / 100, {
    maxDecimals: 2,
  });
}

export type FrozenCoverageProbability =
  | { kind: "recorded"; value: number }
  | { kind: "unrecorded" }
  | { kind: "conflict" };

export function frozenCoverageProbability(
  results: Record<string, unknown> | null | undefined,
): FrozenCoverageProbability {
  const compiled = results?.__compiledExecution;
  if (!isRecord(compiled)) return { kind: "unrecorded" };
  const models = compiled.measurementModelResults;
  if (!Array.isArray(models)) return { kind: "unrecorded" };

  const found = new Set<number>();
  for (const model of models) {
    if (!isRecord(model)) continue;
    const entries = Array.isArray(model.result) ? model.result : [model.result];
    for (const entry of entries) {
      if (!isRecord(entry)) continue;
      const probability = entry.coverageProbability;
      if (
        typeof probability === "number" &&
        Number.isFinite(probability) &&
        probability > 0 &&
        probability < 1
      ) {
        found.add(probability);
      }
    }
  }
  if (found.size === 0) return { kind: "unrecorded" };
  const [only] = [...found];
  return found.size === 1 && only !== undefined
    ? { kind: "recorded", value: only }
    : { kind: "conflict" };
}

export function buildCoverageStatement(params: {
  rows: readonly CoverageRowFacts[];
  probability: FrozenCoverageProbability;
  messages?: CertificateMessages;
}): string {
  const m = params.messages ?? certificateMessages(null);
  const probability =
    params.probability.kind === "conflict"
      ? m.coverageProbabilityPerPoint
      : fillMessage(m.coverageProbabilityApproximate, {
          percent: formatCoveragePercent(
            params.probability.kind === "recorded"
              ? params.probability.value
              : DEFAULT_COVERAGE_PROBABILITY,
          ),
        });
  const sentence = (
    template: string,
    values: Record<string, string> = {},
  ): string => fillMessage(template, { ...values, probability });
  const factors = uniqueNonNull(params.rows.map((row) => row.coverageFactor));
  const dofs = uniqueNonNull(
    params.rows.map((row) => row.effectiveDegreesOfFreedom),
  );

  const someMissingFactor = params.rows.some(
    (row) => row.coverageFactor === null || row.coverageFactor === undefined,
  );
  const someMissingDof = params.rows.some(
    (row) =>
      row.effectiveDegreesOfFreedom === null ||
      row.effectiveDegreesOfFreedom === undefined,
  );

  if (factors.length === 0) {
    return sentence(m.coverageNoFactor);
  }

  if (factors.length > 1 || someMissingFactor) {
    const finiteDof = dofs.some((dof) => dof !== "∞");
    return finiteDof
      ? sentence(m.coveragePerPointStudent)
      : sentence(m.coveragePerPointNormal);
  }

  const [k = ""] = factors;
  if (k === formatCoverageFactorValue(2)) {
    return sentence(m.coverageNormal, { k });
  }

  if (dofs.length === 0) {
    return sentence(m.coverageStudent, { k });
  }
  const [dof = ""] = dofs;
  if (dofs.length === 1 && !someMissingDof && dof === "∞") {
    return sentence(m.coverageInfiniteDof, { k });
  }
  if (dofs.length === 1 && !someMissingDof) {
    return sentence(m.coverageStudentDof, { k, dof });
  }
  return sentence(m.coverageStudentPerPointDof, { k });
}
