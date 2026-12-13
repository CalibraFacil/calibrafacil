import { t } from "@lingui/core/macro";
import { useNavigate } from "@tanstack/react-router";

import { formatDistanceToNow } from "date-fns";
import { dateFnsLocale } from "@calibra-facil/ui/date-fns-locale";

import { cn } from "@calibra-facil/ui/utils";
import { STATUS_TONE } from "@calibra-facil/ui/status-tone";
import { getNotificationTypeMeta, normalizeActionUrl } from "./lib";
import {
  useMarkNotificationsRead,
  type PortalNotificationItem,
} from "./queries";

/**
 * One feed row: tonal icon chip, title (unread = bold + dot), two-line
 * message, relative time. Clicking marks the row read and follows its deep
 * link (internal routes via the router, absolute URLs in a new tab).
 */
export function NotificationItem({
  notification,
  onNavigate,
}: {
  notification: PortalNotificationItem;
  onNavigate?: () => void;
}) {
  const navigate = useNavigate();
  const markRead = useMarkNotificationsRead();
  const meta = getNotificationTypeMeta(notification.type);
  const isUnread = notification.status === "UNREAD";
  const target = normalizeActionUrl(notification.actionUrl);

  function handleClick() {
    if (isUnread) {
      markRead.mutate([notification.id]);
    }
    if (!target) return;
    onNavigate?.();
    if (target.kind === "external") {
      window.open(target.href, "_blank", "noopener,noreferrer");
    } else {
      void navigate({ to: target.to });
    }
  }

  return (
    <button
      type="button"
      onClick={handleClick}
      className={cn(
        "flex w-full items-start gap-3 px-4 py-3 text-left outline-none transition-colors hover:bg-accent/48 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset",
        isUnread && "bg-primary/4",
      )}
    >
      <span
        className={cn(
          "mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-lg",
          STATUS_TONE[meta.tone].surface,
        )}
      >
        <meta.icon aria-hidden className="size-4" />
      </span>
      <span className="min-w-0 flex-1 space-y-0.5">
        <span className="flex items-center gap-2">
          <span
            className={cn(
              "truncate text-sm",
              isUnread ? "font-semibold" : "font-medium",
            )}
          >
            {notification.title}
          </span>
          {isUnread ? (
            <span className="bg-primary size-1.5 shrink-0 rounded-full">
              <span className="sr-only">{t`Não lida`}</span>
            </span>
          ) : null}
        </span>
        <span className="text-muted-foreground line-clamp-2 block text-xs">
          {notification.message}
        </span>
        <span className="text-muted-foreground block pt-0.5 text-xs">
          {formatDistanceToNow(new Date(notification.createdAt), {
            addSuffix: true,
            locale: dateFnsLocale(),
          })}
        </span>
      </span>
    </button>
  );
}
