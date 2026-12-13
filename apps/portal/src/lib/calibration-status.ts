import { i18n } from "@lingui/core";
import type { MessageDescriptor } from "@lingui/core";
import { msg, plural, t } from "@lingui/core/macro";
import { SignalTone } from "@calibra-facil/shared/status-vocabulary";
import { dateOnlyDaysBetween } from "@calibra-facil/shared/calendar-date";
import { FLEET_DUE_SOON_DAYS } from "@calibra-facil/shared/fleet-due";

/**
 * Single source of truth for an instrument's calibration status.
 *
 * The portal's most important question — "am I compliant right now?" — comes down
 * to comparing an asset's `nextCalibrationDate` against today. Every surface
 * (dashboard, equipment list, asset detail, nav badge) must answer it the same
 * way, so the logic lives here and nowhere else.
 */

type CalibrationStatus =
  | "OVERDUE"
  | "DUE_SOON"
  | "SCHEDULED"
  | "UNSCHEDULED"
  | "IN_LAB";

/** An instrument counts as "due soon" within this many days of its due date. */

export type CalibrationStatusInfo = {
  status: CalibrationStatus;
  tone: SignalTone;
  /** Short label for pills/badges, e.g. "Vencida". */
  label: string;
  /** Whole calendar days until due; negative when overdue, null when unscheduled. */
  daysDelta: number | null;
  /** Human sentence, e.g. "Vencida há 3 dias", "Vence em 12 dias", "Vence hoje". */
  description: string;
};

const TONE_BY_STATUS: Record<CalibrationStatus, SignalTone> = {
  OVERDUE: "critical",
  DUE_SOON: "warning",
  SCHEDULED: "ok",
  UNSCHEDULED: "neutral",
  IN_LAB: "info",
};

const LABEL_BY_STATUS: Record<CalibrationStatus, MessageDescriptor> = {
  OVERDUE: msg`Vencida`,
  DUE_SOON: msg`Vence em breve`,
  SCHEDULED: msg`Em dia`,
  UNSCHEDULED: msg`Sem agenda`,
  IN_LAB: msg`No laboratório`,
};

function toDate(value: string | Date | null | undefined): Date | null {
  if (!value) return null;
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

function describe(status: CalibrationStatus, daysDelta: number | null): string {
  switch (status) {
    case "IN_LAB":
      return t`Em atendimento no laboratório`;
    case "UNSCHEDULED":
      return t`Sem data de calibração`;
    case "OVERDUE": {
      const days = Math.abs(daysDelta ?? 0);
      return plural(days, {
        0: "Vencida há 0 dias",
        one: "Vencida há # dia",
        other: "Vencida há # dias",
      });
    }
    case "DUE_SOON":
    case "SCHEDULED": {
      const days = daysDelta ?? 0;
      return days === 0 && status === "DUE_SOON"
        ? t`Vence hoje`
        : plural(days, {
            0: "Vence em 0 dias",
            one: "Vence em # dia",
            other: "Vence em # dias",
          });
    }
  }
}

export function getCalibrationStatus(
  nextCalibrationDate: string | Date | null | undefined,
  now: Date = new Date(),
): CalibrationStatusInfo {
  const due = toDate(nextCalibrationDate);

  if (!due) {
    return {
      status: "UNSCHEDULED",
      tone: TONE_BY_STATUS.UNSCHEDULED,
      label: i18n._(LABEL_BY_STATUS.UNSCHEDULED),
      daysDelta: null,
      description: describe("UNSCHEDULED", null),
    };
  }

  // The due date is a calendar day (a Postgres date, sent as UTC midnight):
  // count laboratory days to the day it names, not browser-zone days to the
  // instant, which read it as the evening before in Brazil.
  const daysDelta = dateOnlyDaysBetween(now, due);
  const status: CalibrationStatus =
    daysDelta < 0
      ? "OVERDUE"
      : daysDelta <= FLEET_DUE_SOON_DAYS
        ? "DUE_SOON"
        : "SCHEDULED";

  return {
    status,
    tone: TONE_BY_STATUS[status],
    label: i18n._(LABEL_BY_STATUS[status]),
    daysDelta,
    description: describe(status, daysDelta),
  };
}

/**
 * Status of an instrument as a whole: an instrument currently at the lab
 * (open calibration job or open service order) reads "No laboratório",
 * taking precedence over the date-derived status — it may well be overdue,
 * but it is already being handled.
 */
export function getInstrumentStatus(
  instrument: {
    nextCalibrationDate: string | Date | null | undefined;
    inLab?: boolean;
  },
  now: Date = new Date(),
): CalibrationStatusInfo {
  if (instrument.inLab) {
    return {
      status: "IN_LAB",
      tone: TONE_BY_STATUS.IN_LAB,
      label: i18n._(LABEL_BY_STATUS.IN_LAB),
      daysDelta: null,
      description: describe("IN_LAB", null),
    };
  }
  return getCalibrationStatus(instrument.nextCalibrationDate, now);
}

/** URL-safe filter values used to deep-link the equipment list to a status. */
const CALIBRATION_FILTERS = [
  "overdue",
  "due_soon",
  "scheduled",
  "unscheduled",
  "in_lab",
] as const;

export type CalibrationFilter = (typeof CALIBRATION_FILTERS)[number];

export function isCalibrationFilter(
  value: unknown,
): value is CalibrationFilter {
  return (
    typeof value === "string" &&
    CALIBRATION_FILTERS.some((filter) => filter === value)
  );
}
