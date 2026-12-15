export type VerificationWindow = { from: string; to: string };

export type LegalIntervalRule =
  | {
      kind: "fixed_months";
      valueMonths: number;
      anchor: "last_verification" | "calendar_year";
    }
  | { kind: "max_months_from_install"; valueMonths: number }
  | {
      kind: "per_technology";
      valueMonths: number;
      anchor: "last_verification" | "first_verification";
    }
  | { kind: "not_nationally_fixed" }
  | { kind: "years_after_calendar_year"; valueYears: number }
  | {
      kind: "ends_on_december_31";
      valueMonths: number;
      continueLatePeriod: boolean;
    }
  | { kind: "window"; windows: readonly VerificationWindow[] };

export type LegalDueAnchors = {
  lastVerification: string | null;
  firstVerification?: string | null;
  install?: string | null;
  previousDue?: string | null;
};

export type LegalDueBasis =
  | "last_verification"
  | "first_verification"
  | "install"
  | "previous_due"
  | "none";

export type LegalDue = {
  dueDate: string | null;
  windowOpens: string | null;
  basis: LegalDueBasis;
  isCeiling: boolean;
  noLegalDueDate: boolean;
};

type Day = { year: number; month: number; day: number };

const DAY_KEY = /^(\d{4})-(\d{2})-(\d{2})$/;
const MONTH_DAY = /^(\d{2})-(\d{2})$/;

function isLeapYear(year: number): boolean {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

export function daysInMonth(year: number, month: number): number {
  if (month === 2) return isLeapYear(year) ? 29 : 28;
  return [4, 6, 9, 11].includes(month) ? 30 : 31;
}

export function parseDayKey(key: string | null | undefined): Day | null {
  if (!key) return null;
  const match = DAY_KEY.exec(key.slice(0, 10));
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12) return null;
  if (day < 1 || day > daysInMonth(year, month)) return null;
  return { year, month, day };
}

export function formatDayKey({ year, month, day }: Day): string {
  return `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

export function addMonthsClamped(start: Day, months: number): Day {
  const absolute = start.year * 12 + (start.month - 1) + months;
  const year = Math.floor(absolute / 12);
  const month = absolute - year * 12 + 1;
  return { year, month, day: Math.min(start.day, daysInMonth(year, month)) };
}

function endOfMonth(value: Day): Day {
  return {
    year: value.year,
    month: value.month,
    day: daysInMonth(value.year, value.month),
  };
}

function compareDays(a: Day, b: Day): number {
  return formatDayKey(a).localeCompare(formatDayKey(b));
}

export function parseMonthDay(
  value: string,
): { month: number; day: number } | null {
  const match = MONTH_DAY.exec(value);
  if (!match) return null;
  const month = Number(match[1]);
  const day = Number(match[2]);
  if (month < 1 || month > 12) return null;
  if (day < 1 || day > daysInMonth(2024, month)) return null;
  return { month, day };
}

function windowDay(
  year: number,
  monthDay: { month: number; day: number },
): Day {
  return {
    year,
    month: monthDay.month,
    day: Math.min(monthDay.day, daysInMonth(year, monthDay.month)),
  };
}

export function isValidWindowSet(
  windows: readonly VerificationWindow[],
): boolean {
  if (windows.length === 0) return false;
  let previousEnd: { month: number; day: number } | null = null;
  for (const window of windows) {
    const from = parseMonthDay(window.from);
    const to = parseMonthDay(window.to);
    if (!from || !to) return false;
    if (from.month * 100 + from.day > to.month * 100 + to.day) return false;
    if (
      previousEnd !== null &&
      from.month * 100 + from.day <= previousEnd.month * 100 + previousEnd.day
    ) {
      return false;
    }
    previousEnd = to;
  }
  return true;
}

export function nextVerificationWindow(
  windows: readonly VerificationWindow[],
  after: string,
): { opens: string; closes: string } | null {
  const start = parseDayKey(after);
  if (!start || !isValidWindowSet(windows)) return null;
  for (let year = start.year; year <= start.year + 2; year += 1) {
    for (const window of windows) {
      const from = parseMonthDay(window.from);
      const to = parseMonthDay(window.to);
      if (!from || !to) return null;
      const opens = windowDay(year, from);
      if (compareDays(opens, start) > 0) {
        return {
          opens: formatDayKey(opens),
          closes: formatDayKey(windowDay(year, to)),
        };
      }
    }
  }
  return null;
}

export function windowContaining(
  windows: readonly VerificationWindow[],
  dayKey: string,
): { opens: string; closes: string } | null {
  const value = parseDayKey(dayKey);
  if (!value || !isValidWindowSet(windows)) return null;
  for (const window of windows) {
    const from = parseMonthDay(window.from);
    const to = parseMonthDay(window.to);
    if (!from || !to) return null;
    const opens = windowDay(value.year, from);
    const closes = windowDay(value.year, to);
    if (compareDays(opens, value) <= 0 && compareDays(value, closes) <= 0) {
      return { opens: formatDayKey(opens), closes: formatDayKey(closes) };
    }
  }
  return null;
}

function none(basis: LegalDueBasis = "none"): LegalDue {
  return {
    dueDate: null,
    windowOpens: null,
    basis,
    isCeiling: false,
    noLegalDueDate: false,
  };
}

function due(
  value: Day,
  basis: LegalDueBasis,
  extra: Partial<LegalDue> = {},
): LegalDue {
  return {
    dueDate: formatDayKey(value),
    windowOpens: null,
    basis,
    isCeiling: false,
    noLegalDueDate: false,
    ...extra,
  };
}

function endsOnDecember31(
  start: Day,
  months: number,
  basis: LegalDueBasis,
): LegalDue {
  const arithmetic = addMonthsClamped(start, months);
  if (months >= 12) {
    return due({ year: arithmetic.year, month: 12, day: 31 }, basis);
  }
  return due(endOfMonth(arithmetic), basis);
}

const ONE_YEAR_IN_MONTHS = 12;

export function computeLegalDueDate(
  rule: LegalIntervalRule,
  anchors: LegalDueAnchors,
): LegalDue {
  const last = parseDayKey(anchors.lastVerification);

  switch (rule.kind) {
    case "not_nationally_fixed":
      return { ...none(), noLegalDueDate: true };

    case "fixed_months": {
      if (!last) return none();
      if (rule.anchor === "calendar_year") {
        return due(
          { year: last.year + 1, month: 12, day: 31 },
          "last_verification",
        );
      }
      return due(
        addMonthsClamped(last, rule.valueMonths),
        "last_verification",
      );
    }

    case "max_months_from_install": {
      const install = parseDayKey(anchors.install);
      if (!install) return none();
      return due(addMonthsClamped(install, rule.valueMonths), "install", {
        isCeiling: true,
      });
    }

    case "per_technology": {
      if (rule.anchor === "first_verification") {
        const first = parseDayKey(anchors.firstVerification);
        if (!first) return none();
        return due(
          addMonthsClamped(first, rule.valueMonths),
          "first_verification",
        );
      }
      if (!last) return none();
      return due(
        addMonthsClamped(last, rule.valueMonths),
        "last_verification",
      );
    }

    case "years_after_calendar_year": {
      if (!last) return none();
      return due(
        { year: last.year + rule.valueYears, month: 12, day: 31 },
        "last_verification",
      );
    }

    case "ends_on_december_31": {
      if (!last) return none();
      const previous = parseDayKey(anchors.previousDue);
      if (
        rule.continueLatePeriod &&
        previous !== null &&
        compareDays(last, previous) > 0 &&
        compareDays(
          last,
          addMonthsClamped(previous, ONE_YEAR_IN_MONTHS),
        ) <= 0
      ) {
        const continued = endsOnDecember31(
          previous,
          rule.valueMonths,
          "previous_due",
        );
        const continuedDay = parseDayKey(continued.dueDate);
        if (continuedDay && compareDays(continuedDay, last) > 0) {
          return continued;
        }
      }
      return endsOnDecember31(last, rule.valueMonths, "last_verification");
    }

    case "window": {
      if (!last) return none();
      const next = nextVerificationWindow(rule.windows, formatDayKey(last));
      if (!next) return none();
      return {
        dueDate: next.closes,
        windowOpens: next.opens,
        basis: "last_verification",
        isCeiling: false,
        noLegalDueDate: false,
      };
    }
  }
}

export type RequestLead = { months?: number; days?: number };

export type LegalDueStatus =
  | "no_due_date"
  | "not_due"
  | "request_now"
  | "window_open"
  | "overdue";

const MS_PER_DAY = 86_400_000;

export function addDaysToKey(key: string, days: number): string | null {
  const value = parseDayKey(key);
  if (!value) return null;
  const date = new Date(
    Date.UTC(value.year, value.month - 1, value.day) + days * MS_PER_DAY,
  );
  return formatDayKey({
    year: date.getUTCFullYear(),
    month: date.getUTCMonth() + 1,
    day: date.getUTCDate(),
  });
}

export function legalRequestByDate(
  dueDate: string | null,
  lead: RequestLead | null | undefined,
): string | null {
  const dueDay = parseDayKey(dueDate);
  if (!dueDay || !lead) return null;
  const months = lead.months ?? 0;
  const days = lead.days ?? 0;
  if (months <= 0 && days <= 0) return null;
  const afterMonths = formatDayKey(addMonthsClamped(dueDay, -months));
  return days > 0 ? addDaysToKey(afterMonths, -days) : afterMonths;
}

export function legalDueStatus(input: {
  due: Pick<LegalDue, "dueDate" | "windowOpens">;
  today: string;
  requestLead?: RequestLead | null;
}): LegalDueStatus {
  const dueDay = parseDayKey(input.due.dueDate);
  const today = parseDayKey(input.today);
  if (!dueDay || !today) return "no_due_date";
  if (compareDays(today, dueDay) > 0) return "overdue";
  const opens = parseDayKey(input.due.windowOpens);
  if (opens) return compareDays(today, opens) >= 0 ? "window_open" : "not_due";
  const requestDay = parseDayKey(
    legalRequestByDate(input.due.dueDate, input.requestLead),
  );
  if (requestDay && compareDays(today, requestDay) >= 0) return "request_now";
  return "not_due";
}
