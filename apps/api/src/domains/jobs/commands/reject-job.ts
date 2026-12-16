import type { OrgDb } from "@calibra-facil/db/for-org";
import { appendJobEvent } from "@calibra-facil/db/job-events";
import { calibrationJob, type JobStatus } from "@calibra-facil/db/schema";
import {
  requireTargetOf,
  targetOf,
} from "@calibra-facil/schemas/job-transitions";
import { and, eq } from "drizzle-orm";
import { invalid, type DomainError } from "../../../lib/domain-errors";
import { orgDb } from "../../../lib/org-db";
import {
  jobActorAuditFields,
  loadScopedJob,
  type JobLifecycleActor,
  type JobRow,
  type UnitScope,
} from "./job-actor";

export type RejectJobCommand = {
  actor: JobLifecycleActor;
  jobId: number;
  organizationId: string;
  unitScope: UnitScope | null;
  reason: string;
};

export type RejectJobResult =
  | { status: "ok"; job: JobRow; previousStatus: JobStatus }
  | { status: "not_found" }
  | {
      status: "illegal_transition";
      currentStatus: JobStatus;
      error: DomainError;
    }
  | { status: "concurrent_update" };

export function rejectJob(command: RejectJobCommand): Promise<RejectJobResult> {
  return orgDb(command.organizationId).transaction((o) =>
    rejectJobIn(o, command),
  );
}

export async function rejectJobIn(
  o: OrgDb,
  command: RejectJobCommand,
): Promise<RejectJobResult> {
  const { actor, organizationId } = command;

  const existing = await loadScopedJob(
    {
      jobId: command.jobId,
      organizationId,
      unitScope: command.unitScope,
    },
    o,
  );
  if (!existing) return { status: "not_found" };

  if (targetOf(existing.status, "reject") === null) {
    return {
      status: "illegal_transition",
      currentStatus: existing.status,
      error: invalid(
        "job_not_rejectable",
        `Não é possível rejeitar um job com status ${existing.status}. O job deve estar em REVIEW ou RENDER_FAILED.`,
      ),
    };
  }

  const rejectedStatus = requireTargetOf(existing.status, "reject");
  const [updated] = await o
    .update(calibrationJob)
    .set({
      status: rejectedStatus,
      rejectedBy: actor.userId,
      rejectedAt: new Date(),
      rejectionReason: command.reason,
      renderFailure: null,
    })
    .where(
      and(
        eq(calibrationJob.id, existing.id),
        eq(calibrationJob.organizationId, organizationId),
        eq(calibrationJob.status, existing.status),
      ),
    )
    .returning();
  if (updated) {
    await appendJobEvent(o, {
      action: "reject",
      organizationId,
      jobId: existing.id,
      actor: { kind: "user", userId: actor.userId },
      changes: {
        ...jobActorAuditFields(actor),
        status: { old: existing.status, new: rejectedStatus },
      },
      ipAddress: actor.ipAddress ?? null,
      reason: command.reason,
    });
  }
  if (!updated) return { status: "concurrent_update" };

  return { status: "ok", job: updated, previousStatus: existing.status };
}
