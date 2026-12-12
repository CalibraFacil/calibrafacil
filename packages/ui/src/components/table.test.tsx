// @vitest-environment jsdom

import { readFileSync } from "node:fs";
import { join } from "node:path";
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "./table";
import { TableFrame } from "./table-frame";

function readTablesCss() {
  return readFileSync(
    join(import.meta.dirname, "..", "styles", "tables.css"),
    "utf8",
  );
}

function Rows() {
  return (
    <>
      <TableHeader>
        <TableRow>
          <TableHead>Ponto</TableHead>
          <TableHead numeric>Erro (bar)</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        <TableRow>
          <TableHead>1</TableHead>
          <TableCell numeric>0,012</TableCell>
        </TableRow>
        <TableRow>
          <TableCell wrap>Observação longa</TableCell>
          <TableCell numeric>0,020</TableCell>
        </TableRow>
      </TableBody>
    </>
  );
}

describe("Table", () => {
  it("scopes header cells: col in the header, row in the body", () => {
    render(
      <Table aria-label="Leituras">
        <Rows />
      </Table>,
    );
    expect(
      screen.getByRole("columnheader", { name: "Ponto" }).getAttribute("scope"),
    ).toBe("col");
    expect(
      screen.getByRole("rowheader", { name: "1" }).getAttribute("scope"),
    ).toBe("row");
  });

  it("names the table and its scroll region; the region is labelled always", () => {
    render(
      <Table aria-label="Leituras">
        <Rows />
      </Table>,
    );
    expect(screen.getByRole("table", { name: "Leituras" })).toBeTruthy();
    const region = screen.getByRole("region", { name: "Leituras" });
    // Nothing overflows in jsdom: named, but not a tab stop.
    expect(region.hasAttribute("tabindex")).toBe(false);
  });

  it("keeps cells on one line; wrap opts in with data-wrap", () => {
    render(
      <Table aria-label="Leituras">
        <Rows />
      </Table>,
    );
    const wrapped = screen.getByText("Observação longa");
    expect(wrapped.hasAttribute("data-wrap")).toBe(true);
    expect(wrapped.className).toContain("whitespace-nowrap");
    expect(wrapped.className).toContain("data-wrap:whitespace-normal");
  });

  it("marks numeric cells and headers for end alignment and tabular figures", () => {
    render(
      <Table aria-label="Leituras">
        <Rows />
      </Table>,
    );
    const header = screen.getByRole("columnheader", { name: "Erro (bar)" });
    expect(header.hasAttribute("data-numeric")).toBe(true);
    expect(header.className).toContain("data-numeric:text-end");
    expect(screen.getByText("0,012").hasAttribute("data-numeric")).toBe(true);
    // Tabular figures come from the global `table` rule in tokens.css.
    expect(
      readFileSync(
        join(import.meta.dirname, "..", "styles", "tokens.css"),
        "utf8",
      ),
    ).toMatch(/table \{\s*font-variant-numeric: tabular-nums;/);
  });

  it("reads row and header heights from the density tokens", () => {
    const { container } = render(
      <Table aria-label="Leituras" density="compact">
        <Rows />
      </Table>,
    );
    const containerEl = container.querySelector(
      '[data-slot="table-container"]',
    );
    expect(containerEl?.getAttribute("data-density")).toBe("compact");
    // The tokens themselves are plain CSS on `data-density`.
    const css = readTablesCss();
    expect(css).toMatch(
      /\[data-density="compact"\] \{[^}]*--table-row-h: 2rem;[^}]*--table-head-font-size: 0\.75rem;/,
    );
    expect(css).toMatch(
      /\[data-density="rich"\] \{[^}]*--table-row-h: 3\.5rem;/,
    );
  });

  it("sets every token in every density, so the nearest one wins outright", () => {
    // A `default` table inside a `rich` frame must not inherit 56 px rows,
    // and `entry` inside `rich` gets entry rows.
    const css = readTablesCss();
    const tokens = [
      "--table-row-h",
      "--table-head-h",
      "--table-cell-py",
      "--table-font-size",
      "--table-head-font-size",
    ];
    // default, rich and entry share one rule with all five (rich and entry
    // then override what differs); compact has its own.
    const shared =
      /\[data-density="default"\],\s*\[data-density="rich"\],\s*\[data-density="entry"\] \{([^}]*)\}/.exec(
        css,
      )?.[1];
    const compact = /\[data-density="compact"\] \{([^}]*)\}/.exec(css)?.[1];
    for (const rule of [shared, compact]) {
      expect(rule).toBeDefined();
      for (const token of tokens) expect(rule).toContain(`${token}:`);
    }
    expect(shared).toContain("--table-row-h: 2.5rem;");
    expect(css).toMatch(
      /\[data-density="entry"\] \{[^}]*--table-cell-py: 0\.25rem;/,
    );
  });
});

/** Fakes the table container's scroll geometry (jsdom has no layout). */
function withLayout(
  sizes: { scrollWidth: number; clientWidth: number; scrollHeight: number },
  run: () => void,
) {
  const props = {
    scrollWidth: sizes.scrollWidth,
    clientWidth: sizes.clientWidth,
    scrollHeight: sizes.scrollHeight,
    clientHeight: 200,
  };
  for (const [name, value] of Object.entries(props)) {
    Object.defineProperty(HTMLElement.prototype, name, {
      configurable: true,
      get() {
        return this.getAttribute("data-slot") === "table-container" ? value : 0;
      },
    });
  }
  try {
    run();
  } finally {
    for (const name of Object.keys(props)) {
      Reflect.deleteProperty(HTMLElement.prototype, name);
    }
  }
}

describe("Table horizontal overflow", () => {
  it("marks the edges the columns continue past, from scroll measurements", () => {
    withLayout(
      { scrollWidth: 900, clientWidth: 300, scrollHeight: 200 },
      () => {
        const { container } = render(
          <Table aria-label="Leituras">
            <Rows />
          </Table>,
        );
        const scroller = container.querySelector<HTMLElement>(
          '[data-slot="table-container"]',
        );
        expect(scroller?.hasAttribute("data-overflow-end")).toBe(true);
        expect(scroller?.hasAttribute("data-overflow-start")).toBe(false);
        expect(scroller?.tabIndex).toBe(0);

        scroller!.scrollLeft = 300;
        fireEvent.scroll(scroller!);
        expect(scroller?.hasAttribute("data-overflow-start")).toBe(true);
        expect(scroller?.hasAttribute("data-overflow-end")).toBe(true);

        // Scrolled to the end: the end no longer fades.
        scroller!.scrollLeft = 600;
        fireEvent.scroll(scroller!);
        expect(scroller?.hasAttribute("data-overflow-end")).toBe(false);
        expect(scroller?.hasAttribute("data-overflow-start")).toBe(true);
      },
    );
  });

  it("does not mark a vertical-only scroller as overflowing sideways", () => {
    withLayout(
      { scrollWidth: 300, clientWidth: 300, scrollHeight: 900 },
      () => {
        const { container } = render(
          <Table aria-label="Leituras">
            <Rows />
          </Table>,
        );
        const scroller = container.querySelector<HTMLElement>(
          '[data-slot="table-container"]',
        );
        // Focusable (it scrolls), but no edge fades.
        expect(scroller?.tabIndex).toBe(0);
        expect(scroller?.hasAttribute("data-overflow-end")).toBe(false);
        expect(scroller?.hasAttribute("data-overflow-start")).toBe(false);
      },
    );
  });

  it("fades from the overflow attributes, never from the tab stop", () => {
    const css = readTablesCss();
    expect(css).not.toMatch(/\[tabindex\]/);
    expect(css).toMatch(/\[data-overflow-end\] \{\s*--fade-end: transparent;/);
    expect(css).toMatch(
      /\[data-overflow-start\] \{\s*--fade-start: transparent;/,
    );
    expect(css).toMatch(
      /:is\(\[data-slot="table-container"\], \[data-slot="list-filter"\]\):is\(\s*\[data-overflow-start\],\s*\[data-overflow-end\]\s*\) \{\s*--fade-mask: linear-gradient\([^}]*mask-image: var\(--fade-mask\);/,
    );
    // A pinned table never fades its start (the pinned column is there).
    expect(css).toMatch(
      /\[data-table-pin-first\] \[data-overflow-start\] \{\s*--fade-start: #000;/,
    );
    // The card variant scrolls inside the card's curve.
    expect(css).toMatch(
      /\[data-slot="table-container"\]\[data-variant="card"\] \{[^}]*border-radius: var\(--radius-xl\);/,
    );
  });
});

describe("TableFrame (embedded recipe)", () => {
  it("is one rounded card that clips a plain table", () => {
    const { container } = render(
      <TableFrame label="Valores certificados">
        <Rows />
      </TableFrame>,
    );
    const frame = container.querySelector('[data-slot="table-frame"]');
    expect(frame?.className).toContain("overflow-hidden");
    expect(frame?.className).toContain("rounded-xl");
    expect(frame?.className).toContain("bg-card");
    expect(
      container
        .querySelector('[data-slot="table-container"]')
        ?.getAttribute("data-variant"),
    ).toBe("default");
    expect(
      screen.getByRole("table", { name: "Valores certificados" }),
    ).toBeTruthy();
    expect(frame?.hasAttribute("data-table-sticky")).toBe(false);
  });

  it("bounds the scroller and sticks the header only when asked", () => {
    const { container } = render(
      <TableFrame
        label="Valores certificados"
        stickyHeader
        headerTint
        maxHeight="20rem"
      >
        <Rows />
      </TableFrame>,
    );
    const frame = container.querySelector('[data-slot="table-frame"]');
    expect(frame?.hasAttribute("data-table-sticky")).toBe(true);
    expect(frame?.hasAttribute("data-table-head-tint")).toBe(true);
    const scroller = container.querySelector<HTMLElement>(
      '[data-slot="table-container"]',
    );
    expect(scroller?.style.maxHeight).toBe("20rem");
    expect(scroller?.className).toContain("overflow-auto");
    // Sticky with an opaque fill and an inset hairline under it (tables.css).
    const css = readTablesCss();
    expect(css).toMatch(
      /\[data-table-sticky\] th \{[^}]*position: sticky;[^}]*background-color: var\(--table-head-bg\);[^}]*box-shadow: inset 0 -1px var\(--border\);/,
    );
  });

  it("pins the first column, opaque in its row's fill, and keeps body row headers off the top", () => {
    const { container } = render(
      <TableFrame label="Leituras" pinFirstColumn stickyHeader>
        <Rows />
      </TableFrame>,
    );
    const frame = container.querySelector('[data-slot="table-frame"]');
    expect(frame?.hasAttribute("data-table-pin-first")).toBe(true);
    const css = readTablesCss();
    expect(css).toMatch(
      /\[data-table-pin-first\] tr > :first-child \{[^}]*position: sticky;[^}]*inset-inline-start: 0;[^}]*background-color: var\(--table-surface\);/,
    );
    expect(css).toMatch(
      /\[data-table-pin-first\] tbody tr:hover > :first-child \{[^}]*color-mix/,
    );
    // A row header in a sticky-header frame does not stick to the top.
    expect(css).toMatch(
      /\[data-table-sticky\] tbody th \{[^}]*position: static;[^}]*top: auto;/,
    );
  });

  it("keeps the row hairlines through the pinned column and draws its end edge once scrolled", () => {
    const css = readTablesCss();
    // Separated borders on the cells: the opaque sticky cell carries its own.
    expect(css).toMatch(
      /\[data-table-pin-first\] table \{[^}]*border-collapse: separate;/,
    );
    expect(css).toMatch(
      /\[data-table-pin-first\] tbody > tr:not\(:last-child\) > \*,[^{]*\{[^}]*border-bottom: 1px solid var\(--border\);/,
    );
    expect(css).toMatch(
      /\[data-table-pin-first\] \[data-overflow-start\] tr > :first-child \{[^}]*box-shadow: inset -1px 0 var\(--border\);/,
    );
  });

  it("leaves the first column alone without pinFirstColumn", () => {
    const { container } = render(
      <TableFrame label="Leituras">
        <Rows />
      </TableFrame>,
    );
    expect(
      container
        .querySelector('[data-slot="table-frame"]')
        ?.hasAttribute("data-table-pin-first"),
    ).toBe(false);
  });
});
