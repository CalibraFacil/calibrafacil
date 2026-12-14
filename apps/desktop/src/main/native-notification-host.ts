import { app, nativeImage, Notification, type BrowserWindow } from "electron";
import type { DeepLinkInbox } from "./deep-link-inbox";
import type { NativeNotificationRequest } from "./native-notifications";
import { resolveUnreadBadge } from "./unread-badge";

type NativeNotificationHostDeps = {
  currentWindow(): BrowserWindow | null;
  focusWindow(): void;
  deepLinks: Pick<DeepLinkInbox, "deliver">;
  overlayIconPath: string;
};

export class NativeNotificationHost {
  constructor(private readonly deps: NativeNotificationHostDeps) {}

  applyUnreadBadge(unreadCount: number) {
    const effect = resolveUnreadBadge(unreadCount, process.platform);

    if (effect.kind === "count") {
      app.setBadgeCount(effect.count);
      return;
    }

    if (effect.kind === "overlay") {
      const window = this.deps.currentWindow();
      if (!window || window.isDestroyed()) return;

      if (!effect.visible) {
        window.setOverlayIcon(null, "");
        return;
      }

      const overlay = nativeImage.createFromPath(this.deps.overlayIconPath);
      if (overlay.isEmpty()) return;

      window.setOverlayIcon(overlay, effect.description);
    }
  }

  present(request: NativeNotificationRequest) {
    if (!Notification.isSupported()) return;

    const notification = new Notification({
      title: request.title,
      body: request.body,
    });

    notification.on("click", () => {
      this.deps.focusWindow();
      if (!request.actionPath) return;

      this.deps.deepLinks.deliver(request.actionPath);
    });

    notification.show();
  }
}
