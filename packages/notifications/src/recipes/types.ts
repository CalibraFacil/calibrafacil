import type {
  NotificationPayloads,
  NotificationType,
} from "@calibra-facil/schemas";
import type { SendNotificationOptions } from "../delivery";

type NotificationRecipe<T extends NotificationType> = (
  payload: NotificationPayloads[T],
) => AsyncGenerator<SendNotificationOptions & { type: T }, void, undefined>;

export type { NotificationPayloads };

export type NotificationRecipes = {
  [T in NotificationType]: NotificationRecipe<T>;
};
