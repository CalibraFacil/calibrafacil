import { calibrationJob } from "@calibra-facil/db/schema";
import { eq } from "drizzle-orm";
import { OPEN_JOB_STATUSES } from "@calibra-facil/schemas";
import { isOneOf } from "@calibra-facil/shared/status-vocabulary";
import { calendarDateKey } from "@calibra-facil/shared/calendar-date";
import { inOrg, findJobLaboratory } from "../lab-scope";
import { getUserPreferences } from "../delivery";
import {
  getJobDetails,
  findUserName,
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

    const submitterName = await findUserName(submittedByUserId);

    const recipients = await adminsAndOwners(job.organizationId);

    for (const recipientId of recipients) {
      if (recipientId === submittedByUserId) continue;

      yield {
        recipientUserId: recipientId,
        organizationId: job.organizationId,
        type: "JOB_SUBMITTED_FOR_REVIEW",
        priority: "HIGH",
        content: {
          key: "job.submitted_for_review",
          actorName: submitterName,
          jobCode: job.jobIdentifier,
        },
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
            actorName: submitterName ?? "Um técnico",
          },
        },
      };
    }
  },

  async *JOB_APPROVED({ jobId, approvedByUserId }) {
    const job = await getJobDetails(jobId);
    if (!job) return;

    const approverName = await findUserName(approvedByUserId);

    const recipientId = job.technicianId ?? job.createdBy;

    if (recipientId === approvedByUserId) return;

    yield {
      recipientUserId: recipientId,
      organizationId: job.organizationId,
      type: "JOB_APPROVED",
      priority: "HIGH",
      content: {
        key: "job.approved",
        actorName: approverName,
        jobCode: job.jobIdentifier,
      },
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
          actorName: approverName ?? "Um gestor",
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
      content: { key: "job.certificate_issued", jobCode: job.jobIdentifier },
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

    const rejectorName = await findUserName(rejectedByUserId);

    const recipientId = job.technicianId ?? job.createdBy;

    if (recipientId === rejectedByUserId) return;

    yield {
      recipientUserId: recipientId,
      organizationId: job.organizationId,
      type: "JOB_REJECTED",
      priority: "HIGH",
      content: {
        key: "job.rejected",
        actorName: rejectorName,
        jobCode: job.jobIdentifier,
        reason,
      },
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
          actorName: rejectorName ?? "Um gestor",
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

    const assignerName = isSelfAssignment
      ? null
      : await findUserName(assignedByUserId);

    yield {
      recipientUserId: technicianId,
      organizationId: job.organizationId,
      type: "JOB_ASSIGNED",
      priority: "MEDIUM",
      content: isSelfAssignment
        ? { key: "job.assigned_self", jobCode: job.jobIdentifier }
        : {
            key: "job.assigned",
            actorName: assignerName,
            jobCode: job.jobIdentifier,
          },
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
          actorName: isSelfAssignment ? "Você" : (assignerName ?? "Um gestor"),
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
    const dueDate = calendarDateKey(jobData.dueDate, timeZone);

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
        content: {
          key: "job.overdue",
          jobCode: jobData.jobIdentifier,
          daysOverdue,
          dueDate,
        },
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

  async *SIGNING_CERTIFICATE_LAPSED({ jobId, lapse }) {
    const job = await getJobDetails(jobId);
    if (!job) return;

    const recipients = await adminsAndOwners(job.organizationId);

    for (const recipientId of recipients) {
      yield {
        recipientUserId: recipientId,
        organizationId: job.organizationId,
        type: "SIGNING_CERTIFICATE_LAPSED",
        priority: "HIGH",
        content: {
          key: "job.signing_certificate_lapsed",
          jobCode: job.jobIdentifier,
          lapse: lapse.kind,
          expiredOn: lapse.expiredOn,
          icpBrasil: lapse.icpBrasil,
        },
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
