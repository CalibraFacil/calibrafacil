// @vitest-environment jsdom

import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { SignalTile, StatStrip } from "./stat-strip";

describe("StatStrip", () => {
  it("lays three tiles of a four-column strip out as three cells on a card surface", () => {
    const { container } = render(
      <StatStrip columns={4} aria-label="Resumo">
        <SignalTile label="Atrasadas" value={3} tone="critical" />
        <SignalTile label="Vencem hoje" value={0} />
        <SignalTile
          label="Em revisão"
          value={7}
          tone="info"
          hint="aguardam aprovação técnica"
        />
      </StatStrip>,
    );

    expect(screen.getByLabelText("Resumo")).toBeTruthy();

    const grid = container.querySelector('[data-slot="stat-strip-grid"]');
    // `columns` is a maximum: three tiles fill three columns, no empty track.
    expect(grid?.getAttribute("data-columns")).toBe("3");
    const cells = [...(grid?.children ?? [])];
    expect(cells).toHaveLength(3);
    expect(
      cells.every((cell) => cell.getAttribute("data-slot") === "signal-tile"),
    ).toBe(true);
    expect(cells.map((cell) => cell.getAttribute("data-tone"))).toEqual([
      "critical",
      "neutral",
      "info",
    ]);
  });

  it("renders phrasing content only, so a tile can be a <button>", () => {
    render(
      <SignalTile
        label="Atrasadas"
        value={3}
        tone="critical"
        hint="passaram do prazo"
        delta={{ label: "+1" }}
        render={<button type="button" />}
      />,
    );

    const tile = screen.getByRole("button");
    expect(tile.querySelector("div")).toBeNull();
  });

  it("keeps the full wording of a clamped plain-text hint in its title", () => {
    render(
      <SignalTile
        label="Vencem hoje"
        value={2}
        hint="+ 5 nos próximos 7 dias"
      />,
    );

    expect(
      screen.getByText("+ 5 nos próximos 7 dias").getAttribute("title"),
    ).toBe("+ 5 nos próximos 7 dias");
  });
});
