import { findUserName, adminsAndOwners } from "./lookups";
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
    const creatorName = await findUserName(createdByUserId);

    const recipients = await adminsAndOwners(organizationId);

    for (const recipientId of recipients) {
      if (recipientId === createdByUserId) continue;

      yield {
        recipientUserId: recipientId,
        organizationId,
        type: "NC_CREATED",
        priority: "HIGH",
        content: {
          key: "nc.created",
          actorName: creatorName,
          ncNumber,
          ncKind: ncType,
        },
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
            actorName: creatorName ?? "Um usuário",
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
        content: { key: "nc.oot_acknowledged", ncNumber, notificationId },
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
    const escalatorName = await findUserName(escalatedByUserId);

    const recipients = await adminsAndOwners(organizationId);

    for (const recipientId of recipients) {
      if (recipientId === escalatedByUserId) continue;

      yield {
        recipientUserId: recipientId,
        organizationId,
        type: "NC_ESCALATED_TO_CAPA",
        priority: "HIGH",
        content: {
          key: "nc.escalated_to_capa",
          actorName: escalatorName,
          ncNumber,
          capaNumber,
        },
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
            actorName: escalatorName ?? "Um usuário",
          },
        },
      };
    }
  },
} satisfies Partial<NotificationRecipes>;
