import type { NotificationType } from "@calibra-facil/schemas";
import { sendNotification } from "./delivery";
import { NOTIFICATION_RECIPES, type NotificationPayloads } from "./recipes";

export {
  getLabEmailBrand,
  getRecipientsByRole,
  sendNotification,
  type NotificationResult,
  type SendNotificationOptions,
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
