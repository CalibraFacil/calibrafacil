import type { OutboxRejectionCode } from "@calibra-facil/contracts/outbox-rejections";
import { toRecord } from "@calibra-facil/shared/record";
import { type SyncCommand } from "@calibra-facil/contracts";
import type { OrgDb } from "@calibra-facil/db/for-org";
import { type MemberData } from "../../middleware/permission";
import type { MethodEngine } from "../../lib/method-engine";
import {
  type AppliedEventResult,
  type RefusedEventResult,
} from "./event-transaction";

export type PushBatchState = {
  jobUpdatedAtMs: Map<number, number>;
  deviceClockSkewMs?: number;
};

const CLOCK_SKEW_TOLERANCE_MS = 120_000;

export function deviceClockSkewOf(
  sentAt: string | undefined,
  receivedAt: Date,
): number | undefined {
  if (!sentAt) return undefined;
  const sentMs = Date.parse(sentAt);
  if (Number.isNaN(sentMs)) return undefined;
  const skew = sentMs - receivedAt.getTime();
  return Math.abs(skew) > CLOCK_SKEW_TOLERANCE_MS ? skew : undefined;
}

export type ApplyDesktopSyncEventInput = {
  event: SyncCommand;
  memberData: MemberData;
  o: OrgDb;
  sessionUserId: string;
  engine: MethodEngine;
  deviceId: string;
  clientBatchId: string;
  batch: PushBatchState;
  prepared: PreparedDesktopEventSideEffects;
};

export type PreparedDesktopEventSideEffects = {
  refusal?: { code: OutboxRejectionCode; reason: string };
};

export const DESKTOP_EVENT_APPLY_FAILED_REASON =
  "Desktop sync event could not be applied.";

export type ApplyDesktopSyncEventResult =
  | AppliedEventResult
  | RefusedEventResult;

export function rejectedEventId(rawEvent: unknown, index: number): string {
  const record = toRecord(rawEvent);
  return typeof record.eventId === "string" && record.eventId.length > 0
    ? record.eventId
    : `batch-index:${index}`;
}

export function noteAppliedJobVersion(
  batch: PushBatchState,
  command: SyncCommand,
  remoteEntity: unknown,
) {
  if (
    command.operation !== "save_local_execution" &&
    command.operation !== "submit_local_execution"
  ) {
    return;
  }
  const entity = toRecord(remoteEntity);
  const id = entity.id;
  const updatedAt = entity.updatedAt;
  if (typeof id !== "number" || typeof updatedAt !== "string") return;
  const ms = Date.parse(updatedAt);
  if (!Number.isNaN(ms)) batch.jobUpdatedAtMs.set(id, ms);
}

type StaleDesktopBase =
  | { diverged: false }
  | { diverged: true; serverUpdatedAtIso: string; baseUpdatedAt: string };

export function detectStaleDesktopBase(params: {
  baseUpdatedAt: string | null | undefined;
  serverUpdatedAt: Date | string | null | undefined;
}): StaleDesktopBase {
  const base = params.baseUpdatedAt;
  if (base === null || base === undefined) return { diverged: false };
  const baseMs = Date.parse(base);
  if (Number.isNaN(baseMs)) return { diverged: false };

  const server = params.serverUpdatedAt;
  if (server === null || server === undefined) return { diverged: false };
  const serverDate = server instanceof Date ? server : new Date(server);
  const serverMs = serverDate.getTime();
  if (Number.isNaN(serverMs)) return { diverged: false };

  if (serverMs > baseMs) {
    return {
      diverged: true,
      serverUpdatedAtIso: serverDate.toISOString(),
      baseUpdatedAt: base,
    };
  }
  return { diverged: false };
}

export function buildStaleDesktopBaseConflict(params: {
  entity: string;
  id: number;
  serverUpdatedAtIso: string;
  baseUpdatedAt: string;
  remoteFields?: Record<string, unknown>;
}): ApplyDesktopSyncEventResult {
  return {
    ok: false,
    code: "STALE_BASE_VERSION",
    reason: `Cloud ${params.entity} advanced since the desktop pulled (base ${params.baseUpdatedAt}, server ${params.serverUpdatedAtIso}).`,
    conflict: {
      conflictType: "concurrent_update",
      remotePayload: {
        ...params.remoteFields,
        entity: params.entity,
        id: params.id,
        updatedAt: params.serverUpdatedAtIso,
        baseUpdatedAt: params.baseUpdatedAt,
      },
    },
  };
}

export function resolveDesktopPerformedAt(
  occurredAt: string | null | undefined,
  now: Date = new Date(),
) {
  if (!occurredAt) return now;
  const parsed = new Date(occurredAt);
  if (Number.isNaN(parsed.getTime())) return now;
  return parsed.getTime() > now.getTime() ? now : parsed;
}
