import { toRecord } from "@calibra-facil/shared/record";
import type { OrgDb } from "@calibra-facil/db/for-org";
import { syncAppliedEvent } from "@calibra-facil/db/schema";
import { and, eq, isNull, sql } from "drizzle-orm";

export type LegacyAppliedEvent = {
  remoteEntityId?: number | string;
  remoteEntity?: unknown;
};

const SYNC_EVENT_CLAIM_LEASE_SECONDS = 300;

export type DesktopSyncClaim =
  | { state: "claimed"; claimId: number }
  | {
      state: "applied";
      remoteEntityId?: number | string;
      remoteEntity?: unknown;
      aggregateVersion?: number;
    }
  | { state: "in_progress" };

export async function claimDesktopSyncEvent(
  o: OrgDb,
  organizationId: string,
  event: { eventId: string; entityType: string; entityId: string },
  findLegacyApplied: () => Promise<LegacyAppliedEvent | null>,
): Promise<DesktopSyncClaim> {
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const [existing] = await o
      .select({
        id: syncAppliedEvent.id,
        appliedAt: syncAppliedEvent.appliedAt,
        result: syncAppliedEvent.result,
        aggregateVersion: syncAppliedEvent.aggregateVersion,
      })
      .from(syncAppliedEvent)
      .where(
        and(
          eq(syncAppliedEvent.organizationId, organizationId),
          eq(syncAppliedEvent.eventId, event.eventId),
        ),
      )
      .limit(1);

    if (existing?.appliedAt) {
      const result = toRecord(existing.result);
      const remoteEntityId = result.remoteEntityId;
      return {
        state: "applied",
        remoteEntityId:
          typeof remoteEntityId === "number" ||
          typeof remoteEntityId === "string"
            ? remoteEntityId
            : undefined,
        remoteEntity: result.remoteEntity,
        aggregateVersion: existing.aggregateVersion ?? undefined,
      };
    }

    if (!existing) {
      const legacy = await findLegacyApplied();
      if (legacy) return { state: "applied", ...legacy };

      const [claimed] = await o
        .insert(syncAppliedEvent)
        .values({
          organizationId,
          eventId: event.eventId,
          entityType: event.entityType,
          entityId: event.entityId,
        })
        .onConflictDoNothing()
        .returning();
      if (claimed) return { state: "claimed", claimId: claimed.id };
      continue;
    }

    const [takenOver] = await o
      .update(syncAppliedEvent)
      .set({ claimedAt: sql`now()` })
      .where(
        and(
          eq(syncAppliedEvent.organizationId, organizationId),
          eq(syncAppliedEvent.id, existing.id),
          isNull(syncAppliedEvent.appliedAt),
          sql`${syncAppliedEvent.claimedAt} < now() - make_interval(secs => ${SYNC_EVENT_CLAIM_LEASE_SECONDS})`,
        ),
      )
      .returning();
    if (takenOver) {
      const legacy = await findLegacyApplied();
      if (legacy) {
        await completeDesktopSyncClaim(o, organizationId, takenOver.id, legacy);
        return { state: "applied", ...legacy };
      }
      return { state: "claimed", claimId: takenOver.id };
    }

    return { state: "in_progress" };
  }

  return { state: "in_progress" };
}

export async function completeDesktopSyncClaim(
  o: OrgDb,
  organizationId: string,
  claimId: number,
  result: { remoteEntityId?: number | string; remoteEntity?: unknown },
  aggregateVersion?: number,
) {
  await o
    .update(syncAppliedEvent)
    .set({
      appliedAt: sql`now()`,
      ...(aggregateVersion === undefined ? {} : { aggregateVersion }),
      result: {
        remoteEntityId: result.remoteEntityId,
        remoteEntity: result.remoteEntity,
      },
    })
    .where(
      and(
        eq(syncAppliedEvent.organizationId, organizationId),
        eq(syncAppliedEvent.id, claimId),
      ),
    );
}
