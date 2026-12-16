// @vitest-environment jsdom

import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import { RecordTimeline } from "./record-timeline";
import { TwoLineCell } from "./table-cells";

afterEach(cleanup);

function spokenText(element: Element): string {
  const copy = element.cloneNode(true);
  if (!(copy instanceof Element)) return "";
  for (const hidden of copy.querySelectorAll('[aria-hidden="true"]')) {
    hidden.remove();
  }
  return copy.textContent ?? "";
}

describe("spoken separators", () => {
  it("keeps a pause between the timeline actor, the event and its time", () => {
    render(
      <RecordTimeline
        label="Atividade"
        entries={[
          {
            id: "e1",
            title: "Avaliação concluída",
            actor: "Ana Administradora",
            at: "2026-12-16T07:42:00Z",
            timeLabel: "16/12/2026, 04:42",
          },
        ]}
      />,
    );
    const row = screen.getByRole("listitem");
    expect(spokenText(row)).toContain(
      "Ana Administradora, Avaliação concluída, 16/12/2026",
    );
  });

  it("separates the two lines of a table cell", () => {
    render(
      <TwoLineCell
        primary="Balança Semi-analítica Ohaus PX623"
        secondary="FIR-BAL-020"
      />,
    );
    const cell = document.querySelector('[data-slot="two-line-cell"]');
    expect(cell && spokenText(cell)).toBe(
      "Balança Semi-analítica Ohaus PX623, FIR-BAL-020",
    );
  });
});
