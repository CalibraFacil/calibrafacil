/**
 * Keyboard plumbing shared by the record and queue primitives (SplitView's
 * `useListNavigation`, ActionPanel shortcuts, FocusShell's Esc). Internal:
 * not a package subpath (the `./*` export maps `.tsx` files only).
 */

import { t } from "@lingui/core/macro";
import { useEffectEvent, useSyncExternalStore } from "react";

import { useMountEffect } from "../hooks/use-mount-effect";

/**
 * A keyboard shortcut. `mod` is ⌘ on macOS and Ctrl elsewhere. `key` is the
 * `KeyboardEvent.key` value, compared case-insensitively ("k", "Enter", "Delete").
 */
export type Shortcut = {
  key: string;
  mod?: boolean;
  shift?: boolean;
  alt?: boolean;
};

/** True when the event comes from a field where keys are text, not commands. */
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

/** True when any of ⌘ / Ctrl / Alt is held (a plain-letter command must not fire). */
export function hasCommandModifier(
  event: Pick<KeyboardEvent, "metaKey" | "ctrlKey" | "altKey">,
): boolean {
  return event.metaKey || event.ctrlKey || event.altKey;
}

/** Whether a keyboard event is exactly this shortcut (no extra modifiers). */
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

/**
 * The keys of a shortcut as display tokens: `["⌘", "⇧", "E"]` on macOS,
 * `["Ctrl", "⇧", "E"]` elsewhere.
 */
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

/** Whether the platform shows ⌘ (macOS/iOS). The server snapshot says no. */
export function useIsMacPlatform(): boolean {
  return useSyncExternalStore(subscribeNever, readIsMac, () => false);
}

/**
 * Listens for `keydown` on the window for the component's lifetime and always
 * calls the latest `handler` (no stale closure, no re-subscription). The one
 * effect is `useMountEffect`'s.
 */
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
