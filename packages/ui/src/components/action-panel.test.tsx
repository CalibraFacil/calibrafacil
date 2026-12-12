// @vitest-environment jsdom

import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { ActionPanel, type ActionPanelAction } from "./action-panel";
import { matchesShortcut, shortcutTokens } from "./keyboard";

// cmdk measures items with ResizeObserver and scrolls the active one into view.
globalThis.ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
};
Element.prototype.scrollIntoView ??= function scrollIntoView() {};

function makeActions(overrides: Partial<Record<string, () => void>> = {}) {
  const calls = {
    download: vi.fn(overrides.download),
    label: vi.fn(),
    amend: vi.fn(),
    approve: vi.fn(),
  };
  const actions: ActionPanelAction[] = [
    {
      id: "amend",
      label: "Retificar",
      destructive: true,
      onSelect: calls.amend,
    },
    {
      id: "label",
      label: "Etiqueta",
      section: "Documentos",
      shortcut: { key: "e", mod: true },
      onSelect: calls.label,
    },
    {
      id: "approve",
      label: "Aprovar e assinar",
      disabledReason: "Você executou esta calibração",
      onSelect: calls.approve,
    },
    {
      id: "download",
      label: "Baixar PDF",
      onSelect: calls.download,
    },
  ];
  return { actions, calls };
}

async function openPanel() {
  fireEvent.click(screen.getByRole("button", { name: "Ações" }));
  return screen.findByRole("listbox");
}

describe("ActionPanel", () => {
  it("lists the primary action first, sections in order and destructive actions last", async () => {
    const { actions } = makeActions();
    render(<ActionPanel actions={actions} primaryId="download" />);
    await openPanel();

    const labels = screen
      .getAllByRole("option")
      .map((option) => option.textContent ?? "");
    expect(labels[0]).toContain("Baixar PDF");
    expect(labels[1]).toContain("Aprovar e assinar");
    expect(labels[2]).toContain("Etiqueta");
    expect(labels[3]).toContain("Retificar");
    expect(
      screen.getByRole("option", { name: /Retificar/ }).className,
    ).toContain("text-destructive-foreground");
  });

  it("Enter runs the primary action right away and closes the panel", async () => {
    const { actions, calls } = makeActions();
    render(<ActionPanel actions={actions} primaryId="download" />);
    await openPanel();

    fireEvent.keyDown(screen.getByRole("combobox"), { key: "Enter" });
    expect(calls.download).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(screen.queryByRole("listbox")).toBeNull());
  });

  it("an unavailable action stays listed with its reason and does nothing", async () => {
    const { actions, calls } = makeActions();
    render(<ActionPanel actions={actions} primaryId="download" />);
    await openPanel();

    const approve = screen.getByRole("option", { name: /Aprovar e assinar/ });
    expect(approve.textContent).toContain(
      "Indisponível: Você executou esta calibração",
    );
    fireEvent.click(approve);
    expect(calls.approve).not.toHaveBeenCalled();
    expect(screen.getByRole("listbox")).toBeTruthy();
  });

  it("filters by the search text", async () => {
    const { actions } = makeActions();
    render(<ActionPanel actions={actions} />);
    await openPanel();

    fireEvent.change(screen.getByRole("combobox"), {
      target: { value: "etiq" },
    });
    await waitFor(() =>
      expect(
        screen.getAllByRole("option").map((option) => option.textContent),
      ).toEqual([expect.stringContaining("Etiqueta")]),
    );
  });

  it("a modified shortcut runs its action while the panel is open; plain letters type", async () => {
    const { actions, calls } = makeActions();
    render(<ActionPanel actions={actions} />);
    await openPanel();

    fireEvent.keyDown(screen.getByRole("combobox"), { key: "e" });
    expect(calls.label).not.toHaveBeenCalled();
    fireEvent.keyDown(screen.getByRole("combobox"), {
      key: "e",
      ctrlKey: true,
    });
    expect(calls.label).toHaveBeenCalledTimes(1);
  });

  it("shows each shortcut and names it for screen readers", async () => {
    const { actions } = makeActions();
    render(<ActionPanel actions={actions} primaryId="download" />);
    await openPanel();

    expect(
      screen.getByRole("option", { name: /Etiqueta/ }).textContent,
    ).toContain("atalho Ctrl E");
    expect(
      screen.getByRole("option", { name: /Baixar PDF/ }).textContent,
    ).toContain("atalho ↵");
  });

  it("hideShortcuts draws no keyboard hint anywhere in the document, and the shortcut still runs", async () => {
    const { actions, calls } = makeActions();
    render(
      <ActionPanel actions={actions} hideShortcuts primaryId="download" />,
    );
    await openPanel();

    // The popup is portaled to body: look at the whole document, not a node.
    expect(document.querySelector("kbd")).toBeNull();
    expect(document.body.textContent).not.toContain("executar");
    expect(document.body.textContent).not.toContain("navegar");
    // Without the visible hint the screen-reader text stays.
    expect(
      screen.getByRole("option", { name: /Etiqueta/ }).textContent,
    ).toContain("atalho Ctrl E");

    fireEvent.keyDown(screen.getByRole("combobox"), {
      key: "e",
      ctrlKey: true,
    });
    expect(calls.label).toHaveBeenCalledTimes(1);
  });

  it("hotkey opens the panel; bindShortcuts runs actions while it is closed", () => {
    const { actions, calls } = makeActions();
    render(
      <ActionPanel
        actions={actions}
        bindShortcuts
        hotkey={{ key: "k", mod: true }}
      />,
    );

    fireEvent.keyDown(window, { key: "e", metaKey: true });
    expect(calls.label).toHaveBeenCalledTimes(1);

    fireEvent.keyDown(window, { key: "k", ctrlKey: true });
    expect(screen.getByRole("listbox")).toBeTruthy();
  });

  it("bindShortcuts never fires on a plain letter, even for a destructive action", () => {
    const run = vi.fn();
    const destroy = vi.fn();
    render(
      <ActionPanel
        actions={[
          {
            id: "run",
            label: "Executar",
            shortcut: { key: "r" },
            onSelect: run,
          },
          {
            id: "delete",
            label: "Excluir",
            destructive: true,
            shortcut: { key: "d" },
            onSelect: destroy,
          },
        ]}
        bindShortcuts
      />,
    );

    fireEvent.keyDown(document.body, { key: "r" });
    fireEvent.keyDown(document.body, { key: "d" });
    fireEvent.keyDown(document.body, { key: "d", shiftKey: true });
    expect(run).not.toHaveBeenCalled();
    expect(destroy).not.toHaveBeenCalled();
  });

  it("bindShortcuts skips a destructive action even with a modifier; the open panel still runs it", async () => {
    const destroy = vi.fn();
    render(
      <ActionPanel
        actions={[
          {
            id: "delete",
            label: "Excluir",
            destructive: true,
            shortcut: { key: "d", mod: true },
            onSelect: destroy,
          },
        ]}
        bindShortcuts
      />,
    );

    fireEvent.keyDown(window, { key: "d", ctrlKey: true });
    expect(destroy).not.toHaveBeenCalled();

    await openPanel();
    fireEvent.keyDown(screen.getByRole("combobox"), {
      key: "d",
      ctrlKey: true,
    });
    expect(destroy).toHaveBeenCalledTimes(1);
  });

  it("does not show a plain-letter shortcut it will not run", async () => {
    render(
      <ActionPanel
        actions={[
          {
            id: "run",
            label: "Executar",
            shortcut: { key: "r" },
            onSelect: vi.fn(),
          },
        ]}
      />,
    );
    await openPanel();
    expect(
      screen.getByRole("option", { name: /Executar/ }).textContent,
    ).not.toContain("atalho");
  });

  it("the default trigger is a named icon button", () => {
    render(<ActionPanel actions={[]} label="Ações do certificado" />);
    expect(
      screen.getByRole("button", { name: "Ações do certificado" }),
    ).toBeTruthy();
  });
});

describe("shortcut helpers", () => {
  it("match exactly, with ⌘ and Ctrl as the same `mod`", () => {
    const shortcut = { key: "e", mod: true };
    const base = {
      key: "E",
      metaKey: false,
      ctrlKey: false,
      shiftKey: false,
      altKey: false,
    };
    expect(matchesShortcut({ ...base, metaKey: true }, shortcut)).toBe(true);
    expect(matchesShortcut({ ...base, ctrlKey: true }, shortcut)).toBe(true);
    expect(matchesShortcut(base, shortcut)).toBe(false);
    expect(
      matchesShortcut({ ...base, ctrlKey: true, shiftKey: true }, shortcut),
    ).toBe(false);
  });

  it("render platform glyphs", () => {
    expect(shortcutTokens({ key: "e", mod: true, shift: true }, true)).toEqual([
      "⌘",
      "⇧",
      "E",
    ]);
    expect(shortcutTokens({ key: "Enter", alt: true }, false)).toEqual([
      "Alt",
      "↵",
    ]);
  });
});
