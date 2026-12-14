import type { DesktopNotificationsPublish } from "@calibra-facil/contracts";
import {
  observeNotifications,
  type NativeNotificationRequest,
} from "./native-notifications";

type Scope = {
  organizationKey: string;
  announcedIds: ReadonlySet<number>;
  primed: boolean;
  highWaterMarkId: number | null;
};

export class NotificationAnnouncer {
  #scope: Scope | null = null;

  observe(
    published: DesktopNotificationsPublish,
    windowFocused: boolean,
  ): { unreadCount: number; deliver: NativeNotificationRequest[] } {
    if (
      this.#scope &&
      this.#scope.organizationKey !== published.organizationKey
    ) {
      this.#scope = null;
    }

    const scope = this.#scope ?? {
      organizationKey: published.organizationKey,
      announcedIds: new Set<number>(),
      primed: false,
      highWaterMarkId: published.highWaterMarkId,
    };

    const decision = observeNotifications({
      entries: published.entries,
      seen: scope.announcedIds,
      primed: scope.primed,
      highWaterMarkId: scope.highWaterMarkId,
      windowFocused,
    });

    this.#scope = {
      organizationKey: published.organizationKey,
      announcedIds: decision.seen,
      primed: true,
      highWaterMarkId: scope.highWaterMarkId,
    };

    return { unreadCount: published.unreadCount, deliver: decision.deliver };
  }
}
