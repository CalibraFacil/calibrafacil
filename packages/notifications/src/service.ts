import type { NotificationType } from "@calibra-facil/schemas";
import { sendNotification, type SendNotificationOptions } from "./delivery";
import { NOTIFICATION_RECIPES, type NotificationPayloads } from "./recipes";

export {
  deliverStagedNotifications,
  getLabEmailBrand,
  getRecipientsByRole,
  sendNotification,
  stageNotifications,
  type NotificationResult,
  type SendNotificationOptions,
  type StagedNotification,
} from "./delivery";
export {
  sendPortalDueDigests,
  type PortalDigestRunResult,
} from "./portal-digest";
export type { NotificationPayloads } from "./recipes";

export async function notify<T extends NotificationType>(
  type: T,
  payload: NotificationPayloads[T],
): Promise<void> {
  for await (const row of NOTIFICATION_RECIPES[type](payload)) {
    await sendNotification(row);
  }
}

export async function planNotifications<T extends NotificationType>(
  type: T,
  payload: NotificationPayloads[T],
): Promise<SendNotificationOptions[]> {
  const planned: SendNotificationOptions[] = [];
  for await (const row of NOTIFICATION_RECIPES[type](payload)) {
    planned.push(row);
  }
  return planned;
}
