import type { MarkAuthorizationDto } from "@calibra-facil/contracts";
import type { OrgDb } from "@calibra-facil/db/for-org";
import {
  legalMetrologyAuthorization,
  markEvent,
  member,
  user,
} from "@calibra-facil/db/schema";
import {
  calendarDateFromKey,
  calendarDateKey,
  labCalendarDayKey,
} from "@calibra-facil/shared/calendar-date";
import { isLegalMetrologyAuthorizationKind } from "@calibra-facil/shared/country/legal-metrology";
import { and, asc, eq, inArray } from "drizzle-orm";
import { conflict, invalid } from "../../lib/domain-errors";
import {
  hasPermissionLocally,
  memberTimeZone,
  type MemberData,
} from "../../middleware/permission";

export type Reader = Pick<
  OrgDb,
  "select" | "selectDistinct" | "organizationId"
>;

export type MarkEventInput = {
  markId?: number | null;
  markIds?: number[] | null;
  lotId?: number | null;
  accountabilityId?: number | null;
  noticeId?: number | null;
  command: string;
  fromStatus?: string | null;
  toStatus?: string | null;
  serviceOrderId?: number | null;
  calibrationJobId?: number | null;
  note?: string | null;
};

export async function writeMarkEvents(
  o: OrgDb,
  actorUserId: string | null,
  events: readonly MarkEventInput[],
): Promise<void> {
  if (events.length === 0) return;
  for (let start = 0; start < events.length; start += 500) {
    await o.insert(markEvent).values(
      events.slice(start, start + 500).map((event) => ({
        organizationId: o.organizationId,
        markId: event.markId ?? null,
        markIds: event.markIds ?? null,
        lotId: event.lotId ?? null,
        accountabilityId: event.accountabilityId ?? null,
        noticeId: event.noticeId ?? null,
        command: event.command,
        fromStatus: event.fromStatus ?? null,
        toStatus: event.toStatus ?? null,
        actorUserId: actorUserId === "system" ? null : actorUserId,
        serviceOrderId: event.serviceOrderId ?? null,
        calibrationJobId: event.calibrationJobId ?? null,
        note: event.note ?? null,
      })),
    );
  }
}

function toAuthorizationDto(
  row: typeof legalMetrologyAuthorization.$inferSelect,
): MarkAuthorizationDto | null {
  if (!isLegalMetrologyAuthorizationKind(row.kind)) return null;
  return {
    id: row.id,
    kind: row.kind,
    number: row.number,
    authority: row.authority,
    validUntil: row.validUntil ? calendarDateKey(row.validUntil) : null,
    markSupply: Object.fromEntries(
      Object.entries(row.markSupply).filter(
        (entry): entry is [string, string] => typeof entry[1] === "string",
      ),
    ),
  };
}

export async function loadAuthorizations(o: Reader): Promise<
  Array<{
    row: typeof legalMetrologyAuthorization.$inferSelect;
    dto: MarkAuthorizationDto;
  }>
> {
  const rows = await o
    .select()
    .from(legalMetrologyAuthorization)
    .orderBy(asc(legalMetrologyAuthorization.id));
  return rows.flatMap((row) => {
    const dto = toAuthorizationDto(row);
    return dto ? [{ row, dto }] : [];
  });
}

export function todayKey(memberData: Pick<MemberData, "timeZone">): string {
  return labCalendarDayKey(new Date(), memberTimeZone(memberData));
}

export function dayKeyOf(
  value: Date,
  memberData: Pick<MemberData, "timeZone">,
): string {
  return labCalendarDayKey(value, memberTimeZone(memberData));
}

export function dayFromKey(key: string): Date {
  const day = calendarDateFromKey(key);
  if (!day) throw invalid("invalid_request", "Data inválida");
  return day;
}

export function optionalDay(key: string | null): Date | null {
  return key === null ? null : dayFromKey(key);
}

export function dayOrNull(value: Date | null): string | null {
  return value ? calendarDateKey(value) : null;
}

export function isManager(memberData: MemberData): boolean {
  return hasPermissionLocally(memberData.role, { mark: ["report"] });
}

export function canApply(memberData: MemberData): boolean {
  return hasPermissionLocally(memberData.role, { mark: ["apply"] });
}

export async function userNames(
  o: Reader,
  ids: ReadonlyArray<string | null>,
): Promise<Map<string, string>> {
  const unique = [...new Set(ids.filter((id): id is string => Boolean(id)))];
  if (unique.length === 0) return new Map();
  const rows = await o
    .select({ id: user.id, name: user.name })
    .from(member)
    .innerJoin(user, eq(user.id, member.userId))
    .where(
      and(
        eq(member.organizationId, o.organizationId),
        inArray(user.id, unique),
      ),
    );
  return new Map(rows.map((row) => [row.id, row.name]));
}

export async function requireLabMember(
  o: Reader,
  userId: string,
): Promise<void> {
  const [row] = await o
    .select({ id: member.id })
    .from(member)
    .where(
      and(
        eq(member.organizationId, o.organizationId),
        eq(member.userId, userId),
      ),
    )
    .limit(1);
  if (!row) {
    throw conflict(
      "mark_holder_not_member",
      "O técnico escolhido não é membro do laboratório",
    );
  }
}

export function statusConflict(): never {
  throw conflict(
    "status_transition_conflict",
    "Uma das marcas mudou de situação. Atualize a página e tente de novo.",
  );
}
