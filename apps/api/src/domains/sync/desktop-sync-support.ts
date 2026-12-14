import { toRecord } from "@calibra-facil/shared/record";
import { type SyncEvent } from "@calibra-facil/contracts";
import type { OrgExecutor } from "@calibra-facil/db/for-org";
import {
  member,
  organizationEventLog,
  syncAppliedEvent,
} from "@calibra-facil/db/schema";
import { and, asc, eq, sql } from "drizzle-orm";
import { writeOrganizationAuditEvent } from "../../lib/audit";
import { orgDb } from "../../lib/org-db";
import { type MemberData } from "../../middleware/permission";
import { type ApplyDesktopSyncEventInput } from "./desktop-event-support";

type AuditLogReader = Pick<OrgExecutor, "select">;

export async function findDesktopSyncRemoteEntityId(
  organizationId: string,
  localEntityId: string,
  executor: AuditLogReader,
) {
  const [row] = await executor
    .select({
      details: organizationEventLog.details,
    })
    .from(organizationEventLog)
    .where(
      and(
        eq(organizationEventLog.organizationId, organizationId),
        eq(organizationEventLog.entityId, localEntityId),
        sql`${organizationEventLog.details}->>'remoteEntityId' IS NOT NULL`,
      ),
    )
    .orderBy(asc(organizationEventLog.id))
    .limit(1);

  if (!row) return null;

  const remoteEntityId = toRecord(row.details).remoteEntityId;
  return typeof remoteEntityId === "number" ||
    typeof remoteEntityId === "string"
    ? remoteEntityId
    : null;
}

export async function isDesktopSyncEventApplied(
  organizationId: string,
  event: SyncEvent,
): Promise<boolean> {
  const [claim] = await orgDb(organizationId).transaction((o) =>
    o
      .select({ appliedAt: syncAppliedEvent.appliedAt })
      .from(syncAppliedEvent)
      .where(
        and(
          eq(syncAppliedEvent.organizationId, organizationId),
          eq(syncAppliedEvent.eventId, event.eventId),
        ),
      )
      .limit(1),
  );
  if (claim?.appliedAt) return true;
  return (
    (await orgDb(organizationId).transaction((o) =>
      findAppliedDesktopSyncEvent(organizationId, event, o),
    )) !== null
  );
}

export async function findAppliedDesktopSyncEvent(
  organizationId: string,
  event: SyncEvent,
  executor: AuditLogReader,
) {
  const rows = await executor
    .select({
      details: organizationEventLog.details,
    })
    .from(organizationEventLog)
    .where(
      and(
        eq(organizationEventLog.organizationId, organizationId),
        eq(organizationEventLog.entityId, event.entityId),
        sql`${organizationEventLog.details}->>'eventId' = ${event.eventId}`,
      ),
    )
    .limit(100);

  for (const row of rows) {
    const details = toRecord(row.details);
    if (details.eventId !== event.eventId) continue;

    const remoteEntityId = details.remoteEntityId;
    return {
      remoteEntityId:
        typeof remoteEntityId === "number" || typeof remoteEntityId === "string"
          ? remoteEntityId
          : undefined,
      remoteEntity: details.remoteEntity,
    };
  }

  return null;
}

export async function writeDesktopSyncAudit(
  input: ApplyDesktopSyncEventInput,
  actorUserId: string,
  details: Record<string, unknown> = {},
) {
  const claimedActorUserId = getClaimedSyncActorUserId(input.event.actorUserId);
  await writeOrganizationAuditEvent(
    {
      organizationId: input.memberData.organizationId,
      unitId: input.event.unitId,
      actorUserId,
      actorMemberId: input.memberData.id,
      action: `desktop_sync.${input.event.operation}`,
      entityType: input.event.entityType,
      entityId: input.event.entityId,
      details: {
        eventId: input.event.eventId,
        deviceId: input.deviceId,
        clientBatchId: input.clientBatchId,
        idempotencyKey: input.event.idempotencyKey,
        localVersion: input.event.localVersion,
        payload: input.event.payload,
        localEntityId: input.event.entityId,
        ...(claimedActorUserId !== null && claimedActorUserId !== actorUserId
          ? { claimedActorUserId }
          : {}),
        ...details,
      },
    },
    input.o,
  );
}

export function getClaimedSyncActorUserId(
  actorUserId: string | null | undefined,
) {
  const claimed = actorUserId?.trim();
  return claimed && claimed !== "local" ? claimed : null;
}

async function isOrganizationMemberUser(
  userId: string,
  organizationId: string,
) {
  const [record] = await orgDb(organizationId).transaction((o) =>
    o
      .select({ id: member.id })
      .from(member)
      .where(
        and(
          eq(member.userId, userId),
          eq(member.organizationId, organizationId),
        ),
      )
      .limit(1),
  );

  return Boolean(record);
}

export async function validateSyncActorScope(
  claimedActorUserId: string | null,
  memberData: MemberData,
  sessionUserId: string,
  cache?: Map<string, boolean>,
) {
  if (!claimedActorUserId || claimedActorUserId === sessionUserId) {
    return true;
  }

  let isMember = cache?.get(claimedActorUserId);
  if (isMember === undefined) {
    isMember = await isOrganizationMemberUser(
      claimedActorUserId,
      memberData.organizationId,
    );
    cache?.set(claimedActorUserId, isMember);
  }

  return isMember;
}
