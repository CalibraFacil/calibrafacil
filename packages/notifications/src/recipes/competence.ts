import { personnelCompetence } from "@calibra-facil/db/schema";
import { eq, and } from "drizzle-orm";
import { calendarDateKey } from "@calibra-facil/shared/calendar-date";
import { formatCalendarDate } from "@calibra-facil/shared/format";
import { inOrg } from "../lab-scope";
import {
  findUserName,
  getDaysRemaining,
  getLabTimeZone,
  adminsAndOwners,
} from "./lookups";
import { recordPath } from "./record-paths";
import type { NotificationRecipes } from "./types";

export const competenceRecipes = {
  async *COMPETENCE_EXPIRING({ competenceId, organizationId }) {
    const timeZone = await getLabTimeZone(organizationId);
    const [comp] = await inOrg(organizationId, (o) =>
      o
        .select({
          userId: personnelCompetence.userId,
          scopeDescription: personnelCompetence.scopeDescription,
          expiresAt: personnelCompetence.expiresAt,
          assetTypeId: personnelCompetence.assetTypeId,
        })
        .from(personnelCompetence)
        .where(
          and(
            eq(personnelCompetence.id, competenceId),
            eq(personnelCompetence.organizationId, organizationId),
          ),
        )
        .limit(1),
    );

    if (!comp?.expiresAt || !comp.userId) return;

    const techName = await findUserName(comp.userId);
    const daysRemaining = getDaysRemaining(comp.expiresAt, timeZone);
    const dueDate = formatCalendarDate(comp.expiresAt, "date", { timeZone });
    const dueDay = calendarDateKey(comp.expiresAt, timeZone);

    const recipients = await adminsAndOwners(organizationId);

    for (const recipientId of recipients) {
      yield {
        recipientUserId: recipientId,
        organizationId,
        type: "COMPETENCE_EXPIRING",
        priority: daysRemaining <= 7 ? "HIGH" : "MEDIUM",
        content: {
          key: "competence.expiring",
          technicianName: techName,
          scope: comp.scopeDescription,
          daysRemaining,
          dueDate: dueDay,
        },
        relatedEntity: {
          entityType: "competence",
          entityId: competenceId,
        },
        actionUrl: await recordPath(organizationId, "personnel", competenceId),
        emailContext: {
          type: "competence",
          data: {
            subjectName: techName ?? "Um técnico",
            scopeDescription: comp.scopeDescription,
            dueDate,
            daysRemaining,
          },
        },
      };
    }
  },

  async *COMPETENCE_EXPIRED({ competenceId, organizationId }) {
    const timeZone = await getLabTimeZone(organizationId);
    const [comp] = await inOrg(organizationId, (o) =>
      o
        .select({
          userId: personnelCompetence.userId,
          scopeDescription: personnelCompetence.scopeDescription,
          expiresAt: personnelCompetence.expiresAt,
        })
        .from(personnelCompetence)
        .where(
          and(
            eq(personnelCompetence.id, competenceId),
            eq(personnelCompetence.organizationId, organizationId),
          ),
        )
        .limit(1),
    );

    if (!comp?.userId) return;

    const techName = await findUserName(comp.userId);
    const dueDate = comp.expiresAt
      ? formatCalendarDate(comp.expiresAt, "date", { timeZone })
      : undefined;

    const recipients = await adminsAndOwners(organizationId);

    for (const recipientId of recipients) {
      yield {
        recipientUserId: recipientId,
        organizationId,
        type: "COMPETENCE_EXPIRED",
        priority: "HIGH",
        content: {
          key: "competence.expired",
          technicianName: techName,
          scope: comp.scopeDescription,
        },
        relatedEntity: {
          entityType: "competence",
          entityId: competenceId,
        },
        actionUrl: await recordPath(organizationId, "personnel", competenceId),
        emailContext: {
          type: "competence",
          data: {
            subjectName: techName ?? "Um técnico",
            scopeDescription: comp.scopeDescription,
            dueDate,
          },
        },
      };
    }
  },

  async *COMPETENCE_REQUESTED({
    competenceId,
    organizationId,
    requestedByUserId,
  }) {
    const [comp] = await inOrg(organizationId, (o) =>
      o
        .select({
          userId: personnelCompetence.userId,
          scopeDescription: personnelCompetence.scopeDescription,
        })
        .from(personnelCompetence)
        .where(
          and(
            eq(personnelCompetence.id, competenceId),
            eq(personnelCompetence.organizationId, organizationId),
          ),
        )
        .limit(1),
    );

    if (!comp?.userId) return;

    const requesterName = await findUserName(requestedByUserId);
    const techName = await findUserName(comp.userId);

    const recipients = await adminsAndOwners(organizationId);

    for (const recipientId of recipients) {
      if (recipientId === requestedByUserId) continue;

      yield {
        recipientUserId: recipientId,
        organizationId,
        type: "COMPETENCE_REQUESTED",
        priority: "MEDIUM",
        content: {
          key: "competence.requested",
          actorName: requesterName,
          technicianName: techName,
          scope: comp.scopeDescription,
        },
        relatedEntity: {
          entityType: "competence",
          entityId: competenceId,
        },
        actionUrl: await recordPath(organizationId, "personnel", competenceId),
        emailContext: {
          type: "competence",
          data: {
            subjectName: techName ?? "um técnico",
            scopeDescription: comp.scopeDescription,
            actorName: requesterName ?? "Um usuário",
          },
        },
      };
    }
  },

  async *COMPETENCE_APPROVED({
    competenceId,
    organizationId,
    approvedByUserId,
  }) {
    const [comp] = await inOrg(organizationId, (o) =>
      o
        .select({
          userId: personnelCompetence.userId,
          scopeDescription: personnelCompetence.scopeDescription,
        })
        .from(personnelCompetence)
        .where(
          and(
            eq(personnelCompetence.id, competenceId),
            eq(personnelCompetence.organizationId, organizationId),
          ),
        )
        .limit(1),
    );

    if (!comp?.userId) return;

    const approverName = await findUserName(approvedByUserId);
    const techName = await findUserName(comp.userId);

    if (comp.userId === approvedByUserId) return;

    yield {
      recipientUserId: comp.userId,
      organizationId,
      type: "COMPETENCE_APPROVED",
      priority: "MEDIUM",
      content: {
        key: "competence.approved",
        actorName: approverName,
        scope: comp.scopeDescription,
      },
      relatedEntity: {
        entityType: "competence",
        entityId: competenceId,
      },
      actionUrl: await recordPath(organizationId, "personnel", competenceId),
      emailContext: {
        type: "competence",
        data: {
          subjectName: techName ?? "Você",
          scopeDescription: comp.scopeDescription,
          actorName: approverName ?? "Um gestor",
        },
      },
    };
  },
} satisfies Partial<NotificationRecipes>;
