import { getUserName, adminsAndOwners } from "./lookups";
import { recordPath } from "./record-paths";
import type { NotificationRecipes } from "./types";

export const ncRecipes = {
  async *NC_CREATED({
    ncId,
    ncNumber,
    ncType,
    description,
    organizationId,
    createdByUserId,
  }) {
    const creatorName = await getUserName(createdByUserId, "Um usuário");
    const typeLabel =
      ncType === "work"
        ? "trabalho"
        : ncType === "equipment"
          ? "equipamento"
          : ncType === "out_of_tolerance"
            ? "fora de tolerância"
            : "documentação";

    const recipients = await adminsAndOwners(organizationId);

    for (const recipientId of recipients) {
      if (recipientId === createdByUserId) continue;

      yield {
        recipientUserId: recipientId,
        organizationId,
        type: "NC_CREATED",
        priority: "HIGH",
        title: "Nova não conformidade registrada",
        message: `${creatorName} registrou a ${ncNumber} (${typeLabel}).`,
        relatedEntity: {
          entityType: "nc",
          entityId: ncId,
        },
        actionUrl: await recordPath(organizationId, "nc", ncId),
        emailContext: {
          type: "nc",
          data: {
            ncNumber,
            ncType,
            description,
            actorName: creatorName,
          },
        },
      };
    }
  },

  async *OOT_NOTIFICATION_ACKNOWLEDGED({
    notificationId,
    ncId,
    ncNumber,
    organizationId,
  }) {
    const recipients = await adminsAndOwners(organizationId);

    for (const recipientId of recipients) {
      yield {
        recipientUserId: recipientId,
        organizationId,
        type: "OOT_NOTIFICATION_ACKNOWLEDGED",
        priority: "MEDIUM",
        title: "Notificação de fora de tolerância confirmada pelo cliente",
        message: `O cliente confirmou o recebimento da notificação de fora de tolerância da ${ncNumber} (notificação #${notificationId}).`,
        relatedEntity: {
          entityType: "nc",
          entityId: ncId,
        },
        actionUrl: await recordPath(organizationId, "nc", ncId),
      };
    }
  },

  async *NC_ESCALATED_TO_CAPA({
    ncNumber,
    capaId,
    capaNumber,
    description,
    organizationId,
    escalatedByUserId,
  }) {
    const escalatorName = await getUserName(escalatedByUserId, "Um usuário");

    const recipients = await adminsAndOwners(organizationId);

    for (const recipientId of recipients) {
      if (recipientId === escalatedByUserId) continue;

      yield {
        recipientUserId: recipientId,
        organizationId,
        type: "NC_ESCALATED_TO_CAPA",
        priority: "HIGH",
        title: "NC escalada para CAPA",
        message: `${escalatorName} escalou a ${ncNumber} para ${capaNumber}.`,
        relatedEntity: {
          entityType: "capa",
          entityId: capaId,
        },
        actionUrl: await recordPath(organizationId, "capa", capaId),
        emailContext: {
          type: "nc",
          data: {
            ncNumber,
            description,
            capaNumber,
            actorName: escalatorName,
          },
        },
      };
    }
  },
} satisfies Partial<NotificationRecipes>;
