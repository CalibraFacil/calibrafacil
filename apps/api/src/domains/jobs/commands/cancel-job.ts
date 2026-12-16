import { appendJobEvent } from "@calibra-facil/db/job-events";
import { calibrationJob, type JobStatus } from "@calibra-facil/db/schema";
import { requireTargetOf } from "@calibra-facil/schemas/job-transitions";
import { and, eq } from "drizzle-orm";
import { invalid, type DomainError } from "../../../lib/domain-errors";
import type { OrgContext } from "../../../lib/org-context";
import {
  jobActorAuditFields,
  loadScopedJob,
  type JobLifecycleActor,
  type JobRow,
  type UnitScope,
} from "./job-actor";
import { isCancelableJobStatus } from "./job-status-transitions";

export type CancelJobCommand = {
  actor: JobLifecycleActor;
  jobId: number;
  organizationId: string;
  unitScope: UnitScope | null;
  reason: string | null;
  removedFromVisitId?: number;
  expectedStatus?: JobStatus;
};

export type CancelJobResult =
  | { status: "ok"; job: JobRow; previousStatus: JobStatus }
  | { status: "not_found" }
  | {
      status: "illegal_transition";
      currentStatus: JobStatus;
      error: DomainError;
    }
  | { status: "concurrent_update" };

function cancelRefusal(status: JobStatus): DomainError {
  if (status === "APPROVED") {
    return invalid(
      "job_not_cancelable",
      "Não é possível cancelar um job aprovado. Jobs aprovados são imutáveis para conformidade ISO 17025.",
    );
  }
  if (status === "CANCELED") {
    return invalid("job_not_cancelable", "Job já foi cancelado");
  }
  return invalid(
    "job_not_cancelable",
    `Não é possível cancelar um job com status ${status}.`,
  );
}

export async function cancelJob(
  { o, tx }: Pick<OrgContext, "o" | "tx">,
  command: CancelJobCommand,
): Promise<CancelJobResult> {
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

  if (!isCancelableJobStatus(existing.status)) {
    return {
      status: "illegal_transition",
      currentStatus: existing.status,
      error: cancelRefusal(existing.status),
    };
  }
  if (command.expectedStatus && command.expectedStatus !== existing.status) {
    return { status: "concurrent_update" };
  }

  const canceledStatus = requireTargetOf(existing.status, "cancel");
  const visitRemoval =
    command.removedFromVisitId === undefined
      ? {}
      : { removedFromVisitId: command.removedFromVisitId };
  const [updated] = await tx
    .update(calibrationJob)
    .set({ status: canceledStatus })
    .where(
      and(
        eq(calibrationJob.id, existing.id),
        eq(calibrationJob.organizationId, organizationId),
        eq(calibrationJob.status, existing.status),
      ),
    )
    .returning();
  if (!updated) return { status: "concurrent_update" };

  await appendJobEvent(tx, {
    action: "cancel",
    organizationId,
    jobId: existing.id,
    actor: { kind: "user", userId: actor.userId },
    changes: {
      ...jobActorAuditFields(actor),
      status: { old: existing.status, new: canceledStatus },
      ...visitRemoval,
    },
    ipAddress: actor.ipAddress ?? null,
    reason: command.reason,
  });

  if (existing.supersedesId !== null) {
    await appendJobEvent(tx, {
      action: "amendment_canceled",
      organizationId,
      jobId: existing.supersedesId,
      actor: { kind: "user", userId: actor.userId },
      changes: {
        ...jobActorAuditFields(actor),
        amendedJobId: existing.id,
        amendedJobCode: existing.jobId,
        amendmentStatus: { old: existing.status, new: canceledStatus },
        ...visitRemoval,
      },
      ipAddress: actor.ipAddress ?? null,
      reason: command.reason,
    });
  }

  return { status: "ok", job: updated, previousStatus: existing.status };
}
