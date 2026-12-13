import { t } from "@lingui/core/macro";
import { SignalTone } from "@calibra-facil/shared/status-vocabulary";
import { formatCalibrationValue } from "@calibra-facil/shared";

import { dateOnlyDaysBetween } from "@calibra-facil/shared/calendar-date";

/**
 * Customer-facing presentation helpers for a portal calibration certificate.
 *
 * The conformance verdict itself (points within tolerance + expanded
 * uncertainty) is computed server-side from the frozen `results` jsonb — see
 * `apps/api/src/domains/portal/portal-certificate-verdict.ts`. These helpers turn that
 * verdict and the raw scalar results into the tones, labels and value rows the
 * detail page renders.
 */

type CertificateConformity = "CONFORMING" | "NON_CONFORMING" | "UNKNOWN";

export type CertificateVerdict = {
  conformity: CertificateConformity;
  pointsTotal: number;
  pointsWithin: number;
  expandedUncertainty: string | null;
};

type MethodFormula = {
  outputKey: string;
  label?: string | null;
  unit?: string | null;
};

/** The slice of the frozen method snapshot the portal reads (`methodName`, not `name`). */
export type MethodSnapshotLike = {
  methodName?: string;
  methodVersion?: number;
  formulas?: MethodFormula[] | null;
} | null;

/**
 * What the "Próxima calibração" tile shows. It is the INSTRUMENT's next
 * calibration date (`asset.nextCalibrationDate`), never the certificate's
 * `dueDate`: that one is the laboratory's deadline for the calibration job.
 */
export type InstrumentNextCalibration =
  | { state: "loading" }
  | { state: "ready"; date: string };

type InstrumentSnapshot = {
  nextCalibrationDate: string | null;
  lastCalibrationDate: string | null;
  certificates: ReadonlyArray<{ jobId: string }>;
};

/**
 * The next-calibration date this certificate can honestly show: the
 * instrument's, and only when this certificate is its latest calibration (an
 * older certificate must not announce the schedule of a newer one). Null when
 * the instrument has no schedule.
 */
export function instrumentNextCalibration(
  certificate: { jobId: string; performedAt: string | null },
  asset: InstrumentSnapshot,
): InstrumentNextCalibration | null {
  if (!asset.nextCalibrationDate) return null;
  const latest = asset.certificates[0]?.jobId === certificate.jobId;
  const performedDay = certificate.performedAt?.slice(0, 10) ?? null;
  const lastDay = asset.lastCalibrationDate?.slice(0, 10) ?? null;
  // Without a last-calibration date there is nothing to compare an older
  // certificate against, so only the latest one may show the schedule.
  const notOlder =
    lastDay !== null && performedDay !== null && performedDay >= lastDay;
  if (!latest && !notOlder) return null;
  return { state: "ready", date: asset.nextCalibrationDate };
}

/** Tonal hint for the "próxima calibração" tile based on time-to-due. */
export function describeDueDate(
  dueDate: string | null,
  now: number = Date.now(),
): { tone: SignalTone; hint: string } | null {
  if (!dueDate) return null;
  const due = new Date(dueDate);
  if (Number.isNaN(due.getTime())) return null;
  // The due date is a calendar date (a Postgres date): count laboratory days
  // to the day it names, not 24-hour spans to its UTC-midnight instant.
  const days = dateOnlyDaysBetween(new Date(now), due);
  if (days < 0) return { tone: "critical", hint: "vencido" };
  if (days <= 30) return { tone: "warning", hint: t`vence em ${days} d` };
  if (days <= 90) return { tone: "info", hint: t`em ${days} d` };
  return { tone: "neutral", hint: "vigente" };
}

export type ConformitySummary = {
  tone: SignalTone;
  /** "Conforme", "Não conforme", or "Sem declaração de conformidade". */
  label: string;
  /** The tile's value: the label, shortened to "Sem declaração" when undeclared. */
  shortLabel: string;
  /**
   * False when the certificate states no conformity (the method declares no
   * tolerance, or no verdict was recorded): the page then shows no verdict
   * pill, and never reads "Aprovado" as if it were one.
   */
  declared: boolean;
  /** "3/4 pontos", or undefined when the method declares no tolerance. */
  pointsHint?: string;
};

/** Headline conformance tone + label for the hero tile and results banner. */
export function summarizeConformity(
  verdict: CertificateVerdict | null | undefined,
): ConformitySummary {
  const conformity = verdict?.conformity ?? "UNKNOWN";
  const pointsHint =
    verdict && verdict.pointsTotal > 0
      ? `${verdict.pointsWithin}/${verdict.pointsTotal} pontos`
      : undefined;
  if (conformity === "CONFORMING") {
    return {
      tone: "ok",
      label: t`Conforme`,
      shortLabel: t`Conforme`,
      declared: true,
      pointsHint,
    };
  }
  if (conformity === "NON_CONFORMING") {
    return {
      tone: "warning",
      label: t`Não conforme`,
      shortLabel: t`Não conforme`,
      declared: true,
      pointsHint,
    };
  }
  return {
    tone: "neutral",
    label: t`Sem declaração de conformidade`,
    shortLabel: t`Sem declaração`,
    declared: false,
    pointsHint,
  };
}

/**
 * The customer-facing scalar results, drawn from the frozen method formulas +
 * stored values. Per-point arrays (margins, point uncertainties) and the
 * headline metrics already shown as tiles are filtered out, leaving the scalar
 * outcomes a customer actually reads (e.g. "Erro máximo", "Tendência").
 */
export function buildScalarResults(
  methodSnapshot: MethodSnapshotLike,
  results: Record<string, unknown> | null | undefined,
): Array<{ key: string; label: string; value: string }> {
  const formulas = methodSnapshot?.formulas ?? [];
  const seen = new Set<string>();
  const out: Array<{ key: string; label: string; value: string }> = [];
  for (const formula of formulas) {
    const key = formula.outputKey;
    if (!key || seen.has(key)) continue;
    if (/^(margem|incerteza)_/.test(key)) continue;
    const value = results?.[key];
    if (typeof value !== "number" || !Number.isFinite(value)) continue;
    seen.add(key);
    const formatted = formatCalibrationValue(value);
    out.push({
      key,
      label: formula.label || key,
      value: formula.unit ? `${formatted} ${formula.unit}` : formatted,
    });
  }
  return out;
}
