import { isUnsafeDeepLinkPath } from "./deep-link-path";

export type NotificationFeedEntry = {
  id: number;
  title: string;
  message: string;
  status: string;
  actionUrl?: string | null;
};

export type NativeNotificationRequest = {
  id: number;
  title: string;
  body: string;
  actionPath: string | null;
};

export type NativeNotificationDecision = {
  deliver: NativeNotificationRequest[];
  seen: ReadonlySet<number>;
};

export type ObserveNotificationsInput = {
  entries: readonly NotificationFeedEntry[];
  seen: ReadonlySet<number>;
  primed: boolean;
  highWaterMarkId?: number | null;
  windowFocused: boolean;
  maxSeen?: number;
};

const DEFAULT_MAX_SEEN = 500;

export function observeNotifications({
  entries,
  seen,
  primed,
  windowFocused,
  highWaterMarkId = null,
  maxSeen = DEFAULT_MAX_SEEN,
}: ObserveNotificationsInput): NativeNotificationDecision {
  const deliver: NativeNotificationRequest[] = [];

  for (const entry of entries) {
    if (seen.has(entry.id)) continue;
    if (!primed) continue;
    if (highWaterMarkId !== null && entry.id <= highWaterMarkId) continue;
    if (windowFocused) continue;
    if (entry.status !== "UNREAD") continue;

    deliver.push({
      id: entry.id,
      title: entry.title,
      body: entry.message,
      actionPath: normalizeActionPath(entry.actionUrl),
    });
  }

  return {
    deliver,
    seen: trimSeen(
      entries.map((entry) => entry.id),
      seen,
      maxSeen,
    ),
  };
}

function normalizeActionPath(actionUrl: string | null | undefined) {
  if (typeof actionUrl !== "string") return null;

  const trimmed = actionUrl.trim();
  if (!trimmed.startsWith("/")) return null;

  let decoded: string;
  try {
    decoded = decodeURIComponent(trimmed);
  } catch {
    return null;
  }

  return isUnsafeDeepLinkPath(decoded) ? null : trimmed;
}

function trimSeen(
  currentIds: readonly number[],
  previous: ReadonlySet<number>,
  maxSeen: number,
): ReadonlySet<number> {
  const retained = new Set(currentIds);

  for (const id of [...previous].reverse()) {
    if (retained.size >= maxSeen) break;
    retained.add(id);
  }

  return retained;
}
