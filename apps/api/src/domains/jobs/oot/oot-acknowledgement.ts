import { systemDb } from "@calibra-facil/db";
import {
  nonConformance,
  ootNotification,
  organization,
} from "@calibra-facil/db/schema";
import { and, eq, inArray, isNull } from "drizzle-orm";
import { OOT_NOTIFICATION_MACHINE } from "@calibra-facil/schemas/machines";
import { SYSTEM_ACTOR, withOrg } from "../../../lib/org-context";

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
  ncId: number;
  ncNumber: string;
}): Promise<boolean> {
  return withOrg(notification.organizationId, SYSTEM_ACTOR, async (ctx) => {
    const [updated] = await ctx.o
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
    if (!updated) return false;
    await ctx.notify("OOT_NOTIFICATION_ACKNOWLEDGED", {
      notificationId: notification.id,
      ncId: notification.ncId,
      ncNumber: notification.ncNumber,
      organizationId: notification.organizationId,
    });
    return true;
  });
}
