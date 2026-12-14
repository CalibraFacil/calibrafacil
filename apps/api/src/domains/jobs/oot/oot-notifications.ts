import { formatCalendarDate } from "@calibra-facil/shared/format";
import { readLabTimeZone } from "../../../lib/lab-time-zone";
import {
  calibrationJob,
  customer,
  nonConformance,
  ootEmailOutbox,
  ootNotification,
  standardRecall,
  type NonConformanceTriggerSource,
} from "@calibra-facil/db/schema";
import { and, desc, eq, inArray, ne } from "drizzle-orm";
import type { OrgExecutor } from "@calibra-facil/db/for-org";
import { enqueueBackgroundJob } from "../../../lib/background-jobs";
import { createNonConformanceRecord } from "../../quality";
import type { OrgContext } from "../../../lib/org-context";

const OOT_NOTIFICATION_EVENT_KEY = "oot_notification";

export type FlagJobOutOfToleranceParams = {
  organizationId: string;
  actorUserId: string;
  jobId: number;
  description?: string;
  affectedScope?: string;
  notifyCustomer: boolean;
  triggerSource: NonConformanceTriggerSource;
};

export type FlagJobOutOfToleranceResult =
  | {
      ok: false;
      status: 404 | 409;
      code: "job_not_found" | "JOB_NOT_APPROVED" | "OOT_ALREADY_FLAGGED";
      message: string;
    }
  | {
      ok: true;
      nc: typeof nonConformance.$inferSelect;
      notification: typeof ootNotification.$inferSelect | null;
    };

type JobRow = {
  id: number;
  jobId: string;
  status: string;
  customerId: number;
  asFoundMargins: number[] | null;
};

function buildDefaultDescription(job: JobRow): string {
  const margins = job.asFoundMargins ?? [];
  const pointsTotal = margins.length;
  const pointsOut = margins.filter((margin) => margin < 0).length;
  const base = `Condição como encontrada (as found) fora da tolerância na calibração ${job.jobId}.`;
  if (pointsTotal === 0) return base;
  return `${base} ${pointsOut} de ${pointsTotal} ponto(s) com margem de conformidade negativa antes do ajuste.`;
}

async function createNotificationForNc(
  input: {
    nc: typeof nonConformance.$inferSelect;
    job: JobRow;
    organizationId: string;
    actorUserId: string;
    affectedScope?: string;
    recallId?: number | null;
  },
  ctx: OrgContext,
): Promise<typeof ootNotification.$inferSelect | null> {
  const [customerRow] = await ctx.o
    .select({ name: customer.name, email: customer.email })
    .from(customer)
    .where(
      and(
        eq(customer.id, input.job.customerId),
        eq(customer.labOrganizationId, input.organizationId),
      ),
    )
    .limit(1);

  const recipientEmail = customerRow?.email?.trim() || null;

  const insertRows = async (tx: Pick<OrgExecutor, "insert">) => {
    const [inserted] = await tx
      .insert(ootNotification)
      .values({
        organizationId: input.organizationId,
        ncId: input.nc.id,
        jobId: input.job.id,
        recallId: input.recallId ?? null,
        certificateNumber: input.job.jobId,
        recipientName: customerRow?.name ?? null,
        recipientEmail,
        affectedScope: input.affectedScope ?? null,
        status: "PENDING",
        approvedBy: input.actorUserId,
      })
      .onConflictDoNothing()
      .returning();

    if (!inserted) return null;

    if (recipientEmail) {
      await tx
        .insert(ootEmailOutbox)
        .values({
          organizationId: input.organizationId,
          notificationId: inserted.id,
          eventKey: OOT_NOTIFICATION_EVENT_KEY,
          payload: { notificationId: inserted.id, ncId: input.nc.id },
        })
        .onConflictDoNothing();
    }

    return inserted;
  };
  const notification = await ctx.o.transaction(insertRows);

  if (notification) {
    ctx.afterCommit(() =>
      enqueueBackgroundJob({
        type: "OOT_NOTIFICATION",
        notificationId: notification.id,
        userId: input.actorUserId,
      }),
    );
  }

  return notification;
}

export async function flagJobOutOfTolerance(
  params: FlagJobOutOfToleranceParams,
  ctx: OrgContext,
): Promise<FlagJobOutOfToleranceResult> {
  const [job] = await ctx.o
    .select({
      id: calibrationJob.id,
      jobId: calibrationJob.jobId,
      status: calibrationJob.status,
      customerId: calibrationJob.customerId,
      asFoundMargins: calibrationJob.asFoundMargins,
    })
    .from(calibrationJob)
    .where(
      and(
        eq(calibrationJob.id, params.jobId),
        eq(calibrationJob.organizationId, params.organizationId),
      ),
    )
    .limit(1);

  if (!job) {
    return {
      ok: false,
      status: 404,
      code: "job_not_found",
      message: "Calibração não encontrada",
    };
  }

  if (
    job.status !== "APPROVED" &&
    job.status !== "SUPERSEDED" &&
    job.status !== "GENERATING_PDF" &&
    job.status !== "RENDER_FAILED"
  ) {
    return {
      ok: false,
      status: 409,
      code: "JOB_NOT_APPROVED",
      message:
        "Apenas calibrações aprovadas podem ser sinalizadas como fora de tolerância",
    };
  }

  const [existing] = await ctx.o
    .select()
    .from(nonConformance)
    .where(
      and(
        eq(nonConformance.organizationId, params.organizationId),
        eq(nonConformance.jobId, job.id),
        eq(nonConformance.type, "out_of_tolerance"),
        ne(nonConformance.status, "resolved"),
      ),
    )
    .limit(1);

  if (existing) {
    if (!params.notifyCustomer) {
      return {
        ok: false,
        status: 409,
        code: "OOT_ALREADY_FLAGGED",
        message: `Esta calibração já possui a não conformidade ${existing.ncNumber} aberta por fora de tolerância`,
      };
    }

    const [existingNotification] = await ctx.o
      .select()
      .from(ootNotification)
      .where(eq(ootNotification.ncId, existing.id))
      .limit(1);

    if (existingNotification) {
      return {
        ok: false,
        status: 409,
        code: "OOT_ALREADY_FLAGGED",
        message: `Esta calibração já possui a não conformidade ${existing.ncNumber} aberta por fora de tolerância`,
      };
    }

    const notification = await createNotificationForNc(
      {
        nc: existing,
        job,
        organizationId: params.organizationId,
        actorUserId: params.actorUserId,
        affectedScope: params.affectedScope,
      },
      ctx,
    );
    return { ok: true, nc: existing, notification };
  }

  const description = params.description?.trim()
    ? params.description.trim()
    : buildDefaultDescription(job);
  const fullDescription = params.affectedScope?.trim()
    ? `${description}\n\nEscopo potencialmente afetado: ${params.affectedScope.trim()}`
    : description;

  const newNc = await createNonConformanceRecord(
    {
      type: "out_of_tolerance",
      description: fullDescription,
      detectedAt: new Date(),
      jobId: job.id,
      triggerSource: params.triggerSource,
      auditChanges: {
        initial: {
          type: "out_of_tolerance",
          triggerSource: params.triggerSource,
          jobId: job.id,
          notifyCustomer: params.notifyCustomer,
        },
      },
    },
    ctx,
  );

  const notification = params.notifyCustomer
    ? await createNotificationForNc(
        {
          nc: newNc,
          job,
          organizationId: params.organizationId,
          actorUserId: params.actorUserId,
          affectedScope: params.affectedScope,
        },
        ctx,
      )
    : null;

  return { ok: true, nc: newNc, notification };
}

export type RecallStandardIdentity = {
  id: number;
  name: string;
  serialNumber: string;
  certificateNumber: string;
  calibrationDate: Date;
};

type StandardRecallInput = {
  organizationId: string;
  actorUserId: string;
  standard: RecallStandardIdentity;
};

export async function ensureStandardRecall(
  input: StandardRecallInput,
  ctx: OrgContext,
): Promise<{ recall: typeof standardRecall.$inferSelect; created: boolean }> {
  const writer = ctx.o;
  const [existingDraft] = await writer
    .select()
    .from(standardRecall)
    .where(
      and(
        eq(standardRecall.organizationId, input.organizationId),
        eq(standardRecall.standardId, input.standard.id),
        eq(standardRecall.status, "DRAFT"),
      ),
    )
    .orderBy(desc(standardRecall.createdAt))
    .limit(1);
  if (existingDraft) return { recall: existingDraft, created: false };

  const timeZone = await readLabTimeZone(writer, input.organizationId);
  const nc = await createNonConformanceRecord(
    {
      type: "out_of_tolerance",
      description:
        `Padrão de referência ${input.standard.name} (nº de série ${input.standard.serialNumber}, ` +
        `certificado ${input.standard.certificateNumber}) encontrado fora de tolerância. ` +
        `Recall §7.10: avaliar os certificados emitidos com este padrão desde ${formatCalendarDate(
          input.standard.calibrationDate,
          "date",
          { timeZone },
        )} e notificar os clientes afetados.`,
      detectedAt: new Date(),
      triggerSource: "standard_recall",
      auditChanges: {
        initial: {
          type: "out_of_tolerance",
          triggerSource: "standard_recall",
          standardId: input.standard.id,
        },
      },
    },
    ctx,
  );

  const [recall] = await writer
    .insert(standardRecall)
    .values({
      organizationId: input.organizationId,
      standardId: input.standard.id,
      ncId: nc.id,
      status: "DRAFT",
      fromDate: input.standard.calibrationDate,
      createdBy: input.actorUserId,
    })
    .returning();
  if (!recall) {
    throw new Error("Falha ao criar o recall do padrão");
  }

  return { recall, created: true };
}

export type StandardRecallSendResult = {
  created: number;
  skipped: number;
};

export async function createStandardRecallNotifications(
  input: {
    recall: typeof standardRecall.$inferSelect;
    jobIds: number[];
    organizationId: string;
    actorUserId: string;
  },
  ctx: OrgContext,
): Promise<StandardRecallSendResult> {
  if (input.jobIds.length === 0) return { created: 0, skipped: 0 };

  const reader = ctx.o;
  const [nc] = await reader
    .select()
    .from(nonConformance)
    .where(eq(nonConformance.id, input.recall.ncId))
    .limit(1);
  if (!nc) {
    throw new Error("Não conformidade do recall não encontrada");
  }

  const jobs = await reader
    .select({
      id: calibrationJob.id,
      jobId: calibrationJob.jobId,
      status: calibrationJob.status,
      customerId: calibrationJob.customerId,
      asFoundMargins: calibrationJob.asFoundMargins,
    })
    .from(calibrationJob)
    .where(
      and(
        inArray(calibrationJob.id, input.jobIds),
        eq(calibrationJob.organizationId, input.organizationId),
      ),
    );

  const existingRows = await reader
    .select({ jobId: ootNotification.jobId })
    .from(ootNotification)
    .where(
      and(
        eq(ootNotification.recallId, input.recall.id),
        inArray(ootNotification.jobId, input.jobIds),
      ),
    );
  const alreadyNotified = new Set(existingRows.map((row) => row.jobId));

  let created = 0;
  let skipped = input.jobIds.length - jobs.length;
  for (const job of jobs) {
    if (alreadyNotified.has(job.id)) {
      skipped++;
      continue;
    }
    const notification = await createNotificationForNc(
      {
        nc,
        job,
        organizationId: input.organizationId,
        actorUserId: input.actorUserId,
        recallId: input.recall.id,
      },
      ctx,
    );
    if (notification) {
      created++;
    } else {
      skipped++;
    }
  }

  return { created, skipped };
}
