import { sha256 } from "@noble/hashes/sha2.js";
import { bytesToHex, utf8ToBytes } from "@noble/hashes/utils.js";

import { analyzeMarginDrift } from "./drift.js";
import {
  clopperPearsonInterval,
  m5DeltaConfidenceInterval,
  m5Estimate,
  summarizeReliability,
  type CycleVerdict,
} from "./reliability.js";

const ENGINE_VERSION = "0.1.0";

export type IntervalCycle = {
  verdict: CycleVerdict;
  margins: readonly number[];
  tMonths: number;
};

export type IntervalConfig = {
  targetReliability: number;
  confidence: number;
  minKnownCycles: number;
  minCoverage: number;
  k: number;
  minMonths: number;
  maxMonths: number;
  minFamilyN: number;
};

export const DEFAULT_INTERVAL_CONFIG: IntervalConfig = {
  targetReliability: 0.9,
  confidence: 0.9,
  minKnownCycles: 3,
  minCoverage: 0.6,
  k: 2,
  minMonths: 1,
  maxMonths: 120,
  minFamilyN: 8,
};

type Classification = "INSUFFICIENT_DATA" | "STABLE" | "DRIFTING";

export type Recommendation = {
  action: "extend" | "keep" | "shorten";
  method: "M2_drift" | "M5_reliability" | "M5_family";
  proposedIntervalMonths: number;
  reliabilityBound: number | null;
  intervalConfidence: { lower: number; upper: number } | null;
};

export type FamilyStats = {
  populationN: number;
  conformingS: number;
  meanTimeSinceCalMonths: number;
};

export type IntervalAnalysis = {
  classification: Classification;
  reliability: number | null;
  coverage: number;
  recommendation: Recommendation | null;
  provenance: {
    engineVersion: string;
    config: IntervalConfig;
    fingerprint: string;
  };
};

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function clampedMonths(raw: number, config: IntervalConfig): number {
  return clamp(Math.floor(raw + 1e-9), config.minMonths, config.maxMonths);
}

function fingerprint(
  cycles: readonly IntervalCycle[],
  config: IntervalConfig,
  family: FamilyStats | undefined,
): string {
  const canonical = JSON.stringify({
    v: ENGINE_VERSION,
    config,
    cycles: cycles.map((c) => ({ v: c.verdict, m: c.margins, t: c.tMonths })),
    family: family ?? null,
  });
  return `sha256:${bytesToHex(sha256(utf8ToBytes(canonical)))}`;
}

function reliabilityRecommendation(input: {
  conforming: number;
  known: number;
  meanTimeSinceCalMonths: number;
  currentIntervalMonths: number | null;
  config: IntervalConfig;
  method: "M5_reliability" | "M5_family";
}): Recommendation {
  const m5 = m5Estimate({
    populationN: input.known,
    conformingS: input.conforming,
    meanTimeSinceCalMonths: input.meanTimeSinceCalMonths,
    targetReliability: input.config.targetReliability,
  });
  const m5Interval = clampedMonths(m5.intervalMonths, input.config);
  const ci = clopperPearsonInterval(
    input.conforming,
    input.known,
    input.config.confidence,
  );
  const rawCi = m5DeltaConfidenceInterval({
    populationN: input.known,
    observedReliability: input.conforming / input.known,
    intervalMonths: m5.intervalMonths,
    confidence: input.config.confidence,
  });
  const intervalConfidence = {
    lower: clampedMonths(rawCi.lower, input.config),
    upper: clampedMonths(rawCi.upper, input.config),
  };
  if (ci.lower > input.config.targetReliability) {
    return {
      action: "extend",
      method: input.method,
      proposedIntervalMonths: m5Interval,
      reliabilityBound: ci.lower,
      intervalConfidence,
    };
  }
  if (ci.upper < input.config.targetReliability) {
    return {
      action: "shorten",
      method: input.method,
      proposedIntervalMonths: m5Interval,
      reliabilityBound: ci.upper,
      intervalConfidence,
    };
  }
  return {
    action: "keep",
    method: input.method,
    proposedIntervalMonths: input.currentIntervalMonths ?? m5Interval,
    reliabilityBound: ci.lower,
    intervalConfidence,
  };
}

export function analyzeInterval(input: {
  cycles: readonly IntervalCycle[];
  currentIntervalMonths: number | null;
  family?: FamilyStats;
  config?: Partial<IntervalConfig>;
}): IntervalAnalysis {
  const config: IntervalConfig = {
    ...DEFAULT_INTERVAL_CONFIG,
    ...input.config,
  };
  const provenance = {
    engineVersion: ENGINE_VERSION,
    config,
    fingerprint: fingerprint(input.cycles, config, input.family),
  };

  const summary = summarizeReliability(input.cycles.map((c) => c.verdict));
  const base = {
    reliability: summary.reliability,
    coverage: summary.coverage,
    provenance,
  };

  if (
    summary.known < config.minKnownCycles ||
    summary.coverage < config.minCoverage
  ) {
    if (input.family && input.family.populationN >= config.minFamilyN) {
      return {
        classification: "STABLE",
        recommendation: reliabilityRecommendation({
          conforming: input.family.conformingS,
          known: input.family.populationN,
          meanTimeSinceCalMonths: input.family.meanTimeSinceCalMonths,
          currentIntervalMonths: input.currentIntervalMonths,
          config,
          method: "M5_family",
        }),
        ...base,
      };
    }
    return {
      classification: "INSUFFICIENT_DATA",
      recommendation: null,
      ...base,
    };
  }

  const drift = analyzeMarginDrift(input.cycles, {
    confidence: config.confidence,
    k: config.k,
  });

  if (drift.drifting && drift.projectedMonths !== null) {
    const proposed = clampedMonths(drift.projectedMonths, config);
    const action =
      input.currentIntervalMonths === null ||
      proposed < input.currentIntervalMonths
        ? "shorten"
        : "keep";
    return {
      classification: "DRIFTING",
      recommendation: {
        action,
        method: "M2_drift",
        proposedIntervalMonths: proposed,
        reliabilityBound: null,
        intervalConfidence: null,
      },
      ...base,
    };
  }

  const knownTimes = input.cycles
    .filter((c) => c.verdict !== "UNKNOWN")
    .map((c) => c.tMonths);
  const span = Math.max(...knownTimes) - Math.min(...knownTimes);
  const meanTimeSinceCalMonths =
    span > 0 ? span / (summary.known - 1) : config.minMonths;

  return {
    classification: "STABLE",
    recommendation: reliabilityRecommendation({
      conforming: summary.conforming,
      known: summary.known,
      meanTimeSinceCalMonths,
      currentIntervalMonths: input.currentIntervalMonths,
      config,
      method: "M5_reliability",
    }),
    ...base,
  };
}
