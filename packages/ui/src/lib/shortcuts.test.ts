// @vitest-environment jsdom

import { afterEach, describe, expect, it, vi } from "vitest";

import {
  configureShortcuts,
  createShortcutMatcher,
  getShortcutsSnapshot,
  groupShortcuts,
  isShortcutTypingTarget,
  registerShortcuts,
  shortcutAriaKeys,
  shortcutKeyTokens,
  type ShortcutDefinition,
  type ShortcutKeyEvent,
} from "./shortcuts";

function key(
  value: string,
  overrides: Partial<ShortcutKeyEvent> = {},
): ShortcutKeyEvent {
  return {
    key: value,
    metaKey: false,
    ctrlKey: false,
    altKey: false,
    shiftKey: false,
    repeat: false,
    isComposing: false,
    defaultPrevented: false,
    target: document.body,
    timeStamp: 0,
    ...overrides,
  };
}

const definitions: ShortcutDefinition[] = [
  {
    id: "go-work",
    binding: { keys: ["g", "m"] },
    label: "Meu trabalho",
    group: "Ir para",
    run: () => {},
  },
  {
    id: "create",
    binding: { keys: ["c"] },
    label: "Criar",
    group: "Geral",
    run: () => {},
  },
  {
    id: "help",
    binding: { keys: ["?"] },
    label: "Atalhos",
    group: "Geral",
    run: () => {},
  },
  {
    id: "search",
    binding: { keys: ["k"], mod: true },
    label: "Buscar",
    group: "Geral",
    anywhere: true,
    run: () => {},
  },
  { id: "esc", binding: { keys: ["Escape"] }, label: "Fechar", group: "Geral" },
];

function matcher(singleKeys = true) {
  const entries = definitions.map((definition, token) => ({
    ...definition,
    token,
  }));
  return createShortcutMatcher({
    entries: () => entries,
    singleKeysEnabled: () => singleKeys,
  });
}

describe("createShortcutMatcher", () => {
  it("matches a single key and a modifier shortcut", () => {
    const read = matcher();
    expect(read.match(key("c"))?.id).toBe("create");
    expect(read.match(key("k", { ctrlKey: true }))?.id).toBe("search");
    expect(read.match(key("k", { metaKey: true }))?.id).toBe("search");
  });

  it("reads a G chord within the timeout and ignores it after", () => {
    const read = matcher();
    expect(read.match(key("g", { timeStamp: 0 }))).toBeNull();
    expect(read.match(key("m", { timeStamp: 400 }))?.id).toBe("go-work");
    expect(read.match(key("g", { timeStamp: 1000 }))).toBeNull();
    expect(read.match(key("c", { timeStamp: 1000 + 1600 }))?.id).toBe("create");
  });

  it("never fires a single key while the user types in a field", () => {
    const read = matcher();
    const input = document.createElement("input");
    document.body.append(input);
    expect(read.match(key("c", { target: input }))).toBeNull();
    expect(read.match(key("k", { ctrlKey: true, target: input }))?.id).toBe(
      "search",
    );
    input.remove();
  });

  it("never fires inside a combobox, a menu or a dialog", () => {
    const read = matcher();
    for (const role of ["combobox", "menu", "dialog", "listbox", "grid"]) {
      const owner = document.createElement("div");
      owner.setAttribute("role", role);
      const button = document.createElement("button");
      owner.append(button);
      document.body.append(owner);
      expect(read.match(key("c", { target: button }))).toBeNull();
      owner.remove();
    }
  });

  it("ignores AltGr (Ctrl+Alt) and Alt", () => {
    const read = matcher();
    expect(read.match(key("k", { ctrlKey: true, altKey: true }))).toBeNull();
    expect(read.match(key("c", { altKey: true }))).toBeNull();
  });

  it("ignores a shifted letter but accepts the shifted punctuation of `?`", () => {
    const read = matcher();
    expect(read.match(key("C", { shiftKey: true }))).toBeNull();
    expect(read.match(key("?", { shiftKey: true }))?.id).toBe("help");
  });

  it("turns single keys off with the preference, not the modifier ones", () => {
    const read = matcher(false);
    expect(read.match(key("c"))).toBeNull();
    expect(read.match(key("k", { ctrlKey: true }))?.id).toBe("search");
  });

  it("keeps Escape when single-key shortcuts are off", () => {
    const entries = [
      {
        id: "clear",
        binding: { keys: ["Escape"] },
        label: "Limpar",
        group: "Lista",
        run: () => {},
        token: 1,
      },
    ];
    const read = createShortcutMatcher({
      entries: () => entries,
      singleKeysEnabled: () => false,
    });
    expect(read.match(key("Escape"))?.id).toBe("clear");
  });

  it("never matches a display-only entry", () => {
    expect(matcher().match(key("Escape"))).toBeNull();
  });

  it("ignores repeats, compositions and handled events", () => {
    const read = matcher();
    expect(read.match(key("c", { repeat: true }))).toBeNull();
    expect(read.match(key("c", { isComposing: true }))).toBeNull();
    expect(read.match(key("c", { defaultPrevented: true }))).toBeNull();
  });
});

describe("isShortcutTypingTarget", () => {
  it("treats a checkbox outside widgets as not typing", () => {
    const checkbox = document.createElement("input");
    checkbox.type = "checkbox";
    document.body.append(checkbox);
    expect(isShortcutTypingTarget(checkbox)).toBe(false);
    checkbox.remove();
  });

  it("treats contenteditable as typing", () => {
    const editable = document.createElement("div");
    editable.setAttribute("contenteditable", "true");
    document.body.append(editable);
    expect(isShortcutTypingTarget(editable)).toBe(true);
    editable.remove();
  });
});

describe("registry", () => {
  afterEach(() => configureShortcuts({ singleKeysEnabled: () => true }));

  it("runs the latest registration and prevents the default", () => {
    const first = vi.fn();
    const second = vi.fn();
    const offFirst = registerShortcuts([
      { id: "a", binding: { keys: ["x"] }, label: "A", group: "G", run: first },
    ]);
    const offSecond = registerShortcuts([
      {
        id: "b",
        binding: { keys: ["x"] },
        label: "B",
        group: "G",
        run: second,
      },
    ]);
    const event = new KeyboardEvent("keydown", {
      key: "x",
      cancelable: true,
      bubbles: true,
    });
    document.body.dispatchEvent(event);
    expect(second).toHaveBeenCalledTimes(1);
    expect(first).not.toHaveBeenCalled();
    expect(event.defaultPrevented).toBe(true);
    offSecond();
    document.body.dispatchEvent(
      new KeyboardEvent("keydown", { key: "x", bubbles: true }),
    );
    offFirst();
    expect(getShortcutsSnapshot()).toEqual([]);
  });

  it("leaves the event alone when the shortcut declines it", () => {
    const off = registerShortcuts([
      {
        id: "a",
        binding: { keys: ["x"] },
        label: "A",
        group: "G",
        run: () => false,
      },
    ]);
    const event = new KeyboardEvent("keydown", {
      key: "x",
      cancelable: true,
      bubbles: true,
    });
    document.body.dispatchEvent(event);
    expect(event.defaultPrevented).toBe(false);
    off();
  });

  it("groups the snapshot, last registration of an id wins, hidden left out", () => {
    const off = registerShortcuts([
      { id: "a", binding: { keys: ["a"] }, label: "A", group: "G1", order: 2 },
      { id: "b", binding: { keys: ["b"] }, label: "B", group: "G1", order: 1 },
      { id: "c", binding: { keys: ["c"] }, label: "C", group: "G2" },
      {
        id: "h",
        binding: { keys: ["h"] },
        label: "H",
        group: "G2",
        hidden: true,
      },
      { id: "a", binding: { keys: ["z"] }, label: "A2", group: "G1", order: 2 },
    ]);
    const groups = groupShortcuts(getShortcutsSnapshot());
    expect(groups.map((group) => group.group)).toEqual(["G1", "G2"]);
    expect(groups[0]?.shortcuts.map((shortcut) => shortcut.label)).toEqual([
      "B",
      "A2",
    ]);
    expect(groups[1]?.shortcuts.map((shortcut) => shortcut.id)).toEqual(["c"]);
    off();
  });
});

describe("display", () => {
  it("draws chords as steps and the modifier per platform", () => {
    expect(shortcutKeyTokens({ keys: ["g", "m"] }, false)).toEqual([
      ["G"],
      ["M"],
    ]);
    expect(shortcutKeyTokens({ keys: ["k"], mod: true }, false)).toEqual([
      ["Ctrl", "K"],
    ]);
    expect(shortcutKeyTokens({ keys: ["k"], mod: true }, true)).toEqual([
      ["⌘", "K"],
    ]);
    expect(shortcutKeyTokens({ keys: ["Escape"] }, false)).toEqual([["Esc"]]);
  });

  it("names single keys for aria-keyshortcuts, not chords", () => {
    expect(shortcutAriaKeys({ keys: ["k"], mod: true }, false)).toBe(
      "Control+K",
    );
    expect(shortcutAriaKeys({ keys: ["["] }, false)).toBe("[");
    expect(shortcutAriaKeys({ keys: ["g", "m"] }, false)).toBeUndefined();
  });
});
