import { user, personnelCompetence } from "@calibra-facil/db/schema";
import { eq, and } from "drizzle-orm";
import { db } from "@calibra-facil/db";
import { formatCalendarDate } from "@calibra-facil/shared/format";
import { inOrg } from "../lab-scope";
import {
  getUserName,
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

    const techName = await getUserName(comp.userId, "Um técnico");
    const daysRemaining = getDaysRemaining(comp.expiresAt, timeZone);
    const dueDate = formatCalendarDate(comp.expiresAt, "date", { timeZone });

    const recipients = await adminsAndOwners(organizationId);

    for (const recipientId of recipients) {
      yield {
        recipientUserId: recipientId,
        organizationId,
        type: "COMPETENCE_EXPIRING",
        priority: daysRemaining <= 7 ? "HIGH" : "MEDIUM",
        title: "Competência vencendo",
        message: `A competência de ${techName} (${comp.scopeDescription}) vence em ${daysRemaining} dias (${dueDate}).`,
        relatedEntity: {
          entityType: "competence",
          entityId: competenceId,
        },
        actionUrl: await recordPath(organizationId, "personnel", competenceId),
        emailContext: {
          type: "competence",
          data: {
            subjectName: techName,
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

    const techName = await getUserName(comp.userId, "Um técnico");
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
        title: "Competência EXPIRADA",
        message: `A competência de ${techName} (${comp.scopeDescription}) expirou. Atribuições com este escopo estão bloqueadas.`,
        relatedEntity: {
          entityType: "competence",
          entityId: competenceId,
        },
        actionUrl: await recordPath(organizationId, "personnel", competenceId),
        emailContext: {
          type: "competence",
          data: {
            subjectName: techName,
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

    const [requester] = await db
      .select({ name: user.name })
      .from(user)
      .where(eq(user.id, requestedByUserId))
      .limit(1);

    const [technician] = await db
      .select({ name: user.name })
      .from(user)
      .where(eq(user.id, comp.userId))
      .limit(1);

    const requesterName = requester?.name ?? "Um usuário";
    const techName = technician?.name ?? "um técnico";

    const recipients = await adminsAndOwners(organizationId);

    for (const recipientId of recipients) {
      if (recipientId === requestedByUserId) continue;

      yield {
        recipientUserId: recipientId,
        organizationId,
        type: "COMPETENCE_REQUESTED",
        priority: "MEDIUM",
        title: "Nova solicitação de competência",
        message: `${requesterName} solicitou qualificação para ${techName}: ${comp.scopeDescription}.`,
        relatedEntity: {
          entityType: "competence",
          entityId: competenceId,
        },
        actionUrl: await recordPath(organizationId, "personnel", competenceId),
        emailContext: {
          type: "competence",
          data: {
            subjectName: techName,
            scopeDescription: comp.scopeDescription,
            actorName: requesterName,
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

    const approverName = await getUserName(approvedByUserId, "Um gestor");
    const techName = await getUserName(comp.userId, "Você");

    if (comp.userId === approvedByUserId) return;

    yield {
      recipientUserId: comp.userId,
      organizationId,
      type: "COMPETENCE_APPROVED",
      priority: "MEDIUM",
      title: "Competência aprovada",
      message: `${approverName} aprovou sua qualificação: ${comp.scopeDescription}.`,
      relatedEntity: {
        entityType: "competence",
        entityId: competenceId,
      },
      actionUrl: await recordPath(organizationId, "personnel", competenceId),
      emailContext: {
        type: "competence",
        data: {
          subjectName: techName,
          scopeDescription: comp.scopeDescription,
          actorName: approverName,
        },
      },
    };
  },
} satisfies Partial<NotificationRecipes>;
