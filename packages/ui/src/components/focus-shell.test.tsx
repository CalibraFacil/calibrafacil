// @vitest-environment jsdom

import { fireEvent, render, screen } from "@testing-library/react";
import axe from "axe-core";
import { describe, expect, it, vi } from "vitest";

import { FocusShell, FocusStepRail } from "./focus-shell";

function Bench({
  onExit,
  disableEscape,
}: {
  onExit: () => void;
  disableEscape?: boolean;
}) {
  return (
    <FocusShell
      aside={<p>Prévia do resultado</p>}
      bottomBar={<button type="button">Enviar para revisão</button>}
      disableEscape={disableEscape}
      onExit={onExit}
      rail={
        <FocusStepRail
          steps={[
            { id: "prep", label: "Preparação", state: "done" },
            {
              id: "read",
              label: "Leituras · como encontrado",
              hint: "2 de 11 pontos completos",
              state: "current",
            },
            {
              id: "env",
              label: "Condições ambientais",
              hint: "Temperatura fora do limite",
              state: "blocked",
            },
          ]}
        />
      }
      status="Salvo 14:02:11"
      title="CAL-2026-0125"
    >
      <input aria-label="Leitura 2" />
    </FocusShell>
  );
}

describe("FocusShell", () => {
  it("lays out top bar, steps nav, main, result aside and the bottom bar as landmarks", () => {
    render(<Bench onExit={() => {}} />);

    expect(screen.getByRole("banner").textContent).toContain("CAL-2026-0125");
    expect(screen.getByRole("navigation", { name: "Etapas" })).toBeTruthy();
    expect(screen.getByRole("main")).toBeTruthy();
    expect(
      screen.getByRole("complementary", { name: "Resultado" }).textContent,
    ).toBe("Prévia do resultado");
    expect(screen.getByRole("region", { name: "Envio" }).textContent).toContain(
      "Enviar para revisão",
    );
  });

  it('landmark="region" renders a named section, not a second <main>', () => {
    render(
      <main>
        <FocusShell landmark="region" onExit={() => {}} title="CAL-2026-0125">
          <p>Conteúdo</p>
        </FocusShell>
      </main>,
    );

    expect(screen.getAllByRole("main")).toHaveLength(1);
    expect(screen.getByRole("region", { name: "Trabalho" }).textContent).toBe(
      "Conteúdo",
    );
  });

  it("keeps the status visible under sm, on its own row", () => {
    render(<Bench onExit={() => {}} />);

    const status = screen.getByText("Salvo 14:02:11");
    // Never `hidden`: a phone user needs the save / offline state.
    expect(status.className).not.toMatch(/(^|\s)hidden(\s|$)/);
    expect(status.className).toContain("max-sm:basis-full");
    expect(status.getAttribute("aria-live")).toBe("polite");
  });

  it("the exit button and Esc both leave", () => {
    const onExit = vi.fn();
    render(<Bench onExit={onExit} />);

    fireEvent.click(screen.getByRole("button", { name: /Sair/ }));
    fireEvent.keyDown(document.body, { key: "Escape" });
    expect(onExit).toHaveBeenCalledTimes(2);
  });

  it("Esc in a field cancels the edit instead of leaving", () => {
    const onExit = vi.fn();
    render(<Bench onExit={onExit} />);

    const cell = screen.getByRole("textbox", { name: "Leitura 2" });
    cell.focus();
    fireEvent.keyDown(cell, { key: "Escape" });
    expect(onExit).not.toHaveBeenCalled();
  });

  it("Esc that an open dialog consumes, or disableEscape, does not leave", () => {
    const onExit = vi.fn();
    const { rerender } = render(<Bench onExit={onExit} />);

    const dialog = document.createElement("div");
    dialog.setAttribute("role", "dialog");
    dialog.setAttribute("data-open", "");
    document.body.append(dialog);
    fireEvent.keyDown(document.body, { key: "Escape" });
    dialog.remove();
    expect(onExit).not.toHaveBeenCalled();

    rerender(<Bench disableEscape onExit={onExit} />);
    fireEvent.keyDown(document.body, { key: "Escape" });
    expect(onExit).not.toHaveBeenCalled();
  });

  it("step rail: numbered steps, the current one is aria-current=step, blocked reads its blocker", () => {
    const onSelect = vi.fn();
    render(
      <FocusStepRail
        onSelect={onSelect}
        steps={[
          { id: "a", label: "Preparação", state: "done" },
          { id: "b", label: "Leituras", state: "current" },
          {
            id: "c",
            label: "Envio",
            hint: "Faltam 2 pontos",
            state: "blocked",
          },
        ]}
      />,
    );

    const steps = screen.getAllByRole("button");
    expect(steps[0]?.textContent).toContain("concluída");
    expect(steps[1]?.getAttribute("aria-current")).toBe("step");
    expect(steps[2]?.textContent).toContain("bloqueada");
    expect(steps[2]?.textContent).toContain("Faltam 2 pontos");
    fireEvent.click(steps[2] ?? document.body);
    expect(onSelect).toHaveBeenCalledWith("c");
  });

  it("passes axe", async () => {
    const { container } = render(<Bench onExit={() => {}} />);
    const results = await axe.run(container, {
      runOnly: { type: "tag", values: ["wcag2a", "wcag2aa"] },
      rules: { "color-contrast": { enabled: false } },
    });
    expect(results.violations.map((violation) => violation.id)).toEqual([]);
  });
});
