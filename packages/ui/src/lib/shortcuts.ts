export type ShortcutBinding = {
  keys: readonly string[];
  mod?: boolean;
};

type ShortcutRunResult = boolean | void;

export type ShortcutDefinition = {
  id: string;
  binding: ShortcutBinding;
  label: string;
  group: string;
  run?: (event: KeyboardEvent) => ShortcutRunResult;
  anywhere?: boolean;
  hidden?: boolean;
  order?: number;
};

export type RegisteredShortcut = Omit<ShortcutDefinition, "run"> & {
  singleKey: boolean;
};

type Entry = ShortcutDefinition & { token: number };

const SHORTCUT_CHORD_TIMEOUT_MS = 1500;

const TEXT_ENTRY_SELECTOR =
  'input, textarea, select, [contenteditable=""], [contenteditable="true"]';

const KEY_OWNER_SELECTOR =
  '[role="dialog"], [role="alertdialog"], [role="menu"], [role="listbox"], [role="grid"], [role="combobox"]';

const NON_TEXT_INPUT_TYPES = new Set([
  "button",
  "checkbox",
  "radio",
  "submit",
  "reset",
  "range",
  "color",
  "file",
]);

export function isShortcutTypingTarget(target: EventTarget | null): boolean {
  if (typeof Element === "undefined" || !(target instanceof Element))
    return false;
  if (target instanceof HTMLElement && target.isContentEditable) return true;
  if (
    target instanceof HTMLInputElement &&
    NON_TEXT_INPUT_TYPES.has(target.type)
  ) {
    return target.closest(KEY_OWNER_SELECTOR) !== null;
  }
  return (
    target.closest(TEXT_ENTRY_SELECTOR) !== null ||
    target.closest(KEY_OWNER_SELECTOR) !== null
  );
}

function isSingleKeyBinding(binding: ShortcutBinding): boolean {
  return !binding.mod;
}

function normalizeKey(key: string): string {
  return key.length === 1 ? key.toLowerCase() : key;
}

function isLetter(key: string): boolean {
  return /^[a-z]$/i.test(key);
}

export type ShortcutKeyEvent = Pick<
  KeyboardEvent,
  | "key"
  | "metaKey"
  | "ctrlKey"
  | "altKey"
  | "shiftKey"
  | "repeat"
  | "isComposing"
  | "defaultPrevented"
  | "target"
  | "timeStamp"
>;

function lastMatch<T>(
  list: readonly T[],
  predicate: (item: T) => boolean,
): T | undefined {
  for (let index = list.length - 1; index >= 0; index -= 1) {
    const item = list[index];
    if (item !== undefined && predicate(item)) return item;
  }
  return undefined;
}

export type ShortcutMatcher = {
  match: (event: ShortcutKeyEvent) => Entry | null;
  reset: () => void;
};

export function createShortcutMatcher(options: {
  entries: () => readonly Entry[];
  singleKeysEnabled: () => boolean;
}): ShortcutMatcher {
  let pending: { key: string; since: number } | null = null;

  const keyMatches = (entryKey: string, event: ShortcutKeyEvent) => {
    const key = normalizeKey(event.key);
    if (normalizeKey(entryKey) !== key) return false;
    if (isLetter(key) && event.shiftKey) return false;
    return true;
  };

  return {
    reset() {
      pending = null;
    },
    match(event) {
      if (event.defaultPrevented || event.repeat || event.isComposing) {
        return null;
      }
      if (event.ctrlKey && event.altKey) {
        pending = null;
        return null;
      }
      const typing = isShortcutTypingTarget(event.target);
      const modifier = event.metaKey || event.ctrlKey;
      const entries = options.entries().filter((entry) => entry.run);

      if (modifier) {
        pending = null;
        if (event.altKey) return null;
        const found = lastMatch(
          entries,
          (entry) =>
            entry.binding.mod === true &&
            entry.binding.keys.length === 1 &&
            (entry.anywhere === true || !typing) &&
            keyMatches(entry.binding.keys[0] ?? "", event),
        );
        return found ?? null;
      }

      if (
        event.altKey ||
        typing ||
        (!options.singleKeysEnabled() && event.key !== "Escape")
      ) {
        pending = null;
        return null;
      }

      const singles = entries.filter((entry) => !entry.binding.mod);
      const armed =
        pending !== null &&
        event.timeStamp - pending.since <= SHORTCUT_CHORD_TIMEOUT_MS
          ? pending
          : null;
      pending = null;

      if (armed) {
        const chord = lastMatch(
          singles,
          (entry) =>
            entry.binding.keys.length === 2 &&
            normalizeKey(entry.binding.keys[0] ?? "") === armed.key &&
            keyMatches(entry.binding.keys[1] ?? "", event),
        );
        if (chord) return chord;
      }

      const key = normalizeKey(event.key);
      const startsChord = singles.some(
        (entry) =>
          entry.binding.keys.length === 2 &&
          normalizeKey(entry.binding.keys[0] ?? "") === key &&
          !(isLetter(key) && event.shiftKey),
      );
      if (startsChord) {
        pending = { key, since: event.timeStamp };
        return null;
      }

      const single = lastMatch(
        singles,
        (entry) =>
          entry.binding.keys.length === 1 &&
          keyMatches(entry.binding.keys[0] ?? "", event),
      );
      return single ?? null;
    },
  };
}

let entries: Entry[] = [];
let snapshot: readonly RegisteredShortcut[] = [];
let tokenSequence = 0;
const listeners = new Set<() => void>();
let singleKeysEnabled: () => boolean = () => true;
let detach: (() => void) | null = null;

const matcher = createShortcutMatcher({
  entries: () => entries,
  singleKeysEnabled: () => singleKeysEnabled(),
});

function publish() {
  snapshot = entries
    .filter((entry) => !entry.hidden)
    .map(({ run: _run, token: _token, ...rest }) => ({
      ...rest,
      singleKey: isSingleKeyBinding(rest.binding),
    }));
  for (const listener of listeners) listener();
}

function onKeyDown(event: KeyboardEvent) {
  const entry = matcher.match(event);
  if (!entry?.run) return;
  const handled = entry.run(event);
  if (handled === false) return;
  event.preventDefault();
}

function attach() {
  if (detach || typeof document === "undefined") return;
  document.addEventListener("keydown", onKeyDown);
  detach = () => document.removeEventListener("keydown", onKeyDown);
}

export function configureShortcuts(options: {
  singleKeysEnabled: () => boolean;
}): void {
  singleKeysEnabled = options.singleKeysEnabled;
  matcher.reset();
}

export function registerShortcuts(
  definitions: readonly ShortcutDefinition[],
): () => void {
  const added = definitions.map((definition) => {
    tokenSequence += 1;
    return { ...definition, token: tokenSequence };
  });
  entries = [...entries, ...added];
  attach();
  publish();
  return () => {
    const tokens = new Set(added.map((entry) => entry.token));
    entries = entries.filter((entry) => !tokens.has(entry.token));
    if (entries.length === 0 && detach) {
      detach();
      detach = null;
    }
    matcher.reset();
    publish();
  };
}

export function subscribeShortcuts(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function getShortcutsSnapshot(): readonly RegisteredShortcut[] {
  return snapshot;
}

export function findShortcut(id: string): RegisteredShortcut | undefined {
  for (let index = snapshot.length - 1; index >= 0; index -= 1) {
    const entry = snapshot[index];
    if (entry?.id === id) return entry;
  }
  return undefined;
}

export function groupShortcuts(
  shortcuts: readonly RegisteredShortcut[],
): Array<{ group: string; shortcuts: RegisteredShortcut[] }> {
  const seen = new Map<string, RegisteredShortcut>();
  for (const shortcut of shortcuts) seen.set(shortcut.id, shortcut);
  const groups = new Map<string, RegisteredShortcut[]>();
  for (const shortcut of seen.values()) {
    const list = groups.get(shortcut.group) ?? [];
    list.push(shortcut);
    groups.set(shortcut.group, list);
  }
  return [...groups.entries()].map(([group, list]) => ({
    group,
    shortcuts: byOrder(list),
  }));
}

function byOrder(list: readonly RegisteredShortcut[]): RegisteredShortcut[] {
  const ordered: RegisteredShortcut[] = [];
  for (const shortcut of list) {
    const at = ordered.findIndex(
      (placed) => (placed.order ?? 0) > (shortcut.order ?? 0),
    );
    if (at === -1) ordered.push(shortcut);
    else ordered.splice(at, 0, shortcut);
  }
  return ordered;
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

export function shortcutKeyTokens(
  binding: ShortcutBinding,
  mac: boolean,
): string[][] {
  return binding.keys.map((key, index) => {
    const tokens: string[] = [];
    if (binding.mod && index === 0) tokens.push(mac ? "⌘" : "Ctrl");
    const glyph = KEY_GLYPH[key.toLowerCase()];
    tokens.push(glyph ?? (key.length === 1 ? key.toUpperCase() : key));
    return tokens;
  });
}

export function shortcutAriaKeys(binding: ShortcutBinding, mac: boolean) {
  if (binding.keys.length !== 1) return undefined;
  const key = binding.keys[0] ?? "";
  const name = key.length === 1 ? key.toUpperCase() : key;
  return binding.mod ? `${mac ? "Meta" : "Control"}+${name}` : name;
}

export function shortcutSearchText(
  shortcut: Pick<RegisteredShortcut, "label" | "group" | "binding">,
): string {
  return [shortcut.label, shortcut.group, shortcut.binding.keys.join(" ")]
    .join(" ")
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase();
}
