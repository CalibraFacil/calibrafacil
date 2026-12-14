// @vitest-environment jsdom

import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { ProgressRing, progressRingFraction } from "./progress-ring";

describe("progressRingFraction", () => {
  it("is done over total, clamped to 0..1", () => {
    expect(progressRingFraction(7, 12)).toBeCloseTo(7 / 12);
    expect(progressRingFraction(13, 12)).toBe(1);
    expect(progressRingFraction(-1, 12)).toBe(0);
  });

  it("is 0 when there is nothing to count", () => {
    expect(progressRingFraction(0, 0)).toBe(0);
    expect(progressRingFraction(3, Number.NaN)).toBe(0);
  });
});

describe("ProgressRing", () => {
  it("is decorative without a label", () => {
    const { container } = render(<ProgressRing value={0.5} />);
    const svg = container.querySelector("svg");
    expect(svg?.getAttribute("aria-hidden")).toBe("true");
    expect(svg?.getAttribute("role")).toBeNull();
  });

  it("names itself when given a label", () => {
    render(<ProgressRing value={0.25} label="3 de 12 concluídas" />);
    expect(
      screen.getByRole("img", { name: "3 de 12 concluídas" }),
    ).toBeTruthy();
  });

  it("draws an arc proportional to the value and none at zero", () => {
    const { container, rerender } = render(
      <ProgressRing value={0.5} size={20} strokeWidth={2} />,
    );
    const arc = container.querySelector("[data-slot=progress-ring-indicator]");
    const circumference = 2 * Math.PI * 9;
    expect(arc?.getAttribute("stroke-dasharray")).toBe(
      `${circumference * 0.5} ${circumference}`,
    );
    rerender(<ProgressRing value={0} />);
    expect(
      container.querySelector("[data-slot=progress-ring-indicator]"),
    ).toBeNull();
  });

  it("clamps out-of-range values", () => {
    const { container } = render(<ProgressRing value={4} />);
    expect(container.querySelector("svg")?.getAttribute("data-value")).toBe(
      "1",
    );
  });

  it("paints the tone through the status vocabulary", () => {
    const { container } = render(<ProgressRing value={1} tone="critical" />);
    expect(container.querySelector("svg")?.getAttribute("class")).toContain(
      "text-destructive",
    );
  });
});
