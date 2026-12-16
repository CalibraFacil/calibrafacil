import { and, eq, inArray, lt, notExists, sql } from "drizzle-orm";
import {
  allowedFrom,
  requireTargetOf,
} from "@calibra-facil/schemas/job-transitions";
import { db, systemDb } from "./db.js";
import { forOrg } from "./for-org.js";
import { appendJobEvent, type RenderRejectionTrigger } from "./job-events.js";
import { appQueueJob, calibrationJob } from "./schema.js";
import type { DeadLetteredQueueJob } from "./queue.js";
import { log } from "./log";

const REASON_PREFIX = "Erro ao gerar certificado: ";

const RENDERING_STATUS = "GENERATING_PDF";

export type { RenderRejectionTrigger };

const RENDER_REJECTION_SOURCE = "queue-backstop";

const DEAD_LETTER_REASON =
  "o processo de geração foi interrompido de forma inesperada na última tentativa e a fila desistiu do trabalho. Envie o certificado para aprovação novamente.";

function stuckMinutes(stuckAfterMs: number): number {
  return Math.max(1, Math.round(stuckAfterMs / 60_000));
}

function stuckRenderReason(minutes: number): string {
  return `a geração não foi concluída em ${minutes} min e não há trabalho de geração pendente na fila. Envie o certificado para aprovação novamente.`;
}

function liveRenderRowFor(jobId: number) {
  return db
    .select({ one: sql`1` })
    .from(appQueueJob)
    .where(
      and(
        eq(appQueueJob.type, "CERTIFICATE"),
        inArray(appQueueJob.status, ["PENDING", "PROCESSING"]),
        sql`${appQueueJob.payload} ->> 'jobId' = ${String(jobId)}`,
      ),
    );
}

export async function rejectCertificateRender(params: {
  jobId: number;
  organizationId: string;
  rejectedBy: string;
  reason: string;
  trigger: RenderRejectionTrigger;
  stuckAfterMinutes?: number;
  queueJobId?: number;
  notUpdatedSince?: Date;
}): Promise<boolean> {
  const now = new Date();
  const renderingStatus = RENDERING_STATUS;
  const failedStatus = requireTargetOf(renderingStatus, "fail_render");

  return forOrg(db, params.organizationId).transaction(async (tx) => {
    const updated = await tx
      .update(calibrationJob)
      .set({
        status: failedStatus,
        rejectionReason: `${REASON_PREFIX}${params.reason}`,
        rejectedBy: params.rejectedBy,
        rejectedAt: now,
        updatedAt: now,
      })
      .where(
        and(
          eq(calibrationJob.id, params.jobId),
          eq(calibrationJob.organizationId, params.organizationId),
          inArray(calibrationJob.status, allowedFrom("fail_render")),
          params.notUpdatedSince
            ? lt(calibrationJob.updatedAt, params.notUpdatedSince)
            : undefined,
          notExists(liveRenderRowFor(params.jobId)),
        ),
      )
      .returning();

    if (updated.length === 0) return false;

    await appendJobEvent(tx, {
      action: "certificate_error",
      organizationId: params.organizationId,
      jobId: params.jobId,
      actor: {
        kind: "system",
        source: "queue-backstop",
        onBehalfOf: params.rejectedBy,
      },
      changes: {
        status: { old: renderingStatus, new: failedStatus },
        source: RENDER_REJECTION_SOURCE,
        reason: params.trigger,
        ...(params.stuckAfterMinutes === undefined
          ? {}
          : { stuckAfterMinutes: params.stuckAfterMinutes }),
        ...(params.queueJobId === undefined
          ? {}
          : { queueJobId: params.queueJobId }),
      },
      performedAt: now,
    });
    return true;
  });
}

type CertificateRenderPayload = { jobId: number; userId: string };

function readCertificateRenderPayload(
  job: DeadLetteredQueueJob,
): CertificateRenderPayload | null {
  if (job.type !== "CERTIFICATE") return null;
  const { jobId, userId, type } = job.payload;
  if (type !== undefined && type !== "CERTIFICATE") return null;
  if (typeof jobId !== "number" || !Number.isInteger(jobId)) return null;
  if (typeof userId !== "string" || userId.length === 0) return null;
  return { jobId, userId };
}

export async function rejectDeadLetteredCertificateRenders(
  deadLettered: readonly DeadLetteredQueueJob[],
): Promise<number> {
  let rejected = 0;

  for (const queueJob of deadLettered) {
    const payload = readCertificateRenderPayload(queueJob);
    if (!payload) continue;

    try {
      // oxlint-disable-next-line eslint/no-await-in-loop
      const [job] = await systemDb
        .select({ organizationId: calibrationJob.organizationId })
        .from(calibrationJob)
        .where(eq(calibrationJob.id, payload.jobId))
        .limit(1);
      if (!job) continue;

      // oxlint-disable-next-line eslint/no-await-in-loop
      const done = await rejectCertificateRender({
        jobId: payload.jobId,
        organizationId: job.organizationId,
        rejectedBy: payload.userId,
        reason: DEAD_LETTER_REASON,
        trigger: "dead-lettered",
        queueJobId: queueJob.id,
      });
      if (done) rejected += 1;
    } catch (error) {
      log.error(
        `[QueueDeadLetter] failed to reject certificate job ${payload.jobId} (queue row ${queueJob.id})`,
        { error },
      );
    }
  }

  return rejected;
}

const STUCK_RENDER_BATCH = 200;

function readRows(result: unknown): unknown[] {
  if (Array.isArray(result)) return result;
  if (result && typeof result === "object" && "rows" in result) {
    const { rows } = result;
    return Array.isArray(rows) ? rows : [];
  }
  return [];
}

type StuckRender = {
  id: number;
  organizationId: string;
  actor: string;
};

function toStuckRender(value: unknown): StuckRender | null {
  if (!value || typeof value !== "object") return null;
  const {
    id,
    organization_id: organizationId,
    actor,
  } = Object.fromEntries(Object.entries(value));
  if (
    typeof id !== "number" ||
    typeof organizationId !== "string" ||
    typeof actor !== "string"
  ) {
    return null;
  }
  return { id, organizationId, actor };
}

export async function rejectStuckCertificateRenders(
  stuckAfterMs: number,
): Promise<number> {
  const stuckBefore = new Date(Date.now() - stuckAfterMs);
  const minutes = stuckMinutes(stuckAfterMs);

  const candidates = await systemDb.execute(sql`
    select
      cj.id as id,
      cj.organization_id as organization_id,
      coalesce(cj.approved_by, cj.created_by) as actor
    from calibration_job cj
    where cj.status = 'GENERATING_PDF'
      and cj.updated_at < ${stuckBefore.toISOString()}::timestamp
      and not exists (
        select 1
        from app_queue_job q
        where q.type = 'CERTIFICATE'
          and q.status in ('PENDING', 'PROCESSING')
          and q.payload ->> 'jobId' = cj.id::text
      )
    order by cj.updated_at asc
    limit ${STUCK_RENDER_BATCH}
  `);

  let rejected = 0;
  for (const raw of readRows(candidates)) {
    const candidate = toStuckRender(raw);
    if (!candidate) continue;

    try {
      // oxlint-disable-next-line eslint/no-await-in-loop
      const done = await rejectCertificateRender({
        jobId: candidate.id,
        organizationId: candidate.organizationId,
        rejectedBy: candidate.actor,
        reason: stuckRenderReason(minutes),
        trigger: "stuck-render",
        stuckAfterMinutes: minutes,
        notUpdatedSince: stuckBefore,
      });
      if (done) rejected += 1;
    } catch (error) {
      log.error(
        `[QueueDeadLetter] failed to reject stuck certificate job ${candidate.id}`,
        { error },
      );
    }
  }

  return rejected;
}
