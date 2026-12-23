import { DRIFT_REGRESSION_MS_PER_MONTH } from "@calibra-facil/contracts/portal-client";
import {
  analyzeInterval,
  type CycleVerdict,
  type FamilyStats,
  type IntervalConfig,
  type Recommendation,
} from "@calibra-facil/interval-analysis";

export type ReliabilityJobRow = {
  approvedAt: Date | null;
  asFoundConformity: CycleVerdict | null;
  asFoundMargins: number[] | null;
};

export type FamilyJobRow = {
  assetId: number;
  approvedAt: Date | null;
  asFoundConformity: CycleVerdict | null;
};

export function buildFamilyStats(
  rows: readonly FamilyJobRow[],
): FamilyStats | null {
  const known = rows.filter(
    (r): r is FamilyJobRow & { approvedAt: Date } =>
      r.approvedAt !== null &&
      (r.asFoundConformity === "CONFORMING" ||
        r.asFoundConformity === "NON_CONFORMING"),
  );
  if (known.length === 0) return null;

  const sorted = [...known].toSorted(
    (a, b) => a.approvedAt.getTime() - b.approvedAt.getTime(),
  );
  const byKey = new Map<string, FamilyJobRow & { approvedAt: Date }>();
  for (const r of sorted) byKey.set(`${r.assetId}|${utcDay(r.approvedAt)}`, r);
  const collapsed = [...byKey.values()];

  const conformingS = collapsed.filter(
    (r) => r.asFoundConformity === "CONFORMING",
  ).length;

  const datesByAsset = new Map<number, Date[]>();
  for (const r of collapsed) {
    const list = datesByAsset.get(r.assetId) ?? [];
    list.push(r.approvedAt);
    datesByAsset.set(r.assetId, list);
  }

  const deltas: number[] = [];
  for (const dates of datesByAsset.values()) {
    dates.sort((a, b) => a.getTime() - b.getTime());
    for (let i = 1; i < dates.length; i += 1) {
      const prev = dates[i - 1];
      const curr = dates[i];
      if (prev && curr) {
        deltas.push(
          (curr.getTime() - prev.getTime()) / DRIFT_REGRESSION_MS_PER_MONTH,
        );
      }
    }
  }
  const meanTimeSinceCalMonths =
    deltas.length > 0
      ? deltas.reduce((acc, d) => acc + d, 0) / deltas.length
      : 12;

  return { populationN: collapsed.length, conformingS, meanTimeSinceCalMonths };
}

type IntervalInsightPoint = {
  approvedAt: string;
  conformity: CycleVerdict;
  minMargin: number | null;
};

export type IntervalInsight = {
  classification: "INSUFFICIENT_DATA" | "STABLE" | "DRIFTING";
  reliability: number | null;
  coverage: number;
  recommendation: Recommendation | null;
  series: IntervalInsightPoint[];
  engineVersion: string;
  fingerprint: string;
};

function utcDay(date: Date): string {
  return date.toISOString().slice(0, 10);
}

function sortedDatedRows(
  rows: readonly ReliabilityJobRow[],
): (ReliabilityJobRow & { approvedAt: Date })[] {
  const sorted = rows
    .filter(
      (r): r is ReliabilityJobRow & { approvedAt: Date } =>
        r.approvedAt !== null,
    )
    .toSorted((a, b) => a.approvedAt.getTime() - b.approvedAt.getTime());
  const byDay = new Map<string, ReliabilityJobRow & { approvedAt: Date }>();
  for (const r of sorted) byDay.set(utcDay(r.approvedAt), r);
  return [...byDay.values()];
}

export function buildIntervalInsight(input: {
  rows: readonly ReliabilityJobRow[];
  currentIntervalMonths: number | null;
  familyRows?: readonly FamilyJobRow[];
  config?: Partial<IntervalConfig>;
}): IntervalInsight {
  const dated = sortedDatedRows(input.rows);
  const firstMs = dated[0]?.approvedAt.getTime() ?? 0;

  const cycles = dated.map((r) => ({
    verdict: r.asFoundConformity ?? "UNKNOWN",
    margins: r.asFoundMargins ?? [],
    tMonths: (r.approvedAt.getTime() - firstMs) / DRIFT_REGRESSION_MS_PER_MONTH,
  }));

  const family = input.familyRows ? buildFamilyStats(input.familyRows) : null;

  const analysis = analyzeInterval({
    cycles,
    currentIntervalMonths: input.currentIntervalMonths,
    config: input.config,
    ...(family ? { family } : {}),
  });

  const series: IntervalInsightPoint[] = dated.map((r) => ({
    approvedAt: r.approvedAt.toISOString(),
    conformity: r.asFoundConformity ?? "UNKNOWN",
    minMargin:
      r.asFoundMargins && r.asFoundMargins.length > 0
        ? Math.min(...r.asFoundMargins)
        : null,
  }));

  return {
    classification: analysis.classification,
    reliability: analysis.reliability,
    coverage: analysis.coverage,
    recommendation: analysis.recommendation,
    series,
    engineVersion: analysis.provenance.engineVersion,
    fingerprint: analysis.provenance.fingerprint,
  };
}
