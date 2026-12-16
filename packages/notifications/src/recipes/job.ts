import { user, calibrationJob } from "@calibra-facil/db/schema";
import { eq } from "drizzle-orm";
import { db } from "@calibra-facil/db";
import { OPEN_JOB_STATUSES } from "@calibra-facil/schemas";
import { isOneOf } from "@calibra-facil/shared/status-vocabulary";
import { formatCalendarDate } from "@calibra-facil/shared/format";
import { inOrg, findJobLaboratory } from "../lab-scope";
import { getUserPreferences } from "../delivery";
import {
  getJobDetails,
  getUserName,
  getDaysRemaining,
  adminsAndOwners,
  getLabTimeZone,
} from "./lookups";
import { recordPath } from "./record-paths";
import type { NotificationRecipes } from "./types";

export const jobRecipes = {
  async *JOB_SUBMITTED_FOR_REVIEW({ jobId, submittedByUserId }) {
    const job = await getJobDetails(jobId);
    if (!job) return;

    const submitterName = await getUserName(submittedByUserId, "Um técnico");

    const recipients = await adminsAndOwners(job.organizationId);

    for (const recipientId of recipients) {
      if (recipientId === submittedByUserId) continue;

      yield {
        recipientUserId: recipientId,
        organizationId: job.organizationId,
        type: "JOB_SUBMITTED_FOR_REVIEW",
        priority: "HIGH",
        title: "Calibração aguardando revisão",
        message: `${submitterName} enviou a calibração ${job.jobIdentifier} para revisão.`,
        relatedEntity: {
          entityType: "job",
          entityId: jobId,
          jobId: job.jobIdentifier,
        },
        actionUrl: await recordPath(job.organizationId, "jobs", jobId),
        emailContext: {
          type: "job",
          data: {
            jobId: job.jobIdentifier,
            jobInternalId: jobId,
            actorName: submitterName,
          },
        },
      };
    }
  },

  async *JOB_APPROVED({ jobId, approvedByUserId }) {
    const job = await getJobDetails(jobId);
    if (!job) return;

    const approverName = await getUserName(approvedByUserId, "Um gestor");

    const recipientId = job.technicianId ?? job.createdBy;

    if (recipientId === approvedByUserId) return;

    yield {
      recipientUserId: recipientId,
      organizationId: job.organizationId,
      type: "JOB_APPROVED",
      priority: "HIGH",
      title: "Calibração aprovada",
      message: `${approverName} aprovou a calibração ${job.jobIdentifier}.`,
      relatedEntity: {
        entityType: "job",
        entityId: jobId,
        jobId: job.jobIdentifier,
      },
      actionUrl: await recordPath(job.organizationId, "jobs", jobId),
      emailContext: {
        type: "job",
        data: {
          jobId: job.jobIdentifier,
          jobInternalId: jobId,
          actorName: approverName,
        },
      },
    };
  },

  async *CERTIFICATE_ISSUED({ jobId }) {
    const job = await getJobDetails(jobId);
    if (!job) return;

    yield {
      recipientUserId: job.technicianId ?? job.createdBy,
      organizationId: job.organizationId,
      type: "CERTIFICATE_ISSUED",
      priority: "MEDIUM",
      title: "Certificado emitido",
      message: `O certificado da calibração ${job.jobIdentifier} foi emitido.`,
      relatedEntity: {
        entityType: "job",
        entityId: jobId,
        jobId: job.jobIdentifier,
      },
      actionUrl: await recordPath(job.organizationId, "jobs", jobId),
    };
  },

  async *JOB_REJECTED({ jobId, rejectedByUserId, reason }) {
    const job = await getJobDetails(jobId);
    if (!job) return;

    const rejectorName = await getUserName(rejectedByUserId, "Um gestor");

    const recipientId = job.technicianId ?? job.createdBy;

    if (recipientId === rejectedByUserId) return;

    yield {
      recipientUserId: recipientId,
      organizationId: job.organizationId,
      type: "JOB_REJECTED",
      priority: "HIGH",
      title: "Calibração rejeitada",
      message: `${rejectorName} rejeitou a calibração ${job.jobIdentifier}. Motivo: ${reason}`,
      relatedEntity: {
        entityType: "job",
        entityId: jobId,
        jobId: job.jobIdentifier,
      },
      actionUrl: await recordPath(job.organizationId, "jobs", jobId),
      emailContext: {
        type: "job",
        data: {
          jobId: job.jobIdentifier,
          jobInternalId: jobId,
          actorName: rejectorName,
          reason,
        },
      },
    };
  },

  async *JOB_ASSIGNED({ jobId, technicianId, assignedByUserId }) {
    const job = await getJobDetails(jobId);
    if (!job) return;

    const isSelfAssignment = technicianId === assignedByUserId;

    if (isSelfAssignment) {
      const { notifySelfActions } = await getUserPreferences(technicianId);
      if (!notifySelfActions) return;
    }

    const [assigner] = await db
      .select({ name: user.name })
      .from(user)
      .where(eq(user.id, assignedByUserId))
      .limit(1);

    const assignerName = isSelfAssignment
      ? "Você"
      : (assigner?.name ?? "Um gestor");

    yield {
      recipientUserId: technicianId,
      organizationId: job.organizationId,
      type: "JOB_ASSIGNED",
      priority: "MEDIUM",
      title: "Nova calibração atribuída",
      message: isSelfAssignment
        ? `Você atribuiu a calibração ${job.jobIdentifier} a si mesmo.`
        : `${assignerName} atribuiu a calibração ${job.jobIdentifier} a você.`,
      relatedEntity: {
        entityType: "job",
        entityId: jobId,
        jobId: job.jobIdentifier,
      },
      actionUrl: await recordPath(job.organizationId, "jobs", jobId),
      emailContext: {
        type: "job",
        data: {
          jobId: job.jobIdentifier,
          jobInternalId: jobId,
          actorName: assignerName,
        },
      },
    };
  },

  async *JOB_OVERDUE({ jobId }) {
    const laboratoryId = await findJobLaboratory(jobId);
    if (!laboratoryId) return;

    const [jobData] = await inOrg(laboratoryId, (o) =>
      o
        .select({
          jobIdentifier: calibrationJob.jobId,
          organizationId: calibrationJob.organizationId,
          technicianId: calibrationJob.technicianId,
          createdBy: calibrationJob.createdBy,
          dueDate: calibrationJob.dueDate,
          status: calibrationJob.status,
        })
        .from(calibrationJob)
        .where(eq(calibrationJob.id, jobId))
        .limit(1),
    );

    if (!jobData?.dueDate) return;

    if (!isOneOf(OPEN_JOB_STATUSES, jobData.status)) return;

    const timeZone = await getLabTimeZone(jobData.organizationId);
    const daysOverdue = Math.abs(getDaysRemaining(jobData.dueDate, timeZone));
    const dueDate = formatCalendarDate(jobData.dueDate, "date", { timeZone });

    const recipientIds = new Set<string>();

    if (jobData.technicianId) {
      recipientIds.add(jobData.technicianId);
    }
    recipientIds.add(jobData.createdBy);

    const admins = await adminsAndOwners(jobData.organizationId);
    admins.forEach((id) => recipientIds.add(id));

    for (const recipientId of recipientIds) {
      yield {
        recipientUserId: recipientId,
        organizationId: jobData.organizationId,
        type: "JOB_OVERDUE",
        priority: "HIGH",
        title: "Calibração atrasada",
        message: `A calibração ${jobData.jobIdentifier} está atrasada há ${daysOverdue} ${daysOverdue === 1 ? "dia" : "dias"} (vencimento: ${dueDate}).`,
        relatedEntity: {
          entityType: "job",
          entityId: jobId,
          jobId: jobData.jobIdentifier,
        },
        actionUrl: await recordPath(jobData.organizationId, "jobs", jobId),
        emailContext: {
          type: "job",
          data: {
            jobId: jobData.jobIdentifier,
            jobInternalId: jobId,
          },
        },
      };
    }
  },

  async *SIGNING_CERTIFICATE_LAPSED({ jobId, reason }) {
    const job = await getJobDetails(jobId);
    if (!job) return;

    const recipients = await adminsAndOwners(job.organizationId);

    for (const recipientId of recipients) {
      yield {
        recipientUserId: recipientId,
        organizationId: job.organizationId,
        type: "SIGNING_CERTIFICATE_LAPSED",
        priority: "HIGH",
        title: "Certificado não emitido: assinatura digital indisponível",
        message: `O certificado ${job.jobIdentifier} não foi emitido: ${reason}`,
        relatedEntity: {
          entityType: "job",
          entityId: jobId,
          jobId: job.jobIdentifier,
        },
        actionUrl: "/dashboard/settings/certificates",
      };
    }
  },
} satisfies Partial<NotificationRecipes>;
