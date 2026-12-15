import { RecordMarkEntriesInputSchema } from "@calibra-facil/schemas/marks";
import { recordEntries } from "../marks";
import type {
  ApplyDesktopSyncEventInput,
  ApplyDesktopSyncEventResult,
} from "./desktop-event-support";
import {
  findAppliedDesktopSyncEvent,
  writeDesktopSyncAudit,
} from "./desktop-sync-support";

export async function applyRecordLocalMarkEntries(
  input: ApplyDesktopSyncEventInput,
  actorUserId: string,
): Promise<ApplyDesktopSyncEventResult> {
  if (input.event.operation !== "record_local_mark_entries") {
    return {
      ok: false,
      code: "INVALID_DESKTOP_EVENT_PAYLOAD",
      reason: "Not a mark entries event.",
    };
  }
  const parsed = RecordMarkEntriesInputSchema.safeParse(input.event.payload);
  if (!parsed.success) {
    return {
      ok: false,
      code: "INVALID_DESKTOP_EVENT_PAYLOAD",
      reason:
        parsed.error.issues[0]?.message ??
        "Desktop mark entries event is invalid.",
    };
  }
  if (
    await findAppliedDesktopSyncEvent(
      input.memberData.organizationId,
      input.event,
      input.o,
    )
  ) {
    return { ok: true };
  }
  const result = await recordEntries(
    {
      o: input.o,
      org: input.memberData.organizationId,
      actor: { userId: actorUserId, ipAddress: null },
    },
    input.memberData,
    parsed.data,
    "desktop",
  );
  await writeDesktopSyncAudit(input, actorUserId, {
    created: result.created,
    conflicts: result.conflicts.length,
  });
  return {
    ok: true,
    remoteEntity: { created: result.created, conflicts: result.conflicts },
  };
}
