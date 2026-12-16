import { db } from "@calibra-facil/db";
import { forOrg } from "@calibra-facil/db/for-org";
import { assetOotAuditLog, assetOotEvent } from "@calibra-facil/db/schema";
import { notify } from "@calibra-facil/notifications";
import {
  parseNotificationPayload,
  type AssetOotNotificationBackgroundJobMessage as AssetOotNotificationMessage,
  type NotificationBackgroundJobMessage as NotificationMessage,
} from "@calibra-facil/schemas";
import { and, eq } from "drizzle-orm";
import { log } from "./log";

export async function processNotification(
  message: NotificationMessage,
): Promise<void> {
  await notify(
    message.notificationType,
    parseNotificationPayload(message.notificationType, message.payload),
  );
}

export async function processAssetOotNotification(
  message: AssetOotNotificationMessage,
): Promise<void> {
  const lab = forOrg(db, message.organizationId);

  const state = await lab.transaction(async (tx) => {
    const [event] = await tx
      .select({ id: assetOotEvent.id, jobId: assetOotEvent.jobId })
      .from(assetOotEvent)
      .where(eq(assetOotEvent.id, message.eventId))
      .limit(1);
    if (!event) return null;

    const [notified] = await tx
      .select({ id: assetOotAuditLog.id })
      .from(assetOotAuditLog)
      .where(
        and(
          eq(assetOotAuditLog.eventId, event.id),
          eq(assetOotAuditLog.action, "notify"),
        ),
      )
      .limit(1);
    return { jobId: event.jobId, alreadyNotified: notified !== undefined };
  });

  if (!state) {
    log.warn(
      `[AssetOOT] Event ${message.eventId} no longer exists; its notification is dropped.`,
    );
    return;
  }
  if (state.alreadyNotified) return;

  await notify("ASSET_FOUND_OUT_OF_TOLERANCE", { jobId: state.jobId });

  await lab.transaction((tx) =>
    tx.insert(assetOotAuditLog).values({
      organizationId: message.organizationId,
      eventId: message.eventId,
      action: "notify",
      performedBy: message.userId,
    }),
  );
}
