import { randomUUID } from "node:crypto";
import {
  type SyncCommandOperation,
  jobMarksSchema,
  type JobMarksDto,
  type MarkEntryDto,
} from "@calibra-facil/contracts";
import {
  MarkEntryInputSchema,
  type MarkEntryInput,
  type RecordMarkEntriesInput,
} from "@calibra-facil/schemas/marks";
import { MARK_TYPE_REGISTRY } from "@calibra-facil/shared/country/marks";
import type { LocalDatabase } from "./database";

export type LocalJobKey = string;

const MARK_EVENT = {
  operation: "record_local_mark_entries",
} as const satisfies { operation: SyncCommandOperation };

export class LocalMarkNotInHandError extends Error {
  readonly numberText: string;

  constructor(numberText: string) {
    super(`The mark ${numberText} is not in this technician's hands.`);
    this.name = "LocalMarkNotInHandError";
    this.numberText = numberText;
  }
}

export function localJobKey(input: {
  serviceOrderId?: number | null;
  calibrationJobId?: number | null;
}): LocalJobKey | null {
  if (input.serviceOrderId) return `service_order:${input.serviceOrderId}`;
  if (input.calibrationJobId) {
    return `calibration_job:${input.calibrationJobId}`;
  }
  return null;
}

function compact(value: string): string {
  return value
    .trim()
    .toUpperCase()
    .replace(/[\s.\-/]/g, "");
}

export function cacheJobMarksPack(
  database: LocalDatabase,
  input: {
    jobKey: LocalJobKey;
    organizationId: string;
    userId: string;
    pack: JobMarksDto;
  },
): void {
  const now = new Date().toISOString();
  database.transaction(() => {
    database
      .prepare(
        `
INSERT INTO job_marks_packs (job_key, organization_id, user_id, payload_json, fetched_at)
VALUES (@jobKey, @organizationId, @userId, @payload, @now)
ON CONFLICT(job_key) DO UPDATE SET
  organization_id = excluded.organization_id,
  user_id = excluded.user_id,
  payload_json = excluded.payload_json,
  fetched_at = excluded.fetched_at
`,
      )
      .run({
        jobKey: input.jobKey,
        organizationId: input.organizationId,
        userId: input.userId,
        payload: JSON.stringify(input.pack),
        now,
      });
    const pendingApplied = new Set(
      pendingEntries(database, null)
        .filter((entry) => entry.action === "applied" && entry.numberText)
        .map((entry) => compact(entry.numberText ?? "")),
    );
    database
      .prepare(
        "DELETE FROM held_marks WHERE organization_id = @organizationId AND holder_user_id = @userId AND status = 'with_technician'",
      )
      .run({ organizationId: input.organizationId, userId: input.userId });
    const insert = database.prepare(
      `
INSERT OR IGNORE INTO held_marks (id, organization_id, holder_user_id, mark_type, number, display_number, status, updated_at)
VALUES (@id, @organizationId, @userId, @markType, @number, @displayNumber, 'with_technician', @now)
`,
    );
    for (const held of input.pack.heldMarks) {
      if (pendingApplied.has(compact(held.number))) continue;
      insert.run({
        id: held.id,
        organizationId: input.organizationId,
        userId: input.userId,
        markType: held.markType,
        number: held.number,
        displayNumber: held.displayNumber,
        now,
      });
    }
  })();
}

type PendingEntry = MarkEntryDto & { jobKey: string };

function pendingEntries(
  database: LocalDatabase,
  jobKey: LocalJobKey | null,
): PendingEntry[] {
  const rows = database
    .prepare<
      { jobKey: string | null },
      {
        client_entry_id: string;
        job_key: string;
        entry_json: string;
        performed_by_user_id: string | null;
        created_at: string;
      }
    >(
      "SELECT client_entry_id, job_key, entry_json, performed_by_user_id, created_at FROM local_mark_entries WHERE synced = 0 AND (@jobKey IS NULL OR job_key = @jobKey) ORDER BY created_at",
    )
    .all({ jobKey });
  return rows.flatMap((row, index) => {
    const parsed = storedEntry(row.entry_json);
    if (!parsed) return [];
    return [
      {
        jobKey: row.job_key,
        id: -(index + 1),
        clientEntryId: row.client_entry_id,
        action: parsed.action,
        origin: parsed.action === "applied" ? "own_stock" : "other",
        markType: parsed.markType,
        markId: null,
        markStatus: null,
        numberText: parsed.numberText,
        displayNumber: parsed.numberText,
        numberMissingReason: parsed.numberMissingReason,
        sealingPointId: parsed.sealingPointId,
        sealingPointText: parsed.sealingPointText,
        foundCondition: parsed.foundCondition,
        irregularitySuspected: parsed.irregularitySuspected,
        controlStubOn: parsed.controlStubOn,
        pendingSupply: parsed.pendingSupply,
        performedByUserId: row.performed_by_user_id,
        performedByName: null,
        performedAt: parsed.performedAt ?? row.created_at,
        photoAttachmentId: null,
        source: "desktop",
        revertedAt: null,
      },
    ];
  });
}

function storedEntry(json: string): MarkEntryInput | null {
  try {
    const parsed = MarkEntryInputSchema.safeParse(JSON.parse(json));
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

export function getLocalJobMarks(
  database: LocalDatabase,
  input: { jobKey: LocalJobKey; organizationId: string; userId: string },
): JobMarksDto | null {
  const row = database
    .prepare<
      { jobKey: string; organizationId: string },
      { payload_json: string }
    >("SELECT payload_json FROM job_marks_packs WHERE job_key = @jobKey AND organization_id = @organizationId")
    .get({ jobKey: input.jobKey, organizationId: input.organizationId });
  if (!row) return null;
  const pack = jobMarksSchema.safeParse(JSON.parse(row.payload_json));
  if (!pack.success) return null;
  const known = new Set(pack.data.entries.map((entry) => entry.clientEntryId));
  const local = pendingEntries(database, input.jobKey).filter(
    (entry) => !known.has(entry.clientEntryId),
  );
  const held = database
    .prepare<
      { organizationId: string; userId: string },
      { id: number; mark_type: string; number: string; display_number: string }
    >("SELECT id, mark_type, number, display_number FROM held_marks WHERE organization_id = @organizationId AND holder_user_id = @userId AND status = 'with_technician' ORDER BY mark_type, number")
    .all({ organizationId: input.organizationId, userId: input.userId });
  const heldMarks = held.flatMap((mark) => {
    const info = pack.data.heldMarks.find(
      (candidate) => candidate.id === mark.id,
    );
    return info ? [info] : [];
  });
  return {
    ...pack.data,
    entries: [
      ...pack.data.entries,
      ...local.map(({ jobKey: _jobKey, ...entry }) => entry),
    ],
    heldMarks,
  };
}

export function recordLocalMarkEntries(
  database: LocalDatabase,
  input: {
    organizationId: string;
    actorUserId: string;
    deviceId: string;
    command: RecordMarkEntriesInput;
  },
): void {
  const jobKey = localJobKey(input.command);
  if (!jobKey) throw new Error("A mark entry needs its job.");
  const now = new Date().toISOString();
  const eventId = `event:${randomUUID()}`;
  database.transaction(() => {
    for (const entry of input.command.entries) {
      if (
        entry.action !== "applied" ||
        entry.pendingSupply ||
        !entry.numberText ||
        MARK_TYPE_REGISTRY[entry.markType].tracking !== "serial"
      ) {
        continue;
      }
      const moved = database
        .prepare(
          "UPDATE held_marks SET status = 'applied', updated_at = @now WHERE organization_id = @organizationId AND holder_user_id = @userId AND mark_type = @markType AND (number = @number OR display_number = @display) AND status = 'with_technician'",
        )
        .run({
          now,
          organizationId: input.organizationId,
          userId: entry.performedByUserId ?? input.actorUserId,
          markType: entry.markType,
          number: compact(entry.numberText),
          display: entry.numberText.trim(),
        });
      if (moved.changes !== 1) {
        throw new LocalMarkNotInHandError(entry.numberText);
      }
    }
    const insertEntry = database.prepare(
      `
INSERT OR IGNORE INTO local_mark_entries (client_entry_id, organization_id, job_key, event_id, entry_json, performed_by_user_id, created_at)
VALUES (@clientEntryId, @organizationId, @jobKey, @eventId, @entryJson, @performedBy, @now)
`,
    );
    for (const entry of input.command.entries) {
      insertEntry.run({
        clientEntryId: entry.clientEntryId,
        organizationId: input.organizationId,
        jobKey,
        eventId,
        entryJson: JSON.stringify({
          ...entry,
          performedAt: entry.performedAt ?? now,
        }),
        performedBy: entry.performedByUserId ?? input.actorUserId,
        now,
      });
    }
    const payload = {
      ...input.command,
      entries: input.command.entries.map((entry) => ({
        ...entry,
        performedAt: entry.performedAt ?? now,
      })),
    };
    database
      .prepare(
        `
INSERT INTO domain_events (event_id, aggregate_kind, aggregate_id, aggregate_version, event_type, payload_json, metadata_json, actor_user_id, device_id, occurred_at, sync_state)
VALUES (@eventId, 'mark_entry', @aggregateId, 0, @operation, @payloadJson, '{}', @actorUserId, @deviceId, @now, 'pending')
`,
      )
      .run({
        eventId,
        aggregateId: jobKey,
        operation: MARK_EVENT.operation,
        payloadJson: JSON.stringify(payload),
        actorUserId: input.actorUserId,
        deviceId: input.deviceId,
        now,
      });
    database
      .prepare(
        `
INSERT INTO outbox (id, event_id, operation, payload_json, idempotency_key, status, created_at)
VALUES (@id, @eventId, @operation, @payloadJson, @idempotencyKey, 'pending', @now)
`,
      )
      .run({
        id: `outbox:${randomUUID()}`,
        eventId,
        operation: MARK_EVENT.operation,
        payloadJson: JSON.stringify(payload),
        idempotencyKey: `local:${eventId}`,
        now,
      });
  })();
}

export function settleLocalMarkEntries(
  database: LocalDatabase,
  input: {
    eventId: string;
    jobKey: string;
    conflicts: ReadonlyArray<{
      clientEntryId: string;
      numberText: string | null;
      reason: string;
    }>;
  },
): void {
  const now = new Date().toISOString();
  database
    .prepare(
      "UPDATE local_mark_entries SET synced = 1 WHERE event_id = @eventId",
    )
    .run({ eventId: input.eventId });
  const insert = database.prepare(
    `
INSERT OR IGNORE INTO sync_conflicts (id, event_id, entity_type, entity_id, local_payload_json, remote_payload_json, conflict_type, status, created_at)
VALUES (@id, @eventId, 'mark_entry', @entityId, @localPayload, @remotePayload, 'mark_not_in_hand', 'open', @now)
`,
  );
  for (const conflict of input.conflicts) {
    insert.run({
      id: `mark-conflict:${input.eventId}:${conflict.clientEntryId}`,
      eventId: input.eventId,
      entityId: input.jobKey,
      localPayload: JSON.stringify({
        clientEntryId: conflict.clientEntryId,
        numberText: conflict.numberText,
      }),
      remotePayload: JSON.stringify({ reason: conflict.reason }),
      now,
    });
  }
}
