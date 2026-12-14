import { certificateRelease } from "@calibra-facil/db/schema";
import { inArray } from "drizzle-orm";
import type { CertificateReleaseStatus } from "@calibra-facil/shared";
import { orgSetDb } from "../../lib/org-db";

export type PortalReleaseStatus = "RELEASED" | "PAYMENT_PENDING";

const HELD_STATUSES: ReadonlySet<CertificateReleaseStatus> = new Set([
  "HELD_FOR_BILLING",
  "HELD_FOR_PAYMENT",
]);

export function toPortalReleaseStatus(
  status: CertificateReleaseStatus | null | undefined,
): PortalReleaseStatus {
  if (status && HELD_STATUSES.has(status)) return "PAYMENT_PENDING";
  return "RELEASED";
}

export async function loadPortalReleaseStatuses(params: {
  organizationId: string | readonly string[];
  calibrationJobIds: number[];
}): Promise<Map<number, PortalReleaseStatus>> {
  const out = new Map<number, PortalReleaseStatus>();
  if (params.calibrationJobIds.length === 0) return out;

  const organizationIds =
    typeof params.organizationId === "string"
      ? [params.organizationId]
      : params.organizationId;

  const rows = await orgSetDb(organizationIds)
    .select({
      calibrationJobId: certificateRelease.calibrationJobId,
      status: certificateRelease.status,
    })
    .from(certificateRelease)
    .where(
      inArray(certificateRelease.calibrationJobId, params.calibrationJobIds),
    );

  for (const row of rows) {
    out.set(row.calibrationJobId, toPortalReleaseStatus(row.status));
  }
  return out;
}

export async function applyPortalCertificateReleaseGate<
  T extends { id: number; certificateUrl: string | null },
>(
  rows: T[],
  organizationId: string | readonly string[],
): Promise<Array<T & { releaseStatus: PortalReleaseStatus }>> {
  const statuses = await loadPortalReleaseStatuses({
    organizationId,
    calibrationJobIds: rows.map((row) => row.id),
  });

  return rows.map((row) => {
    const status = statuses.get(row.id) ?? "RELEASED";
    return {
      ...row,
      certificateUrl: status === "PAYMENT_PENDING" ? null : row.certificateUrl,
      releaseStatus: status,
    };
  });
}
