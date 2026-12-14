import { orgDb } from "../../lib/org-db";
import { memberTimeZone } from "../../middleware/permission";
import { toRecord } from "@calibra-facil/shared/record";
import { desktopEventCarriesCalibrationRecordRule } from "@calibra-facil/schemas";
import {
  executeJob,
  submitJob,
  type FrozenExecutionSnapshots,
  type JobExecutionCommand,
} from "../jobs";
import { type RefusedEventResult } from "./event-transaction";
import { getNullableString, getNumber, getRecordOrNull } from "./helpers";
import {
  type ApplyDesktopSyncEventInput,
  type ApplyDesktopSyncEventResult,
  buildStaleDesktopBaseConflict,
  detectStaleDesktopBase,
  resolveDesktopPerformedAt,
} from "./desktop-event-support";
import {
  findDesktopSyncRemoteEntityId,
  writeDesktopSyncAudit,
} from "./desktop-sync-support";
import {
  getCalibrationLocationSnapshotOrNull,
  getCalibrationPhaseSnapshotOrNull,
  getEnvironmentalSnapshotOrNull,
  getJobStatus,
  getMethodDeviationsOrNull,
  getStandardSnapshotsResult,
  hasOwn,
} from "./snapshot-parsers";
import {
  desktopExecutionRefusal,
  validateDesktopExecutionStandardsPayload,
} from "./desktop-execution-refusals";

export async function applyLocalJobExecution(
  input: ApplyDesktopSyncEventInput,
  actorUserId: string,
): Promise<ApplyDesktopSyncEventResult> {
  const payload = toRecord(input.event.payload);
  const mappedRemoteEntityId = await orgDb(
    input.memberData.organizationId,
  ).transaction((o) =>
    findDesktopSyncRemoteEntityId(
      input.memberData.organizationId,
      input.event.entityId,
      o,
    ),
  );
  const remoteEntityId =
    typeof mappedRemoteEntityId === "number"
      ? mappedRemoteEntityId
      : getNumber(payload, "remoteId");

  if (typeof remoteEntityId !== "number") {
    return {
      ok: false,
      code: "REMOTE_ENTITY_MAPPING_MISSING",
      reason: "Desktop execution event has no synced cloud job mapping.",
    };
  }

  const isSubmit = input.event.operation === "submit_local_execution";
  const standardsSnapshotResult = hasOwn(payload, "standardsSnapshot")
    ? getStandardSnapshotsResult(payload, "standardsSnapshot")
    : null;
  const frozen: FrozenExecutionSnapshots = {
    ...(standardsSnapshotResult?.ok
      ? { standards: { value: standardsSnapshotResult.value } }
      : {}),
    ...(hasOwn(payload, "environmentalSnapshot")
      ? {
          environmental: {
            value: getEnvironmentalSnapshotOrNull(
              payload,
              "environmentalSnapshot",
            ),
          },
        }
      : {}),
    ...(hasOwn(payload, "calibrationLocationSnapshot")
      ? {
          calibrationLocation: {
            value: getCalibrationLocationSnapshotOrNull(
              payload,
              "calibrationLocationSnapshot",
            ),
          },
        }
      : {}),
    ...(hasOwn(payload, "calibrationPhaseSnapshot")
      ? {
          calibrationPhases: {
            value: getCalibrationPhaseSnapshotOrNull(
              payload,
              "calibrationPhaseSnapshot",
            ),
          },
        }
      : {}),
  };
  const nextData = getRecordOrNull(payload, "data") ?? {};

  const stale: {
    conflict: RefusedEventResult | null;
    read: { status: string } | null;
  } = { conflict: null, read: null };

  const execution: JobExecutionCommand = {
    actor: {
      kind: "desktop_session",
      userId: actorUserId,
      ...(input.batch.deviceClockSkewMs === undefined
        ? {}
        : { deviceClockSkewMs: input.batch.deviceClockSkewMs }),
    },
    jobId: remoteEntityId,
    organizationId: input.memberData.organizationId,
    timeZone: memberTimeZone(input.memberData),
    unitScope: input.memberData,
    data: nextData,
    clientResults: getRecordOrNull(payload, "results"),
    performedAt: getNullableString(payload, "performedAt")?.trim() || null,
    backdateReason:
      getNullableString(payload, "backdateReason")?.trim() || null,
    recordedAt: resolveDesktopPerformedAt(input.event.occurredAt, new Date()),
    methodDeviations: hasOwn(payload, "methodDeviations")
      ? getMethodDeviationsOrNull(payload, "methodDeviations")
      : undefined,
    frozen,
    legacyUnvalidatedRecord:
      input.minimumDesktopVersion === undefined &&
      !desktopEventCarriesCalibrationRecordRule(payload),
    claimedStatus: getJobStatus(payload, "status"),
    requireUnchangedSinceRead: Number.isFinite(
      Date.parse(input.event.baseUpdatedAt ?? ""),
    ),
    precondition: (job) => {
      stale.read = { status: job.status };
      const staleBase = detectStaleJobExecutionBase(input, job);
      if (staleBase) {
        stale.conflict = staleBase;
        return { code: staleBase.code, reason: staleBase.reason };
      }
      if (standardsSnapshotResult && !standardsSnapshotResult.ok) {
        return {
          code: "INVALID_STANDARD_SNAPSHOT",
          reason: standardsSnapshotResult.reason,
        };
      }
      return validateDesktopExecutionStandardsPayload(
        frozen.standards ? frozen.standards.value : job.standardsSnapshot,
        nextData,
      );
    },
  };

  const result = isSubmit
    ? await submitJob(execution)
    : await executeJob(execution);

  if (result.status === "precondition_failed" && stale.conflict) {
    return stale.conflict;
  }
  if (result.status !== "ok") {
    return await desktopExecutionRefusal(
      input,
      remoteEntityId,
      result,
      stale.read?.status ?? null,
    );
  }

  const updated = result.job;
  await writeDesktopSyncAudit(input, actorUserId, {
    remoteEntityId: updated.id,
    remoteJobId: updated.jobId,
  });

  return {
    ok: true,
    remoteEntityId: updated.id,
    remoteEntity: {
      id: updated.id,
      jobId: updated.jobId,
      status: updated.status,
      performedAt: updated.performedAt?.toISOString?.() ?? null,
      updatedAt: updated.updatedAt?.toISOString?.(),
    },
  };
}

function detectStaleJobExecutionBase(
  input: ApplyDesktopSyncEventInput,
  job: {
    id: number;
    jobId: string;
    status: string;
    data: unknown;
    methodDeviations: string | null;
    updatedAt: Date | string | null;
  },
): RefusedEventResult | null {
  const stale = detectStaleDesktopBase({
    baseUpdatedAt: input.event.baseUpdatedAt,
    serverUpdatedAt: job.updatedAt,
  });
  if (!stale.diverged) return null;

  const ownWrite = input.batch.jobUpdatedAtMs.get(job.id);
  if (
    ownWrite !== undefined &&
    ownWrite === Date.parse(stale.serverUpdatedAtIso)
  ) {
    return null;
  }

  const conflict = buildStaleDesktopBaseConflict({
    entity: "calibration_job",
    id: job.id,
    serverUpdatedAtIso: stale.serverUpdatedAtIso,
    baseUpdatedAt: stale.baseUpdatedAt,
    remoteFields: {
      jobId: job.jobId,
      status: job.status,
      data: job.data,
      methodDeviations: job.methodDeviations,
    },
  });
  return conflict.ok ? null : conflict;
}
