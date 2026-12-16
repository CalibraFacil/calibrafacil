import { appendJobEvent } from "@calibra-facil/db/job-events";
import { calibrationJob, type JobStatus } from "@calibra-facil/db/schema";
import {
  requireTargetOf,
  targetOf,
} from "@calibra-facil/schemas/job-transitions";
import { and, eq } from "drizzle-orm";
import { invalid, type DomainError } from "../../../lib/domain-errors";
import { withOrg, type OrgContext } from "../../../lib/org-context";
import {
  jobActorAuditFields,
  loadScopedJob,
  type JobLifecycleActor,
  type JobRow,
  type UnitScope,
} from "./job-actor";

export type RetryRenderCommand = {
  actor: JobLifecycleActor;
  jobId: number;
  organizationId: string;
  unitScope: UnitScope | null;
};

export type RetryRenderResult =
  | { status: "ok"; job: JobRow; previousStatus: JobStatus }
  | { status: "not_found" }
  | {
      status: "illegal_transition";
      currentStatus: JobStatus;
      error: DomainError;
    }
  | { status: "concurrent_update" };

export function retryRender(
  command: RetryRenderCommand,
): Promise<RetryRenderResult> {
  return withOrg(
    command.organizationId,
    {
      userId: command.actor.userId,
      ipAddress: command.actor.ipAddress ?? null,
    },
    (ctx) => retryRenderIn(ctx, command),
  );
}

export async function retryRenderIn(
  ctx: OrgContext,
  command: RetryRenderCommand,
): Promise<RetryRenderResult> {
  const { actor } = command;
  const { o, org: organizationId } = ctx;

  const existing = await loadScopedJob(
    {
      jobId: command.jobId,
      organizationId,
      unitScope: command.unitScope,
    },
    o,
  );
  if (!existing) return { status: "not_found" };

  if (targetOf(existing.status, "retry_render") === null) {
    return {
      status: "illegal_transition",
      currentStatus: existing.status,
      error: invalid(
        "job_render_not_retryable",
        `Não é possível reemitir o certificado de um job com status ${existing.status}. O job deve estar em RENDER_FAILED.`,
      ),
    };
  }

  const renderingStatus = requireTargetOf(existing.status, "retry_render");
  const now = new Date();
  const [updated] = await o
    .update(calibrationJob)
    .set({
      status: renderingStatus,
      rejectedBy: null,
      rejectedAt: null,
      rejectionReason: null,
      updatedAt: now,
    })
    .where(
      and(
        eq(calibrationJob.id, existing.id),
        eq(calibrationJob.organizationId, organizationId),
        eq(calibrationJob.status, existing.status),
      ),
    )
    .returning();
  if (!updated) return { status: "concurrent_update" };

  await appendJobEvent(o, {
    action: "render_retried",
    organizationId,
    jobId: existing.id,
    actor: { kind: "user", userId: actor.userId },
    performedAt: now,
    changes: {
      ...jobActorAuditFields(actor),
      status: { old: existing.status, new: renderingStatus },
      previousError: existing.rejectionReason,
    },
    ipAddress: actor.ipAddress ?? null,
  });

  await ctx.emit({ jobId: existing.id, userId: actor.userId });
  return { status: "ok", job: updated, previousStatus: existing.status };
}
