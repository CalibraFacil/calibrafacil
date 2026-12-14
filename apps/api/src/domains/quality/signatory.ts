import type { OrgExecutor } from "@calibra-facil/db/for-org";
import { authorizedSignatory, asset } from "@calibra-facil/db/schema";
import { and, count, eq, isNull } from "drizzle-orm";
import {
  calendarDateKey,
  labCalendarDayKey,
} from "@calibra-facil/shared/calendar-date";
import { readLabTimeZone } from "../../lib/lab-time-zone";

export interface SignatoryAuthorizationRecord {
  assetTypeId: number | null;
  expiresAt: Date | null;
}

export function isAuthorizedToSign(
  records: SignatoryAuthorizationRecord[],
  assetTypeId: number | null,
  now: Date,
  timeZone: string,
): boolean {
  const today = labCalendarDayKey(now, timeZone);
  return records.some((record) => {
    if (record.expiresAt && calendarDateKey(record.expiresAt, timeZone) < today)
      return false;
    if (record.assetTypeId === null) return true;
    return assetTypeId !== null && record.assetTypeId === assetTypeId;
  });
}

export type SignatoryGateResult =
  | {
      ok: true;
      enforced: boolean;
    }
  | {
      ok: false;
      enforced: true;
      reason: "empty_roster" | "not_authorized";
    };

export async function checkApproverIsAuthorizedSignatory(
  params: {
    organizationId: string;
    approverId: string;
    assetId: number;
    mandatory?: boolean;
  },
  executor: Pick<OrgExecutor, "select">,
): Promise<SignatoryGateResult> {
  const [orgCount] = await executor
    .select({ total: count() })
    .from(authorizedSignatory)
    .where(
      and(
        eq(authorizedSignatory.organizationId, params.organizationId),
        eq(authorizedSignatory.status, "ACTIVE"),
        isNull(authorizedSignatory.deletedAt),
      ),
    );

  if ((orgCount?.total ?? 0) === 0) {
    return params.mandatory
      ? { ok: false, enforced: true, reason: "empty_roster" }
      : { ok: true, enforced: false };
  }

  const [assetRow] = await executor
    .select({ assetTypeId: asset.assetTypeId })
    .from(asset)
    .where(
      and(
        eq(asset.id, params.assetId),
        eq(asset.labOrganizationId, params.organizationId),
      ),
    )
    .limit(1);

  const records = await executor
    .select({
      assetTypeId: authorizedSignatory.assetTypeId,
      expiresAt: authorizedSignatory.expiresAt,
    })
    .from(authorizedSignatory)
    .where(
      and(
        eq(authorizedSignatory.organizationId, params.organizationId),
        eq(authorizedSignatory.userId, params.approverId),
        eq(authorizedSignatory.status, "ACTIVE"),
        isNull(authorizedSignatory.deletedAt),
      ),
    );

  const timeZone = await readLabTimeZone(executor, params.organizationId);
  return isAuthorizedToSign(
    records,
    assetRow?.assetTypeId ?? null,
    new Date(),
    timeZone,
  )
    ? { ok: true, enforced: true }
    : { ok: false, enforced: true, reason: "not_authorized" };
}
