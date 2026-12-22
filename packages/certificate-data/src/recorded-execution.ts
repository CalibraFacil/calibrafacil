import { isRecord } from "@calibra-facil/shared/record";
import { recordedDominantDistribution } from "@calibra-facil/shared/measurement-report";
import {
  DEGREES_OF_FREEDOM_RULES,
  type DegreesOfFreedomRule,
} from "@calibra-facil/shared";

import {
  canonicalDecimalText,
  isProbabilityText,
  readReportValue,
} from "@calibra-facil/shared/decimal";

export const RECORDED_EXECUTION_KEY = "__compiledExecution";

function degreesOfFreedomRuleOf(value: unknown): DegreesOfFreedomRule | null {
  return DEGREES_OF_FREEDOM_RULES.find((rule) => rule === value) ?? null;
}

export type RecordedExecutionEngine = {
  engineVersion: string;
  contractVersion: string;
  moduleSha256: string;
  moduleVerified: boolean;
};

export type RecordedCoverage =
  | { kind: "probability"; probability: string }
  | { kind: "factor"; probability: string }
  | { kind: "per_point" }
  | { kind: "no_model" }
  | { kind: "unreadable" };

function envelopeOf(
  results: Record<string, unknown> | null | undefined,
): Record<string, unknown> | null {
  const envelope = results?.[RECORDED_EXECUTION_KEY];
  return isRecord(envelope) ? envelope : null;
}

function nonEmptyText(value: unknown): string | null {
  return typeof value === "string" && value.trim() ? value.trim() : null;
}

export function recordedExecutionEngine(
  results: Record<string, unknown> | null | undefined,
): RecordedExecutionEngine | null {
  const engine = envelopeOf(results)?.engine;
  if (!isRecord(engine)) return null;
  const engineVersion = nonEmptyText(engine.engineVersion);
  const contractVersion = nonEmptyText(engine.contractVersion);
  const moduleSha256 = nonEmptyText(engine.moduleSha256);
  if (!engineVersion || !contractVersion || !moduleSha256) return null;
  return {
    engineVersion,
    contractVersion,
    moduleSha256,
    moduleVerified: engine.moduleVerified === true,
  };
}

export function recordedResultFingerprint(
  results: Record<string, unknown> | null | undefined,
): string | null {
  return nonEmptyText(envelopeOf(results)?.resultFingerprint);
}

type ModelCoverage =
  | { kind: "probability"; probability: string }
  | { kind: "factor"; probability: string };

function modelCoverageOf(
  entry: unknown,
  claimed: unknown,
): ModelCoverage | null {
  if (!isRecord(entry)) return null;
  if (readReportValue(entry.coverageFactor) === null) return null;
  if (entry.coverageProbability === undefined) {
    return isProbabilityText(claimed)
      ? { kind: "factor", probability: claimed }
      : null;
  }
  return isProbabilityText(entry.coverageProbability)
    ? { kind: "probability", probability: entry.coverageProbability }
    : null;
}

export function recordedModelFactorProbability(
  results: Record<string, unknown> | null | undefined,
  modelKey: string,
): string | null {
  const models = envelopeOf(results)?.measurementModelResults;
  if (!Array.isArray(models)) return null;
  const model = models.find(
    (entry) => isRecord(entry) && entry.key === modelKey,
  );
  const claimed = isRecord(model) ? model.coverageFactorProbability : null;
  return isProbabilityText(claimed) ? claimed : null;
}

export function recordedCoverage(
  results: Record<string, unknown> | null | undefined,
): RecordedCoverage {
  const envelope = envelopeOf(results);
  if (envelope === null) return { kind: "unreadable" };
  const models = envelope.measurementModelResults;
  if (!Array.isArray(models)) return { kind: "unreadable" };

  const coverages: ModelCoverage[] = [];
  for (const model of models) {
    if (!isRecord(model)) continue;
    const entries = Array.isArray(model.result) ? model.result : [model.result];
    for (const [index, entry] of entries.entries()) {
      const dominant = recordedDominantDistribution(
        {
          result: model.result,
          dominantDistribution: model.dominantDistribution,
        },
        index,
      );
      const coverage = dominant
        ? { kind: "probability" as const, probability: dominant.probability }
        : modelCoverageOf(entry, model.coverageFactorProbability);
      if (coverage === null) return { kind: "unreadable" };
      coverages.push(coverage);
    }
  }
  const [first] = coverages;
  if (first === undefined) return declaredCoverage(envelope.coverage);
  const kinds = new Set(coverages.map((item) => item.kind));
  const probabilities = new Set(
    coverages.map((item) => canonicalProbability(item.probability)),
  );
  return kinds.size === 1 && probabilities.size === 1
    ? first
    : { kind: "per_point" };
}

export function recordedDeclaredCoverageFactor(
  results: Record<string, unknown> | null | undefined,
): string | null {
  const declared = envelopeOf(results)?.coverage;
  if (!isRecord(declared) || declared.kind !== "factor") return null;
  return readReportValue(declared.factor) === null
    ? null
    : String(declared.factor);
}

export type RecordedDeclaredCoverage =
  | {
      kind: "probability";
      probability: string;
      degreesOfFreedomRule: DegreesOfFreedomRule;
    }
  | { kind: "factor"; factor: string; probability: string };

export function recordedDeclaredCoverage(
  results: Record<string, unknown> | null | undefined,
): RecordedDeclaredCoverage | null {
  const declared = envelopeOf(results)?.coverage;
  if (!isRecord(declared)) return null;
  if (declared.kind === "probability") {
    const rule = degreesOfFreedomRuleOf(declared.degreesOfFreedomRule);
    return isProbabilityText(declared.probability) && rule !== null
      ? {
          kind: "probability",
          probability: declared.probability,
          degreesOfFreedomRule: rule,
        }
      : null;
  }
  const factor = recordedDeclaredCoverageFactor(results);
  if (factor === null || !isProbabilityText(declared.probability)) return null;
  return { kind: "factor", factor, probability: declared.probability };
}

function declaredCoverage(declared: unknown): RecordedCoverage {
  if (!isRecord(declared)) return { kind: "no_model" };
  if (declared.kind === "probability") {
    return isProbabilityText(declared.probability)
      ? { kind: "probability", probability: declared.probability }
      : { kind: "unreadable" };
  }
  if (declared.kind === "factor") {
    return readReportValue(declared.factor) === null ||
      !isProbabilityText(declared.probability)
      ? { kind: "unreadable" }
      : { kind: "factor", probability: declared.probability };
  }
  return { kind: "unreadable" };
}

function canonicalProbability(text: string): string {
  const exact = readReportValue(text);
  return exact === null ? "" : canonicalDecimalText(exact);
}
