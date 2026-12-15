import {
  legalMetrologyAuthorizationKindInfo,
  type AuthorizationReminderKind,
} from "./country/legal-metrology";
import { addDaysToKey, parseDayKey } from "./legal-due-date";

export type ReminderAuthorization = {
  kind: string;
  capabilities: readonly string[];
  validUntil: string | null;
};

export type LegalRepairReminder = {
  kind: AuthorizationReminderKind;
  authorizationKind: string;
  since: string;
  dueAt: string | null;
  overdue: boolean;
};

const PLACED_IN_SERVICE_REPORT_HOURS = 24;
const HOUR_MS = 3_600_000;

function isActive(
  authorization: ReminderAuthorization,
  today: string,
): boolean {
  return authorization.validUntil === null || authorization.validUntil >= today;
}

export function legalRepairReminders(input: {
  authorizations: readonly ReminderAuthorization[];
  assetIsLegal: boolean;
  repairFinishedAt: string | null;
  now: Date;
  today: string;
}): LegalRepairReminder[] {
  if (!input.assetIsLegal || !input.repairFinishedAt) return [];
  const finished = new Date(input.repairFinishedAt);
  if (Number.isNaN(finished.getTime())) return [];
  const reminders: LegalRepairReminder[] = [];
  const seen = new Set<AuthorizationReminderKind>();
  for (const authorization of input.authorizations) {
    if (!isActive(authorization, input.today)) continue;
    if (!authorization.capabilities.includes("repair")) continue;
    const info = legalMetrologyAuthorizationKindInfo(authorization.kind);
    for (const kind of info.reminders) {
      if (seen.has(kind)) continue;
      seen.add(kind);
      if (kind === "placed_in_service_report") {
        const due = new Date(
          finished.getTime() + PLACED_IN_SERVICE_REPORT_HOURS * HOUR_MS,
        );
        reminders.push({
          kind,
          authorizationKind: authorization.kind,
          since: finished.toISOString(),
          dueAt: due.toISOString(),
          overdue: input.now.getTime() > due.getTime(),
        });
      } else {
        reminders.push({
          kind,
          authorizationKind: authorization.kind,
          since: finished.toISOString(),
          dueAt: null,
          overdue: false,
        });
      }
    }
  }
  return reminders;
}

export type AuthorizationValidityStatus =
  | "no_end"
  | "valid"
  | "renew_now"
  | "expired";

export function authorizationValidity(input: {
  kind: string;
  validUntil: string | null;
  today: string;
}): { status: AuthorizationValidityStatus; renewBy: string | null } {
  if (!parseDayKey(input.validUntil) || input.validUntil === null) {
    return { status: "no_end", renewBy: null };
  }
  if (input.today > input.validUntil) {
    return { status: "expired", renewBy: null };
  }
  const lead = legalMetrologyAuthorizationKindInfo(input.kind).renewLeadDays;
  const renewBy = lead ? addDaysToKey(input.validUntil, -lead) : null;
  if (renewBy !== null && input.today >= renewBy) {
    return { status: "renew_now", renewBy };
  }
  return { status: "valid", renewBy };
}
