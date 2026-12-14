import { systemDb } from "@calibra-facil/db";
import {
  nonConformance,
  ootNotification,
  organization,
} from "@calibra-facil/db/schema";
import { and, eq, inArray, isNull } from "drizzle-orm";
import { OOT_NOTIFICATION_MACHINE } from "@calibra-facil/schemas/machines";
import { orgDb } from "../../../lib/org-db";

export async function findOotNotificationByAckToken(token: string) {
  const [row] = await systemDb
    .select({
      id: ootNotification.id,
      ncId: ootNotification.ncId,
      organizationId: ootNotification.organizationId,
      certificateNumber: ootNotification.certificateNumber,
      acknowledgedAt: ootNotification.acknowledgedAt,
      ncNumber: nonConformance.ncNumber,
      labName: organization.name,
    })
    .from(ootNotification)
    .innerJoin(nonConformance, eq(ootNotification.ncId, nonConformance.id))
    .innerJoin(
      organization,
      eq(ootNotification.organizationId, organization.id),
    )
    .where(eq(ootNotification.ackToken, token))
    .limit(1);
  return row ?? null;
}

export async function stampOotAcknowledgementByLink(notification: {
  id: number;
  organizationId: string;
  token: string;
}): Promise<boolean> {
  return orgDb(notification.organizationId).transaction(async (o) => {
    const [updated] = await o
      .update(ootNotification)
      .set({
        status: "ACKNOWLEDGED",
        acknowledgedAt: new Date(),
        acknowledgedVia: "email_link",
      })
      .where(
        and(
          eq(ootNotification.ackToken, notification.token),
          eq(ootNotification.id, notification.id),
          isNull(ootNotification.acknowledgedAt),
          inArray(
            ootNotification.status,
            OOT_NOTIFICATION_MACHINE.allowedFrom("acknowledge"),
          ),
        ),
      )
      .returning({ id: ootNotification.id });
    return updated !== undefined;
  });
}
