// @vitest-environment jsdom

import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { PageHeader, PageTabs } from "./page-header";

// jsdom applies no Tailwind breakpoints, so these tests check behaviour only:
// what is reachable, what it calls and how it is exposed to assistive tech.
describe("PageHeader", () => {
  it("runs a secondary action from its button and offers it again in the overflow menu", async () => {
    const onExport = vi.fn();
    render(
      <PageHeader
        title="Calibrações"
        actions={[{ label: "Exportar", onClick: onExport }]}
        primaryAction={<button type="button">Nova calibração</button>}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: "Exportar" }));
    expect(onExport).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole("button", { name: "Mais ações" }));
    fireEvent.click(await screen.findByRole("menuitem", { name: "Exportar" }));
    expect(onExport).toHaveBeenCalledTimes(2);
    expect(
      screen.getByRole("button", { name: "Nova calibração" }),
    ).toBeTruthy();
  });

  it("puts menu-only actions in the overflow menu, not in the button row", async () => {
    const onArchive = vi.fn();
    render(
      <PageHeader
        title="Padrão"
        menuActions={[
          { label: "Arquivar", destructive: true, onClick: onArchive },
        ]}
      />,
    );

    expect(screen.queryByRole("button", { name: "Arquivar" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Mais ações" }));
    fireEvent.click(await screen.findByRole("menuitem", { name: "Arquivar" }));
    expect(onArchive).toHaveBeenCalledTimes(1);
  });

  it("renders the title as the page heading and every meta item once", () => {
    const { container } = render(
      <PageHeader
        title="Painel"
        meta={[
          { label: "3 atrasadas", tone: "critical" },
          { label: "12 em aberto" },
        ]}
      />,
    );

    expect(
      screen.getByRole("heading", { level: 1, name: "Painel" }),
    ).toBeTruthy();
    const items = container.querySelectorAll('[data-slot="page-meta-item"]');
    expect([...items].map((item) => item.textContent)).toEqual([
      "·3 atrasadas",
      "·12 em aberto",
    ]);
    // A block container, so a label may hold any phrasing or flow content.
    expect(container.querySelector('[data-slot="page-meta"]')?.tagName).toBe(
      "DIV",
    );
  });
});

describe("PageTabs", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("renders route tabs as links without a Base UI warning and marks the current one", () => {
    const consoleError = vi
      .spyOn(console, "error")
      .mockImplementation(() => {});
    render(
      <PageTabs
        value="historico"
        aria-label="Seções"
        items={[
          { value: "execucao", label: "Execução", render: <a href="/a" /> },
          {
            value: "historico",
            label: "Histórico",
            count: 12,
            render: <a href="/b" />,
          },
        ]}
      />,
    );

    expect(consoleError).not.toHaveBeenCalled();
    const current = screen.getByRole("tab", { name: /Histórico/ });
    expect(current.tagName).toBe("A");
    expect(current.getAttribute("aria-current")).toBe("page");
    expect(
      screen
        .getByRole("tab", { name: "Execução" })
        .getAttribute("aria-current"),
    ).toBeNull();
  });
});
