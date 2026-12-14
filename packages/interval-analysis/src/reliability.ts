import { inverseRegularizedIncompleteBeta, normalQuantile } from "./special.js";

export type CycleVerdict = "CONFORMING" | "NON_CONFORMING" | "UNKNOWN";

export type ReliabilitySummary = {
  total: number;
  known: number;
  conforming: number;
  reliability: number | null;
  coverage: number;
};

export function summarizeReliability(
  verdicts: readonly CycleVerdict[],
): ReliabilitySummary {
  const total = verdicts.length;
  const known = verdicts.filter((v) => v !== "UNKNOWN").length;
  const conforming = verdicts.filter((v) => v === "CONFORMING").length;
  return {
    total,
    known,
    conforming,
    reliability: known === 0 ? null : conforming / known,
    coverage: total === 0 ? 0 : known / total,
  };
}

export type M5Estimate = {
  lambda0: number;
  intervalMonths: number;
};

export function m5Estimate(input: {
  populationN: number;
  conformingS: number;
  meanTimeSinceCalMonths: number;
  targetReliability: number;
}): M5Estimate {
  const r = input.conformingS / input.populationN;
  if (r >= 1) {
    return { lambda0: 0, intervalMonths: Number.POSITIVE_INFINITY };
  }
  if (r <= 0) {
    return { lambda0: Number.POSITIVE_INFINITY, intervalMonths: 0 };
  }
  const lambda0 = -Math.log(r) / input.meanTimeSinceCalMonths;
  const intervalMonths = -Math.log(input.targetReliability) / lambda0;
  return { lambda0, intervalMonths };
}

export type Interval = { lower: number; upper: number };

export function m5DeltaConfidenceInterval(input: {
  populationN: number;
  observedReliability: number;
  intervalMonths: number;
  confidence: number;
}): Interval {
  const r = input.observedReliability;
  if (r <= 0 || r >= 1) {
    return { lower: input.intervalMonths, upper: input.intervalMonths };
  }
  const variance =
    (1 - r) / (input.populationN * r * Math.log(r) * Math.log(r));
  const se = Math.sqrt(variance);
  const z = normalQuantile(0.5 * (1 + input.confidence));
  return {
    lower: input.intervalMonths * Math.exp(-z * se),
    upper: input.intervalMonths * Math.exp(z * se),
  };
}

export function clopperPearsonInterval(
  conforming: number,
  total: number,
  confidence: number,
): Interval {
  const alpha = 1 - confidence;
  const lower =
    conforming <= 0
      ? 0
      : inverseRegularizedIncompleteBeta(
          alpha / 2,
          conforming,
          total - conforming + 1,
        );
  const upper =
    conforming >= total
      ? 1
      : inverseRegularizedIncompleteBeta(
          1 - alpha / 2,
          conforming + 1,
          total - conforming,
        );
  return { lower, upper };
}
