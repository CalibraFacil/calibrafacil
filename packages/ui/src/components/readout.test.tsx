// @vitest-environment jsdom

import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { STATUS_TONE } from "../lib/status-tone";
import { Quantity, Readout } from "./readout";

/** The visible statement: parts joined by " · " (the dots are decorative). */
function statement(root: Element | null | undefined): string {
  return [...(root?.querySelectorAll("[data-slot=readout-part]") ?? [])]
    .map((part) => part.textContent?.replace(/^·/, "") ?? "")
    .join(" · ");
}

describe("Readout", () => {
  it("shows value, unit, U, k and coverage probability as given (no re-formatting)", () => {
    render(
      <Readout
        label="Ponto 3 · 2,000 bar · prévia"
        uncertainty={{ value: "0,012", k: "2,00", coverage: "95 %" }}
        unit="bar"
        value="+0,005"
      />,
    );

    const group = screen.getByRole("group", {
      name: "Ponto 3 · 2,000 bar · prévia",
    });
    const valueEl = group.querySelector("[data-slot=readout-value]");
    // The text keeps the SI space ("+0,005 bar"); the unit is muted and, on
    // this display figure only, drawn at 0.75× (X2).
    expect(valueEl?.textContent).toBe("+0,005 bar");
    const unitEl = valueEl?.querySelector("[data-slot=quantity-unit]");
    expect(unitEl?.className).toContain("text-muted-foreground");
    expect(unitEl?.className).toContain("text-[0.75em]");
    expect(
      statement(group.querySelector("[data-slot=readout-uncertainty]")),
    ).toBe("U = 0,012 bar · k = 2,00 · 95 %");
  });

  it("states the decision with tone AND text, plus the rule and comparison", () => {
    render(
      <Readout
        decision={{
          tone: "ok",
          label: "Conforme",
          rule: "Aceitação simples · tolerância ±0,050 bar",
          detail: "|0,005| ≤ 0,050",
        }}
        label="Erro"
        unit="bar"
        value="+0,005"
      />,
    );

    const pill = screen.getByText("Conforme");
    expect(pill.getAttribute("data-tone")).toBe("ok");
    expect(pill.className).toContain(STATUS_TONE.ok.surface);
    expect(
      screen.getByText("Aceitação simples · tolerância ±0,050 bar"),
    ).toBeTruthy();
    expect(screen.getByText("|0,005| ≤ 0,050").className).toContain(
      "font-mono",
    );
  });

  it("collapses to one inline line at size sm", () => {
    render(
      <Readout
        decision={{ tone: "warning", label: "Indeterminado (zona de guarda)" }}
        label="Ponto 5"
        size="sm"
        uncertainty={{ value: "0,9", k: "2,00", coverage: "95 %" }}
        unit="rpm"
        value="+0,6"
      />,
    );

    const group = screen.getByRole("group", { name: "Ponto 5" });
    expect(statement(group)).toBe("+0,6 ± 0,9 rpm · k = 2,00 · 95 %");
    expect(group.textContent).toContain("Indeterminado (zona de guarda)");
  });

  it("keeps the value's own unit when U is relative", () => {
    render(
      <Readout
        label="Massa"
        size="sm"
        uncertainty={{ value: "0,3", unit: "%" }}
        unit="g"
        value="100,02"
      />,
    );
    expect(statement(screen.getByRole("group"))).toBe("100,02 g ± 0,3 %");
  });

  it("separates parts with decorative dots that a wrapped line never starts with", () => {
    render(
      <Readout
        label="Ponto 5"
        size="sm"
        uncertainty={{ value: "0,9", k: "2,00" }}
        unit="rpm"
        value="+0,6"
      />,
    );
    const parts = document.querySelectorAll("[data-slot=readout-part]");
    expect(parts).toHaveLength(2);
    for (const part of parts) {
      expect(part.className).toContain("whitespace-nowrap");
      expect(part.firstElementChild?.getAttribute("aria-hidden")).toBe("true");
    }
    // The row is shifted under a clip by one dot slot.
    expect(parts[0]?.parentElement?.className).toContain("-ms-[2ch]");
    expect(parts[0]?.parentElement?.parentElement?.className).toContain(
      "overflow-hidden",
    );
  });

  it("is a polite live region only when asked (a live bench preview)", () => {
    const { rerender } = render(<Readout label="Erro" value="+0,005" />);
    expect(screen.getByRole("group").getAttribute("aria-live")).toBeNull();

    rerender(<Readout label="Erro" live value="+0,005" />);
    expect(screen.getByRole("group").getAttribute("aria-live")).toBe("polite");
  });

  it("scales the hero number by size", () => {
    const { rerender, container } = render(
      <Readout label="Erro" size="lg" value="1" />,
    );
    const value = () =>
      container.querySelector("[data-slot=readout-value]")?.className ?? "";
    expect(value()).toContain("text-readout");
    expect(value()).toContain("tabular-nums");
    expect(value()).not.toContain("font-mono");
    rerender(<Readout label="Erro" size="md" value="1" />);
    expect(value()).toContain("text-2xl");
  });

  it("Quantity: the value in the foreground, the unit muted at the same size", () => {
    render(<Quantity value="22,4" unit="°C" />);
    const quantity = document.querySelector("[data-slot=quantity]");
    expect(quantity?.textContent).toBe("22,4 °C");
    expect(quantity?.className).toContain("text-foreground");
    expect(quantity?.className).toContain("tabular-nums");
    const unit = quantity?.querySelector("[data-slot=quantity-unit]");
    expect(unit?.className).toContain("text-muted-foreground");
    // Body-size text: a 0.75× unit would fall under 10 px (°C, %UR, hPa).
    expect(unit?.className).not.toContain("text-[0.75em]");
  });

  it("Quantity without a unit is the bare value", () => {
    render(<Quantity value="12" />);
    const quantity = document.querySelector("[data-slot=quantity]");
    expect(quantity?.textContent).toBe("12");
    expect(quantity?.querySelector("[data-slot=quantity-unit]")).toBeNull();
  });

  it("mutes the unit in the inline form too, keeping the statement text", () => {
    render(
      <Readout
        label="Erro"
        size="sm"
        uncertainty={{ value: "0,012", k: "2,00" }}
        unit="bar"
        value="+0,005"
      />,
    );
    const group = screen.getByRole("group", { name: "Erro" });
    expect(statement(group)).toBe("+0,005 ± 0,012 bar · k = 2,00");
    const unit = group.querySelector("[data-slot=quantity-unit]");
    expect(unit?.textContent).toBe(" bar");
    expect(unit?.className).toContain("text-muted-foreground");
    expect(unit?.className).not.toContain("text-[0.75em]");
  });
});
