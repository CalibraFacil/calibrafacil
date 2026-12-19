import { isRecord } from "@calibra-facil/shared/record";

import {
  canonicalDecimalText,
  isProbabilityText,
  readReportValue,
} from "@calibra-facil/shared/decimal";

export const RECORDED_EXECUTION_KEY = "__compiledExecution";

export type RecordedExecutionEngine = {
  engineVersion: string;
  contractVersion: string;
  moduleSha256: string;
  moduleVerified: boolean;
};

export type RecordedCoverage =
  | { kind: "probability"; probability: string }
  | { kind: "factor" }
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
  | { kind: "factor" };

function modelCoverageOf(entry: unknown): ModelCoverage | null {
  if (!isRecord(entry)) return null;
  if (readReportValue(entry.coverageFactor) === null) return null;
  if (entry.coverageProbability === undefined) return { kind: "factor" };
  return isProbabilityText(entry.coverageProbability)
    ? { kind: "probability", probability: entry.coverageProbability }
    : null;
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
    for (const entry of entries) {
      const coverage = modelCoverageOf(entry);
      if (coverage === null) return { kind: "unreadable" };
      coverages.push(coverage);
    }
  }
  const [first] = coverages;
  if (first === undefined) return declaredCoverage(envelope.coverage);
  if (coverages.some((item) => item.kind === "factor")) {
    return { kind: "factor" };
  }
  const probabilities = new Set(
    coverages.map((item) =>
      item.kind === "probability" ? canonicalProbability(item.probability) : "",
    ),
  );
  return probabilities.size === 1 && first.kind === "probability"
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
  | { kind: "probability"; probability: string }
  | { kind: "factor"; factor: string };

export function recordedDeclaredCoverage(
  results: Record<string, unknown> | null | undefined,
): RecordedDeclaredCoverage | null {
  const declared = envelopeOf(results)?.coverage;
  if (!isRecord(declared)) return null;
  if (
    declared.kind === "probability" &&
    isProbabilityText(declared.probability)
  ) {
    return { kind: "probability", probability: declared.probability };
  }
  const factor = recordedDeclaredCoverageFactor(results);
  return factor === null ? null : { kind: "factor", factor };
}

function declaredCoverage(declared: unknown): RecordedCoverage {
  if (!isRecord(declared)) return { kind: "no_model" };
  if (declared.kind === "probability") {
    return isProbabilityText(declared.probability)
      ? { kind: "probability", probability: declared.probability }
      : { kind: "unreadable" };
  }
  if (declared.kind === "factor") {
    return readReportValue(declared.factor) === null
      ? { kind: "unreadable" }
      : { kind: "factor" };
  }
  return { kind: "unreadable" };
}

function canonicalProbability(text: string): string {
  const exact = readReportValue(text);
  return exact === null ? "" : canonicalDecimalText(exact);
}
