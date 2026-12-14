import { t } from "@lingui/core/macro";
import {
  Fragment,
  useEffectEvent,
  useSyncExternalStore,
  type ComponentProps,
  type ReactElement,
} from "react";

import { useMountEffect } from "../hooks/use-mount-effect";
import {
  configureShortcuts,
  findShortcut,
  getShortcutsSnapshot,
  groupShortcuts,
  registerShortcuts,
  shortcutAriaKeys,
  shortcutKeyTokens,
  shortcutSearchText,
  subscribeShortcuts,
  type RegisteredShortcut,
  type ShortcutBinding,
  type ShortcutDefinition,
} from "../lib/shortcuts";
import { cn } from "../lib/utils";
import { Kbd, KbdGroup } from "./kbd";
import { useIsMacPlatform } from "./keyboard";

export {
  configureShortcuts,
  groupShortcuts,
  registerShortcuts,
  shortcutAriaKeys,
  shortcutKeyTokens,
  shortcutSearchText,
  useIsMacPlatform,
};
export type { RegisteredShortcut, ShortcutBinding, ShortcutDefinition };

function signatureOf(shortcuts: readonly ShortcutDefinition[]): string {
  return shortcuts
    .map(
      (shortcut) =>
        `${shortcut.id}|${shortcut.binding.mod ? "mod+" : ""}${shortcut.binding.keys.join(" ")}|${shortcut.label}|${shortcut.group}|${shortcut.hidden ? 1 : 0}|${shortcut.anywhere ? 1 : 0}|${shortcut.run ? 1 : 0}|${shortcut.order ?? 0}`,
    )
    .join("\n");
}

function Registration({
  shortcuts,
}: {
  shortcuts: readonly ShortcutDefinition[];
}): null {
  const fire = useEffectEvent((id: string, event: KeyboardEvent) =>
    shortcuts.find((shortcut) => shortcut.id === id)?.run?.(event),
  );
  useMountEffect(() =>
    registerShortcuts(
      shortcuts.map((shortcut) =>
        shortcut.run
          ? { ...shortcut, run: (event) => fire(shortcut.id, event) }
          : shortcut,
      ),
    ),
  );
  return null;
}

export function KeyboardShortcuts({
  shortcuts,
}: {
  shortcuts: readonly ShortcutDefinition[];
}): ReactElement {
  return <Registration key={signatureOf(shortcuts)} shortcuts={shortcuts} />;
}

export function useRegisteredShortcuts(): readonly RegisteredShortcut[] {
  return useSyncExternalStore(
    subscribeShortcuts,
    getShortcutsSnapshot,
    getShortcutsSnapshot,
  );
}

export function useShortcutBinding(id: string): ShortcutBinding | undefined {
  useRegisteredShortcuts();
  return findShortcut(id)?.binding;
}

export function ShortcutKeys({
  binding,
  className,
  ...props
}: Omit<ComponentProps<"kbd">, "children"> & {
  binding: ShortcutBinding;
}): ReactElement {
  const mac = useIsMacPlatform();
  const steps = shortcutKeyTokens(binding, mac).map((tokens, index) => ({
    id: binding.keys.slice(0, index + 1).join(" "),
    tokens,
    first: index === 0,
  }));
  const then = t`então`;
  return (
    <KbdGroup
      className={cn("shrink-0 text-muted-foreground", className)}
      data-slot="shortcut-keys"
      {...props}
    >
      {steps.map(({ id, tokens, first }) => (
        <Fragment key={id}>
          {first ? null : (
            <span className="px-0.5 font-normal font-sans text-muted-foreground text-xs">
              {then}
            </span>
          )}
          {tokens.map((token) => (
            <Kbd key={token}>{token}</Kbd>
          ))}
        </Fragment>
      ))}
    </KbdGroup>
  );
}

export function ShortcutHint({
  id,
  className,
}: {
  id: string;
  className?: string;
}): ReactElement | null {
  const binding = useShortcutBinding(id);
  if (!binding) return null;
  return <ShortcutKeys aria-hidden binding={binding} className={className} />;
}

export function TooltipLabel({
  label,
  shortcutId,
  binding,
}: {
  label: string;
  shortcutId?: string;
  binding?: ShortcutBinding;
}): ReactElement {
  const registered = useShortcutBinding(shortcutId ?? "");
  const keys = binding ?? (shortcutId ? registered : undefined);
  return (
    <span className="flex items-center gap-2">
      <span>{label}</span>
      {keys ? <ShortcutKeys binding={keys} aria-hidden /> : null}
    </span>
  );
}
