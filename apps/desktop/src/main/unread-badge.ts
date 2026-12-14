export type UnreadBadgeEffect =
  | { kind: "none" }
  | { kind: "count"; count: number }
  | { kind: "overlay"; visible: true; description: string }
  | { kind: "overlay"; visible: false };

export function describeUnreadOverlay(count: number) {
  if (count === 1) return "1 notificação não lida";

  return `${count} notificações não lidas`;
}

export function resolveUnreadBadge(
  count: number,
  platform: NodeJS.Platform,
): UnreadBadgeEffect {
  const safeCount = Number.isFinite(count) ? Math.max(0, Math.trunc(count)) : 0;

  if (platform === "win32") {
    return safeCount > 0
      ? {
          kind: "overlay",
          visible: true,
          description: describeUnreadOverlay(safeCount),
        }
      : { kind: "overlay", visible: false };
  }

  if (platform === "darwin" || platform === "linux") {
    return { kind: "count", count: safeCount };
  }

  return { kind: "none" };
}
