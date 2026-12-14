// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { InboxIcon } from "lucide-react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { EmptyState } from "./empty";

afterEach(cleanup);

describe("EmptyState", () => {
  it("draws the formula: title, one sentence, primary with its keys, secondary", () => {
    const create = vi.fn();
    render(
      <EmptyState
        icon={InboxIcon}
        title="Nada por aqui"
        description="Novas notificações aparecem aqui."
        primaryAction={{
          label: "Criar",
          onClick: create,
          shortcut: { keys: ["c"] },
        }}
        secondaryAction={{ label: "Ver todas", onClick: () => {} }}
      />,
    );
    expect(screen.getByRole("heading", { name: "Nada por aqui" })).toBeTruthy();
    const primary = screen.getByRole("button", { name: "Criar" });
    expect(
      primary.querySelector("[data-slot=shortcut-keys]")?.textContent,
    ).toBe("C");
    fireEvent.click(primary);
    expect(create).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("button", { name: "Ver todas" })).toBeTruthy();
  });

  it("keeps free actions working and lets them win", () => {
    render(
      <EmptyState
        title="Vazio"
        actions={<button type="button">Livre</button>}
        primaryAction={{ label: "Ignorada" }}
      />,
    );
    expect(screen.getByRole("button", { name: "Livre" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Ignorada" })).toBeNull();
  });
});
