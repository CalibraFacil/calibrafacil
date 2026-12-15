import type { RegulatedInterval } from "@calibra-facil/schemas";
import {
  computeLegalDueDate,
  type LegalIntervalRule,
} from "@calibra-facil/shared/legal-due-date";

export type RegulatedIntervalAnchors = {
  lastVerificationDate: Date | null;
  firstVerificationDate: Date | null;
  installDate: Date | null;
  previousDueDate?: Date | null;
};

export type RegulatedNextDate = {
  date: Date | null;
  indicative: boolean;
  isCeiling: boolean;
};

export function legalIntervalRuleOf(
  regulated: RegulatedInterval,
): LegalIntervalRule {
  switch (regulated.kind) {
    case "fixed_months":
      return {
        kind: "fixed_months",
        valueMonths: regulated.valueMonths,
        anchor: regulated.anchor,
      };
    case "max_months_from_install":
      return {
        kind: "max_months_from_install",
        valueMonths: regulated.valueMonths,
      };
    case "per_technology":
      return {
        kind: "per_technology",
        valueMonths: regulated.valueMonths,
        anchor: regulated.anchor,
      };
    case "not_nationally_fixed":
      return { kind: "not_nationally_fixed" };
    case "years_after_calendar_year":
      return {
        kind: "years_after_calendar_year",
        valueYears: regulated.valueYears,
      };
    case "ends_on_december_31":
      return {
        kind: "ends_on_december_31",
        valueMonths: regulated.valueMonths,
        continueLatePeriod: regulated.continueLatePeriod,
      };
    case "window":
      return { kind: "window", windows: regulated.windows };
  }
}

function dayKeyOf(value: Date | null | undefined): string | null {
  if (!value || Number.isNaN(value.getTime())) return null;
  return value.toISOString().slice(0, 10);
}

function dateOfKey(key: string | null): Date | null {
  return key ? new Date(`${key}T00:00:00.000Z`) : null;
}

export function deriveRegulatedNextDate(
  regulated: RegulatedInterval,
  anchors: RegulatedIntervalAnchors,
): RegulatedNextDate {
  const due = computeLegalDueDate(legalIntervalRuleOf(regulated), {
    lastVerification: dayKeyOf(anchors.lastVerificationDate),
    firstVerification: dayKeyOf(anchors.firstVerificationDate),
    install: dayKeyOf(anchors.installDate),
    previousDue: dayKeyOf(anchors.previousDueDate),
  });
  return {
    date: dateOfKey(due.dueDate),
    indicative: regulated.operationalizedByDelegate || due.noLegalDueDate,
    isCeiling: due.isCeiling,
  };
}
