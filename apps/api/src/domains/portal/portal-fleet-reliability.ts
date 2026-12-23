import { DRIFT_REGRESSION_MS_PER_MONTH } from "@calibra-facil/contracts/portal-client";
import {
  linearRegression,
  slopeIsSignificant,
  type RegressionResult,
} from "@calibra-facil/interval-analysis";

const DRIFT_SERIES_CONFIDENCE = 0.95;

export type FleetJobRow = {
  approvedAt: Date | null;
  asFoundConformity: "CONFORMING" | "NON_CONFORMING" | "UNKNOWN" | null;
  assetId: number;
  assetPublicId: string;
  assetTag: string;
  assetName: string;
  assetTypeId: number;
  assetTypeName: string;
  assetTypeSlug: string;
  metrologyRegime: "INDUSTRIAL" | "LEGAL" | "UNKNOWN";
};

export type FleetBucket = "quarter" | "year";

type FleetRateSlice = {
  jobs: number;
  known: number;
  conforming: number;
  nonConforming: number;
  unknown: number;
  ootRatePct: number | null;
  coveragePct: number | null;
};

type FleetTrendPoint = FleetRateSlice & { bucket: string };

type FleetAssetTypeSlice = FleetRateSlice & {
  assetTypeId: number;
  assetTypeName: string;
  assetTypeSlug: string;
};

type FleetWorstOffender = {
  assetId: number;
  assetPublicId: string;
  tag: string;
  name: string;
  assetTypeName: string;
  assetTypeSlug: string;
  jobs: number;
  known: number;
  nonConforming: number;
  failureRatePct: number | null;
  lastNonConformingAt: string | null;
};

export type FleetReliabilitySummary = {
  totals: FleetRateSlice;
  legalExcluded: number;
  trend: FleetTrendPoint[];
  byAssetType: FleetAssetTypeSlice[];
  worstOffenders: FleetWorstOffender[];
};

function pct(numerator: number, denominator: number): number | null {
  if (denominator === 0) return null;
  return Math.round((numerator / denominator) * 1000) / 10;
}

function emptySlice(): FleetRateSlice {
  return {
    jobs: 0,
    known: 0,
    conforming: 0,
    nonConforming: 0,
    unknown: 0,
    ootRatePct: null,
    coveragePct: null,
  };
}

function accumulate(slice: FleetRateSlice, row: FleetJobRow): void {
  slice.jobs += 1;
  if (row.asFoundConformity === "CONFORMING") {
    slice.known += 1;
    slice.conforming += 1;
  } else if (row.asFoundConformity === "NON_CONFORMING") {
    slice.known += 1;
    slice.nonConforming += 1;
  } else {
    slice.unknown += 1;
  }
}

function finalizeSlice(slice: FleetRateSlice): void {
  slice.ootRatePct = pct(slice.nonConforming, slice.known);
  slice.coveragePct = pct(slice.known, slice.jobs);
}

export function bucketKey(date: Date, bucket: FleetBucket): string {
  const year = date.getUTCFullYear();
  if (bucket === "year") return String(year);
  const quarter = Math.floor(date.getUTCMonth() / 3) + 1;
  return `${year}-T${quarter}`;
}

export function buildFleetReliabilitySummary(
  rows: readonly FleetJobRow[],
  options: { bucket: FleetBucket; maxOffenders?: number },
): FleetReliabilitySummary {
  const totals = emptySlice();
  let legalExcluded = 0;
  const byBucket = new Map<string, FleetRateSlice>();
  const byType = new Map<number, FleetAssetTypeSlice>();
  const byAsset = new Map<
    number,
    FleetWorstOffender & { lastNonConformingMs: number | null }
  >();

  for (const row of rows) {
    if (row.metrologyRegime === "LEGAL") {
      legalExcluded += 1;
      continue;
    }
    if (!row.approvedAt) continue;

    accumulate(totals, row);

    const key = bucketKey(row.approvedAt, options.bucket);
    let bucketSlice = byBucket.get(key);
    if (!bucketSlice) {
      bucketSlice = emptySlice();
      byBucket.set(key, bucketSlice);
    }
    accumulate(bucketSlice, row);

    let typeSlice = byType.get(row.assetTypeId);
    if (!typeSlice) {
      typeSlice = {
        ...emptySlice(),
        assetTypeId: row.assetTypeId,
        assetTypeName: row.assetTypeName,
        assetTypeSlug: row.assetTypeSlug,
      };
      byType.set(row.assetTypeId, typeSlice);
    }
    accumulate(typeSlice, row);

    let offender = byAsset.get(row.assetId);
    if (!offender) {
      offender = {
        assetId: row.assetId,
        assetPublicId: row.assetPublicId,
        tag: row.assetTag,
        name: row.assetName,
        assetTypeName: row.assetTypeName,
        assetTypeSlug: row.assetTypeSlug,
        jobs: 0,
        known: 0,
        nonConforming: 0,
        failureRatePct: null,
        lastNonConformingAt: null,
        lastNonConformingMs: null,
      };
      byAsset.set(row.assetId, offender);
    }
    offender.jobs += 1;
    if (
      row.asFoundConformity === "CONFORMING" ||
      row.asFoundConformity === "NON_CONFORMING"
    ) {
      offender.known += 1;
    }
    if (row.asFoundConformity === "NON_CONFORMING") {
      offender.nonConforming += 1;
      const ms = row.approvedAt.getTime();
      if (
        offender.lastNonConformingMs === null ||
        ms > offender.lastNonConformingMs
      ) {
        offender.lastNonConformingMs = ms;
        offender.lastNonConformingAt = row.approvedAt.toISOString();
      }
    }
  }

  finalizeSlice(totals);
  for (const slice of byBucket.values()) finalizeSlice(slice);
  for (const slice of byType.values()) finalizeSlice(slice);

  const trend: FleetTrendPoint[] = [...byBucket.entries()]
    .map(([bucket, slice]) => ({ bucket, ...slice }))
    .toSorted((a, b) => a.bucket.localeCompare(b.bucket));

  const byAssetType = [...byType.values()].toSorted(
    (a, b) =>
      (b.ootRatePct ?? -1) - (a.ootRatePct ?? -1) ||
      b.nonConforming - a.nonConforming,
  );

  const worstOffenders = [...byAsset.values()]
    .filter((offender) => offender.nonConforming > 0)
    .map((offender) => {
      const { lastNonConformingMs: _drop, ...rest } = offender;
      return {
        ...rest,
        failureRatePct: pct(offender.nonConforming, offender.known),
      };
    })
    .toSorted(
      (a, b) =>
        b.nonConforming - a.nonConforming ||
        (b.failureRatePct ?? 0) - (a.failureRatePct ?? 0),
    )
    .slice(0, options.maxOffenders ?? 10);

  return { totals, legalExcluded, trend, byAssetType, worstOffenders };
}

export type DriftSeriesJobRow = {
  approvedAt: Date | null;
  asFoundConformity: "CONFORMING" | "NON_CONFORMING" | "UNKNOWN" | null;
  asFoundMargins: number[] | null;
};

type DriftSeriesPoint = {
  approvedAt: string;
  margin: number;
};

type DriftSeriesEntry = {
  pointIndex: number;
  series: DriftSeriesPoint[];
  regression: {
    slope: number;
    intercept: number;
    residualStdErr: number;
    fittedAtLatest: number;
    significant: boolean;
  } | null;
  drifting: boolean;
};

export type AssetDriftSeries = {
  cycles: Array<{
    approvedAt: string;
    conformity: "CONFORMING" | "NON_CONFORMING" | "UNKNOWN";
    minMargin: number | null;
  }>;
  points: DriftSeriesEntry[];
  coverage: { totalCycles: number; cyclesWithMargins: number };
};

function sortedDatedDriftRows(
  rows: readonly DriftSeriesJobRow[],
): Array<DriftSeriesJobRow & { approvedAt: Date }> {
  const dated = rows.filter(
    (r): r is DriftSeriesJobRow & { approvedAt: Date } => r.approvedAt !== null,
  );
  const sorted = [...dated].toSorted(
    (a, b) => a.approvedAt.getTime() - b.approvedAt.getTime(),
  );
  const byDay = new Map<string, DriftSeriesJobRow & { approvedAt: Date }>();
  for (const row of sorted) {
    byDay.set(row.approvedAt.toISOString().slice(0, 10), row);
  }
  return [...byDay.values()];
}

export function buildAssetDriftSeries(
  rows: readonly DriftSeriesJobRow[],
): AssetDriftSeries {
  const dated = sortedDatedDriftRows(rows);
  const firstMs = dated[0]?.approvedAt.getTime() ?? 0;
  const withMargins = dated.filter((r) => (r.asFoundMargins?.length ?? 0) > 0);

  const cycles = dated.map((r) => ({
    approvedAt: r.approvedAt.toISOString(),
    conformity: r.asFoundConformity ?? ("UNKNOWN" as const),
    minMargin:
      r.asFoundMargins && r.asFoundMargins.length > 0
        ? Math.min(...r.asFoundMargins)
        : null,
  }));

  const maxPoints = withMargins.reduce(
    (acc, r) => Math.max(acc, r.asFoundMargins?.length ?? 0),
    0,
  );

  const points: DriftSeriesEntry[] = [];
  for (let j = 0; j < maxPoints; j += 1) {
    const matched = withMargins.filter(
      (r) => j < (r.asFoundMargins?.length ?? 0),
    );
    const series = matched.map((r) => ({
      approvedAt: r.approvedAt.toISOString(),
      margin: r.asFoundMargins?.[j] ?? 0,
    }));
    const regressionInput = matched.map((r) => ({
      t: (r.approvedAt.getTime() - firstMs) / DRIFT_REGRESSION_MS_PER_MONTH,
      y: r.asFoundMargins?.[j] ?? 0,
    }));
    const reg: RegressionResult | null = linearRegression(regressionInput);
    const significant = reg
      ? slopeIsSignificant(reg, DRIFT_SERIES_CONFIDENCE)
      : false;
    points.push({
      pointIndex: j,
      series,
      regression: reg
        ? {
            slope: reg.slope,
            intercept: reg.intercept,
            residualStdErr: reg.residualStdErr,
            fittedAtLatest: reg.fittedAtLatest,
            significant,
          }
        : null,
      drifting: reg !== null && significant && reg.slope < 0,
    });
  }

  return {
    cycles,
    points,
    coverage: {
      totalCycles: dated.length,
      cyclesWithMargins: withMargins.length,
    },
  };
}
