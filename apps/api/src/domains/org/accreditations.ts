import type { OrgDb } from "@calibra-facil/db/for-org";
import {
  accreditedScopeLine,
  laboratoryAccreditation,
  organization,
} from "@calibra-facil/db/schema";
import type { LaboratoryAccreditation } from "@calibra-facil/contracts";
import { getAccreditationStatus } from "@calibra-facil/shared/accreditation";
import { calendarDateKey } from "@calibra-facil/shared/calendar-date";
import { buildAccreditationMarkUrl } from "@calibra-facil/shared/storage-keys";
import { and, asc, count, eq, isNotNull } from "drizzle-orm";

export type LaboratoryAccreditationRow =
  typeof laboratoryAccreditation.$inferSelect;

type Reader = Pick<OrgDb, "select">;

function dayOrNull(value: Date | null): string | null {
  return value ? calendarDateKey(value) : null;
}

export async function readAccreditationRows(
  o: Reader,
  organizationId: string,
): Promise<LaboratoryAccreditationRow[]> {
  return o
    .select()
    .from(laboratoryAccreditation)
    .where(eq(laboratoryAccreditation.organizationId, organizationId))
    .orderBy(
      asc(laboratoryAccreditation.position),
      asc(laboratoryAccreditation.id),
    );
}

function accreditationProfileOf(
  row: Pick<
    LaboratoryAccreditationRow,
    "bodyCode" | "bodyName" | "number" | "active" | "validFrom" | "validUntil"
  >,
  timeZone: string,
) {
  return {
    accreditationBodyCode: row.bodyCode,
    accreditationBody: row.bodyName,
    accreditationNumber: row.number,
    accreditationActive: row.active,
    accreditationValidFrom: row.validFrom,
    accreditationValidUntil: row.validUntil,
    timeZone,
  };
}

export function toAccreditationDto(
  row: LaboratoryAccreditationRow,
  context: { origin: string; timeZone: string; scopeLineCount: number },
): LaboratoryAccreditation {
  return {
    id: row.id,
    bodyCode: row.bodyCode,
    bodyName: row.bodyName,
    number: row.number,
    scopeLabel: row.scopeLabel,
    unitId: row.unitId,
    grantedAt: dayOrNull(row.grantedAt),
    validFrom: dayOrNull(row.validFrom),
    validUntil: dayOrNull(row.validUntil),
    active: row.active,
    position: row.position,
    scopeUrl: row.scopeUrl,
    markImageUrl: row.markImageKey
      ? buildAccreditationMarkUrl(row.markImageKey, context.origin)
      : null,
    combinedMarkImageUrl: row.combinedMarkImageKey
      ? buildAccreditationMarkUrl(row.combinedMarkImageKey, context.origin)
      : null,
    combinedMarkAuthorized: row.combinedMarkAuthorized,
    markOnLabels: row.markOnLabels,
    status: getAccreditationStatus(
      accreditationProfileOf(row, context.timeZone),
    ),
    scopeLineCount: context.scopeLineCount,
  };
}

export async function scopeLineCounts(
  o: Reader,
  organizationId: string,
): Promise<Map<number, number>> {
  const rows = await o
    .select({
      accreditationId: accreditedScopeLine.accreditationId,
      lines: count(),
    })
    .from(accreditedScopeLine)
    .where(
      and(
        eq(accreditedScopeLine.organizationId, organizationId),
        isNotNull(accreditedScopeLine.accreditationId),
      ),
    )
    .groupBy(accreditedScopeLine.accreditationId);
  return new Map(
    rows.flatMap((row) =>
      row.accreditationId === null
        ? []
        : [[row.accreditationId, Number(row.lines)] as const],
    ),
  );
}

export async function labTimeZoneOf(
  o: Reader,
  organizationId: string,
): Promise<string> {
  const [lab] = await o
    .select({ timeZone: organization.timeZone })
    .from(organization)
    .where(eq(organization.id, organizationId))
    .limit(1);
  return lab?.timeZone ?? "America/Sao_Paulo";
}

export async function listAccreditationDtos(
  o: Reader,
  organizationId: string,
  origin: string,
): Promise<LaboratoryAccreditation[]> {
  const [rows, counts, timeZone] = await Promise.all([
    readAccreditationRows(o, organizationId),
    scopeLineCounts(o, organizationId),
    labTimeZoneOf(o, organizationId),
  ]);
  return rows.map((row) =>
    toAccreditationDto(row, {
      origin,
      timeZone,
      scopeLineCount: counts.get(row.id) ?? 0,
    }),
  );
}
