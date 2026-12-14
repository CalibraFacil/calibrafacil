// @vitest-environment jsdom

import { STATUS_GLYPHS } from "@calibra-facil/shared/status-vocabulary";
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { StatusBadge, StatusLabel } from "./status-badge";
import { StatusGlyph } from "./status-glyph";

describe("StatusGlyph", () => {
  it("draws a distinct shape for every glyph, so no state is told by colour alone", () => {
    const shapes = new Set<string>();
    for (const glyph of STATUS_GLYPHS) {
      const { container, unmount } = render(
        <StatusGlyph glyph={glyph} tone="neutral" />,
      );
      shapes.add(container.querySelector("svg")?.innerHTML ?? "");
      unmount();
    }
    expect(shapes.size).toBe(STATUS_GLYPHS.length);
  });

  it("is hidden from assistive technology unless it stands alone with a label", () => {
    const { container, rerender } = render(
      <StatusGlyph glyph="review" tone="warning" />,
    );
    expect(container.querySelector("svg")?.getAttribute("aria-hidden")).toBe(
      "true",
    );
    rerender(<StatusGlyph glyph="review" tone="warning" label="Em revisão" />);
    expect(screen.getByRole("img", { name: "Em revisão" })).toBeTruthy();
  });

  it("paints the glyph with the tone's icon colour", () => {
    const { container } = render(<StatusGlyph glyph="done" tone="ok" />);
    expect(container.querySelector("svg")?.getAttribute("class")).toContain(
      "text-success",
    );
  });
});

describe("StatusBadge with a glyph", () => {
  it("leads with the glyph instead of the dot", () => {
    const { container } = render(
      <StatusBadge tone="critical" glyph="returned">
        Devolvida
      </StatusBadge>,
    );
    expect(container.querySelector('[data-glyph="returned"]')).toBeTruthy();
    expect(
      container.querySelector('[data-slot="status-badge-dot"]'),
    ).toBeNull();
  });

  it("renders the plain label as glyph and word, without the pill", () => {
    render(
      <StatusLabel tone="info" glyph="progress">
        Em execução
      </StatusLabel>,
    );
    const label = screen.getByText("Em execução");
    expect(label.getAttribute("data-slot")).toBe("status-label");
    expect(label.querySelector('[data-glyph="progress"]')).toBeTruthy();
  });
});
