import { t } from "@lingui/core/macro";
import { useEffectEvent, useSyncExternalStore } from "react";

import { useMountEffect } from "../hooks/use-mount-effect";

export type Shortcut = {
  key: string;
  mod?: boolean;
  shift?: boolean;
  alt?: boolean;
};

export function isEditableTarget(target: EventTarget | null): boolean {
  if (typeof HTMLElement === "undefined" || !(target instanceof HTMLElement))
    return false;
  if (target.isContentEditable) return true;
  const tag = target.tagName;
  if (tag === "TEXTAREA" || tag === "SELECT") return true;
  if (tag !== "INPUT") return false;
  const type = target.getAttribute("type") ?? "text";
  return ![
    "button",
    "checkbox",
    "radio",
    "submit",
    "reset",
    "range",
    "color",
    "file",
  ].includes(type);
}

export function hasCommandModifier(
  event: Pick<KeyboardEvent, "metaKey" | "ctrlKey" | "altKey">,
): boolean {
  return event.metaKey || event.ctrlKey || event.altKey;
}

export function matchesShortcut(
  event: Pick<
    KeyboardEvent,
    "key" | "metaKey" | "ctrlKey" | "shiftKey" | "altKey"
  >,
  shortcut: Shortcut,
): boolean {
  const mod = event.metaKey || event.ctrlKey;
  return (
    event.key.toLowerCase() === shortcut.key.toLowerCase() &&
    mod === (shortcut.mod ?? false) &&
    event.shiftKey === (shortcut.shift ?? false) &&
    event.altKey === (shortcut.alt ?? false)
  );
}

const KEY_GLYPH: Record<string, string> = {
  enter: "↵",
  escape: "Esc",
  backspace: "⌫",
  delete: "Del",
  arrowup: "↑",
  arrowdown: "↓",
  arrowleft: "←",
  arrowright: "→",
};

export function shortcutTokens(shortcut: Shortcut, mac: boolean): string[] {
  const tokens: string[] = [];
  if (shortcut.mod) tokens.push(mac ? "⌘" : "Ctrl");
  if (shortcut.alt) tokens.push(mac ? "⌥" : "Alt");
  if (shortcut.shift) tokens.push("⇧");
  const glyph =
    shortcut.key === " " ? t`Espaço` : KEY_GLYPH[shortcut.key.toLowerCase()];
  tokens.push(
    glyph ??
      (shortcut.key.length === 1 ? shortcut.key.toUpperCase() : shortcut.key),
  );
  return tokens;
}

function subscribeNever(): () => void {
  return () => {};
}

function readIsMac(): boolean {
  return /mac|iphone|ipad/i.test(navigator.userAgent);
}

export function useIsMacPlatform(): boolean {
  return useSyncExternalStore(subscribeNever, readIsMac, () => false);
}

export function useWindowKeydown(
  handler: (event: KeyboardEvent) => void,
): void {
  const onKeyDown = useEffectEvent(handler);
  useMountEffect(() => {
    const listener = (event: KeyboardEvent) => onKeyDown(event);
    window.addEventListener("keydown", listener);
    return () => window.removeEventListener("keydown", listener);
  });
}
