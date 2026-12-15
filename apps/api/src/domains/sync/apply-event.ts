import { DomainError } from "../../lib/domain-errors";
import { reportServerError } from "../../lib/observability";
import {
  DESKTOP_EVENT_APPLY_FAILED_REASON,
  type ApplyDesktopSyncEventInput,
  type ApplyDesktopSyncEventResult,
} from "./desktop-event-support";
import { applyCreateLocalAsset } from "./apply-asset-create";
import { applyCreateLocalAttachment } from "./apply-attachment";
import { applyLocalJobExecution } from "./apply-job-execution";
import { applyCreateLocalServiceOrderIntake } from "./apply-service-order-intake";
import { applyRecordLocalMarkEntries } from "./apply-mark-entries";

export async function applyDesktopSyncEvent(
  input: ApplyDesktopSyncEventInput,
): Promise<ApplyDesktopSyncEventResult> {
  const actorUserId = input.sessionUserId;

  try {
    switch (input.event.operation) {
      case "create_local_asset":
        return await applyCreateLocalAsset(input, actorUserId);
      case "save_local_execution":
      case "submit_local_execution":
        return await applyLocalJobExecution(input, actorUserId);
      case "create_local_service_order_intake":
        return await applyCreateLocalServiceOrderIntake(input, actorUserId);
      case "create_local_attachment":
        return await applyCreateLocalAttachment(input, actorUserId);
      case "record_local_mark_entries":
        return await applyRecordLocalMarkEntries(input, actorUserId);
      default:
        return assertNever(input.event);
    }
  } catch (error) {
    const code = applyFailureCode(error);
    if (error instanceof DomainError) {
      return { ok: false, code, reason: error.message };
    }
    reportServerError(error, {
      surface: "sync",
      tags: {
        step: "apply-event",
        organizationId: input.memberData.organizationId,
        eventId: input.event.eventId,
      },
    });
    return {
      ok: false,
      code,
      reason: DESKTOP_EVENT_APPLY_FAILED_REASON,
    };
  }
}

export function applyFailureCode(
  error: unknown,
): "DOMAIN_VALIDATION_FAILED" | "DESKTOP_SYNC_APPLY_FAILED" {
  return error instanceof DomainError &&
    error.status >= 400 &&
    error.status < 500 &&
    error.status !== 429
    ? "DOMAIN_VALIDATION_FAILED"
    : "DESKTOP_SYNC_APPLY_FAILED";
}

function assertNever(command: never): never {
  throw new Error(
    `Unhandled sync command: ${JSON.stringify(command, (key, value) => (key === "payload" ? undefined : value))}`,
  );
}
