// @vitest-environment jsdom

import { fireEvent, render, screen, within } from "@testing-library/react";
import axe from "axe-core";
import { describe, expect, it } from "vitest";

import { type Stage, StageTracker } from "./stage-tracker";

const JOB_STAGES: Stage[] = [
  { id: "DRAFT", label: "Rascunho", state: "done" },
  { id: "IN_PROGRESS", label: "Em execução", state: "done" },
  { id: "REVIEW", label: "Em revisão", state: "current" },
  { id: "GENERATING_PDF", label: "Emitindo", state: "todo" },
  { id: "APPROVED", label: "Aprovada", state: "todo" },
];

describe("StageTracker", () => {
  it("is a named group with an ordered list and the current stage as aria-current=step", () => {
    render(
      <StageTracker
        label="Etapas da calibração"
        next="Próximo: revisão técnica por um aprovador"
        stages={JOB_STAGES}
      />,
    );

    const group = screen.getByRole("group", { name: "Etapas da calibração" });
    const items = within(group).getAllByRole("listitem");
    expect(items).toHaveLength(5);
    expect(items[2]?.getAttribute("aria-current")).toBe("step");
    expect(
      items.filter((item) => item.hasAttribute("aria-current")),
    ).toHaveLength(1);
    expect(items[0]?.textContent).toContain("concluída");
    expect(items[3]?.textContent).toContain("pendente");
    expect(
      screen.getByText("Próximo: revisão técnica por um aprovador"),
    ).toBeTruthy();
  });

  it("makes a blocked stage focusable, reads its reason and shows it in a tooltip on focus", async () => {
    render(
      <StageTracker
        label="Etapas"
        stages={[
          { id: "a", label: "Preparação", state: "done" },
          {
            id: "b",
            label: "Leituras",
            state: "blocked",
            reason: "Padrão MP-2231 vencido",
          },
        ]}
      />,
    );

    const trigger = screen.getByRole("button", { name: /Leituras/ });
    expect(trigger.textContent).toContain("bloqueada: Padrão MP-2231 vencido");

    fireEvent.focus(trigger);
    expect(
      await screen.findByText("Padrão MP-2231 vencido", {
        selector:
          "[data-slot=tooltip-viewport] *, [data-slot=tooltip-viewport]",
      }),
    ).toBeTruthy();
  });

  it("compact: a segmented bar plus the current stage and its position", () => {
    render(
      <StageTracker label="Etapas" stages={JOB_STAGES} variant="compact" />,
    );

    const group = screen.getByRole("group", { name: "Etapas" });
    expect(group.textContent).toContain("Em revisão");
    expect(group.textContent).toContain("3/5");
    expect(group.textContent).toContain("etapa 3 de 5");
    const segments = group.querySelectorAll("ol > li");
    expect(
      [...segments].map((segment) => segment.getAttribute("data-state")),
    ).toEqual(["done", "done", "current", "todo", "todo"]);
  });

  it("compact: says 'Concluído' when every stage is done", () => {
    render(
      <StageTracker
        label="Etapas"
        stages={[
          { id: "a", label: "A", state: "done" },
          { id: "b", label: "B", state: "done" },
        ]}
        variant="compact"
      />,
    );
    expect(screen.getByRole("group").textContent).toContain("Concluído");
  });

  it("vertical: shows detail and blocked reason inline", () => {
    render(
      <StageTracker
        label="Andamento do pedido"
        stages={[
          { id: "r", label: "Recebido", state: "done" },
          {
            id: "q",
            label: "Orçamento",
            state: "current",
            detail: "Aguardando sua aprovação",
          },
          {
            id: "c",
            label: "Em calibração",
            state: "blocked",
            reason: "Falta o instrumento",
          },
        ]}
        variant="vertical"
      />,
    );

    expect(screen.getByText("Aguardando sua aprovação")).toBeTruthy();
    expect(screen.getByText("Falta o instrumento")).toBeTruthy();
    expect(
      screen.getAllByRole("listitem")[1]?.getAttribute("aria-current"),
    ).toBe("step");
  });

  it("list: one labelled row per stage, the next step right under the current one, nothing struck through", () => {
    const { container } = render(
      <StageTracker
        label="Etapas da calibração"
        next="Próximo: revisão técnica por um aprovador"
        stages={JOB_STAGES}
        variant="list"
      />,
    );

    const group = screen.getByRole("group", { name: "Etapas da calibração" });
    const items = within(group).getAllByRole("listitem");
    expect(items.map((item) => item.getAttribute("data-state"))).toEqual([
      "done",
      "done",
      "current",
      "todo",
      "todo",
    ]);
    const row = (index: number) => {
      const item = items[index];
      if (!item) throw new Error(`no row ${index}`);
      return item;
    };
    for (const [index, stage] of JOB_STAGES.entries()) {
      expect(within(row(index)).getByText(stage.label)).toBeTruthy();
    }
    expect(items[2]?.getAttribute("aria-current")).toBe("step");
    // The next step sits inside the current stage's row, not after the list.
    expect(
      within(row(2)).getByText("Próximo: revisão técnica por um aprovador"),
    ).toBeTruthy();
    expect(container.querySelector(".line-through")).toBeNull();
  });

  it("passes axe in every variant", async () => {
    const { container } = render(
      <>
        <StageTracker label="Horizontal" stages={JOB_STAGES} />
        <StageTracker label="Compacto" stages={JOB_STAGES} variant="compact" />
        <StageTracker label="Vertical" stages={JOB_STAGES} variant="vertical" />
        <StageTracker
          label="Lista"
          next="Próximo: revisão"
          stages={JOB_STAGES}
          variant="list"
        />
      </>,
    );
    const results = await axe.run(container, {
      runOnly: { type: "tag", values: ["wcag2a", "wcag2aa"] },
      rules: { "color-contrast": { enabled: false } },
    });
    expect(results.violations.map((violation) => violation.id)).toEqual([]);
  });
});
