import { t } from "@lingui/core/macro";
import { SignalTone } from "@calibra-facil/shared/status-vocabulary";
import { formatCalibrationValue } from "@calibra-facil/shared/calibration-format";

import { dateOnlyDaysBetween } from "@calibra-facil/shared/calendar-date";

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

export type MethodSnapshotLike = {
  methodName?: string;
  methodVersion?: number;
  formulas?: MethodFormula[] | null;
} | null;

export type InstrumentNextCalibration =
  | { state: "loading" }
  | { state: "ready"; date: string };

type InstrumentSnapshot = {
  nextCalibrationDate: string | null;
  lastCalibrationDate: string | null;
  certificates: ReadonlyArray<{ jobId: string }>;
};

export function instrumentNextCalibration(
  certificate: { jobId: string; performedAt: string | null },
  asset: InstrumentSnapshot,
): InstrumentNextCalibration | null {
  if (!asset.nextCalibrationDate) return null;
  const latest = asset.certificates[0]?.jobId === certificate.jobId;
  const performedDay = certificate.performedAt?.slice(0, 10) ?? null;
  const lastDay = asset.lastCalibrationDate?.slice(0, 10) ?? null;
  const notOlder =
    lastDay !== null && performedDay !== null && performedDay >= lastDay;
  if (!latest && !notOlder) return null;
  return { state: "ready", date: asset.nextCalibrationDate };
}

export function describeDueDate(
  dueDate: string | null,
  now: number = Date.now(),
): { tone: SignalTone; hint: string } | null {
  if (!dueDate) return null;
  const due = new Date(dueDate);
  if (Number.isNaN(due.getTime())) return null;
  const days = dateOnlyDaysBetween(new Date(now), due);
  if (days < 0) return { tone: "critical", hint: "vencido" };
  if (days <= 30) return { tone: "warning", hint: t`vence em ${days} d` };
  if (days <= 90) return { tone: "info", hint: t`em ${days} d` };
  return { tone: "neutral", hint: "vigente" };
}

export type ConformitySummary = {
  tone: SignalTone;
  label: string;
  shortLabel: string;
  declared: boolean;
  pointsHint?: string;
};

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
