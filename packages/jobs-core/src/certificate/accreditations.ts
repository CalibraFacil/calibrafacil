import type { FrozenAccreditation } from "@calibra-facil/certificate-data";
import { calendarDateKey } from "@calibra-facil/shared/calendar-date";

export type AccreditationCandidate = {
  id: number;
  unitId: number | null;
  bodyCode: string | null;
  bodyName: string | null;
  number: string;
  scopeLabel: string | null;
  grantedAt: Date | null;
  validFrom: Date | null;
  validUntil: Date | null;
  active: boolean;
  markImageKey: string | null;
  combinedMarkImageKey: string | null;
  combinedMarkAuthorized: boolean;
  markOnLabels: boolean;
};

export type ScopeLineAccreditation = {
  id: number;
  accreditationId: number | null;
};

export function applicableAccreditations<
  T extends AccreditationCandidate,
>(params: {
  accreditations: readonly T[];
  unitId: number | null;
  scopeLines: readonly ScopeLineAccreditation[];
  matchedScopeLineIds: readonly number[] | null;
}): T[] {
  const candidates = params.accreditations.filter(
    (row) => row.unitId === null || row.unitId === params.unitId,
  );
  const primary = candidates.find((row) => row.active) ?? candidates[0];
  if (!primary) return [];
  const matched = new Set(params.matchedScopeLineIds ?? []);
  const covering = new Set(
    params.scopeLines
      .filter((line) => matched.has(line.id))
      .map((line) => line.accreditationId ?? primary.id),
  );
  const named = candidates.filter((row) => row.active && covering.has(row.id));
  return named.length > 0 ? named : [primary];
}

function dayOrNull(value: Date | null): string | null {
  return value ? calendarDateKey(value) : null;
}

export function freezeAccreditation(
  row: AccreditationCandidate,
  images: { mark: string | null; combined: string | null },
): FrozenAccreditation {
  return {
    id: row.id,
    bodyCode: row.bodyCode,
    bodyName: row.bodyName,
    number: row.number,
    scopeLabel: row.scopeLabel,
    grantedAt: dayOrNull(row.grantedAt),
    validFrom: dayOrNull(row.validFrom),
    validUntil: dayOrNull(row.validUntil),
    markImage: images.mark,
    combinedMarkImage: row.combinedMarkAuthorized ? images.combined : null,
    markOnLabels: row.markOnLabels,
  };
}
