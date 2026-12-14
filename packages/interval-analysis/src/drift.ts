import { tCriticalTwoSided } from "./special.js";

export type RegressionResult = {
  n: number;
  slope: number;
  intercept: number;
  residualStdErr: number;
  slopeStdErr: number;
  fittedAtLatest: number;
};

export function linearRegression(
  points: readonly { t: number; y: number }[],
): RegressionResult | null {
  const n = points.length;
  if (n < 3) return null;
  const tBar = points.reduce((acc, p) => acc + p.t, 0) / n;
  const yBar = points.reduce((acc, p) => acc + p.y, 0) / n;
  let sxx = 0;
  let sxy = 0;
  for (const p of points) {
    sxx += (p.t - tBar) * (p.t - tBar);
    sxy += (p.t - tBar) * (p.y - yBar);
  }
  if (sxx === 0) return null;
  const slope = sxy / sxx;
  const intercept = yBar - slope * tBar;
  let sse = 0;
  for (const p of points) {
    const resid = p.y - (intercept + slope * p.t);
    sse += resid * resid;
  }
  const residualStdErr = Math.sqrt(sse / (n - 2));
  const slopeStdErr = residualStdErr / Math.sqrt(sxx);
  const latestT = points.reduce(
    (acc, p) => Math.max(acc, p.t),
    points[0]?.t ?? 0,
  );
  return {
    n,
    slope,
    intercept,
    residualStdErr,
    slopeStdErr,
    fittedAtLatest: intercept + slope * latestT,
  };
}

export function slopeIsSignificant(
  reg: RegressionResult,
  confidence: number,
): boolean {
  const tCrit = tCriticalTwoSided(confidence, reg.n - 2);
  return Math.abs(reg.slope) > tCrit * reg.slopeStdErr;
}

export type DriftResult = {
  drifting: boolean;
  projectedMonths: number | null;
};

export function analyzeMarginDrift(
  cycles: readonly { tMonths: number; margins: readonly number[] }[],
  options: { confidence: number; k: number },
): DriftResult {
  const withMargins = cycles.filter((c) => c.margins.length > 0);
  if (withMargins.length < 3) return { drifting: false, projectedMonths: null };

  const maxPoints = withMargins.reduce(
    (acc, c) => Math.max(acc, c.margins.length),
    0,
  );
  let drifting = false;
  let projected = Number.POSITIVE_INFINITY;

  for (let j = 0; j < maxPoints; j += 1) {
    const series = withMargins
      .filter((c) => j < c.margins.length)
      .map((c) => ({ t: c.tMonths, y: c.margins[j] ?? 0 }));
    const reg = linearRegression(series);
    if (!reg) continue;
    if (slopeIsSignificant(reg, options.confidence) && reg.slope < 0) {
      drifting = true;
      const months = Math.max(
        0,
        (reg.fittedAtLatest - options.k * reg.residualStdErr) /
          Math.abs(reg.slope),
      );
      projected = Math.min(projected, months);
    }
  }

  return drifting
    ? { drifting: true, projectedMonths: projected }
    : { drifting: false, projectedMonths: null };
}
