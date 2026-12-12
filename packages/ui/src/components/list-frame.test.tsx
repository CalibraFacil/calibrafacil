// @vitest-environment jsdom

import { fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import { describe, expect, it, vi } from "vitest";

import {
  clampListPage,
  formatListRange,
  ListFilterTabs,
  ListFrame,
  ListPagination,
  ListSearch,
} from "./list-frame";

describe("formatListRange", () => {
  it("formats the visible window of a 1-based page", () => {
    expect(formatListRange(1, 20, 134)).toBe("1–20 de 134");
    expect(formatListRange(7, 20, 134)).toBe("121–134 de 134");
    expect(formatListRange(1, 20, 1250)).toBe("1–20 de 1.250");
    expect(formatListRange(1, 20, 0)).toBe("0 de 0");
  });

  // The component-level stale-page case lives in the ListPagination suite.
  it("clamps pages below 1 and above the last", () => {
    expect(formatListRange(0, 20, 40)).toBe("1–20 de 40");
    expect(clampListPage(9, 20, 40)).toBe(2);
    expect(clampListPage(-1, 20, 40)).toBe(1);
    expect(clampListPage(3, 20, 0)).toBe(1);
  });
});

describe("ListPagination", () => {
  it("disables previous on the first page and next on the last", () => {
    const onPageChange = vi.fn();
    const { rerender } = render(
      <ListPagination
        page={1}
        pageSize={20}
        total={45}
        onPageChange={onPageChange}
      />,
    );
    const previous = screen.getByRole("button", { name: "Página anterior" });
    const next = screen.getByRole("button", { name: "Próxima página" });
    expect(previous).toHaveProperty("disabled", true);
    fireEvent.click(next);
    expect(onPageChange).toHaveBeenCalledWith(2);

    rerender(
      <ListPagination
        page={3}
        pageSize={20}
        total={45}
        onPageChange={onPageChange}
      />,
    );
    expect(
      screen.getByRole("button", { name: "Próxima página" }),
    ).toHaveProperty("disabled", true);
  });

  it("names its nav landmark, so two pagers on a page are told apart", () => {
    render(
      <>
        <ListPagination
          page={1}
          pageSize={20}
          total={45}
          onPageChange={vi.fn()}
        />
        <ListPagination
          page={1}
          pageSize={20}
          total={45}
          onPageChange={vi.fn()}
          label="Paginação de padrões"
        />
      </>,
    );
    expect(screen.getByRole("navigation", { name: "Paginação" })).toBeTruthy();
    expect(
      screen.getByRole("navigation", { name: "Paginação de padrões" }),
    ).toBeTruthy();
  });

  it("clamps a stale page: the summary shows the last page and previous goes back from it", () => {
    const onPageChange = vi.fn();
    render(
      <ListPagination
        page={5}
        pageSize={20}
        total={40}
        onPageChange={onPageChange}
        itemLabel="calibrações"
      />,
    );

    expect(screen.getByText("21–40 de 40 calibrações")).toBeTruthy();
    expect(
      screen.getByRole("button", { name: "Próxima página" }),
    ).toHaveProperty("disabled", true);
    fireEvent.click(screen.getByRole("button", { name: "Página anterior" }));
    expect(onPageChange).toHaveBeenCalledWith(1);
  });
});

describe("ListFilterTabs", () => {
  it("is a group of pressed-state buttons with counts, not a tab list", () => {
    const onValueChange = vi.fn();
    render(
      <ListFilterTabs
        value="all"
        onValueChange={onValueChange}
        items={[
          { value: "all", label: "Todas", count: 134 },
          { value: "REVIEW", label: "Revisão", count: 7 },
        ]}
      />,
    );

    expect(screen.queryByRole("tab")).toBeNull();
    expect(
      screen.getByRole("group", { name: "Filtrar por status" }),
    ).toBeTruthy();
    const all = screen.getByRole("button", { name: "Todas 134" });
    const review = screen.getByRole("button", { name: "Revisão 7" });
    expect(all.getAttribute("aria-pressed")).toBe("true");
    expect(review.getAttribute("aria-pressed")).toBe("false");

    // Pressing the current filter again keeps it (never "no filter").
    fireEvent.click(all);
    expect(onValueChange).not.toHaveBeenCalled();
    fireEvent.click(review);
    expect(onValueChange).toHaveBeenCalledWith("REVIEW");
  });
});

function Harness({ onChange }: { onChange: (value: string) => void }) {
  const [value, setValue] = useState("");
  return (
    <ListSearch
      value={value}
      onValueChange={(next) => {
        setValue(next);
        onChange(next);
      }}
      placeholder="Buscar calibrações…"
    />
  );
}

describe("ListSearch", () => {
  it("filters on every keystroke and clears with Escape or the clear button", () => {
    const onChange = vi.fn();
    render(<Harness onChange={onChange} />);
    const input = screen.getByRole("searchbox", { name: "Buscar calibrações" });

    fireEvent.change(input, { target: { value: "CAL-01" } });
    expect(onChange).toHaveBeenLastCalledWith("CAL-01");

    fireEvent.click(screen.getByRole("button", { name: "Limpar busca" }));
    expect(onChange).toHaveBeenLastCalledWith("");

    fireEvent.change(input, { target: { value: "x" } });
    fireEvent.keyDown(input, { key: "Escape" });
    expect(onChange).toHaveBeenLastCalledWith("");
  });
});

describe("ListFrame", () => {
  it("is the only frame: no descendant overrides and no sticky scroller", () => {
    const { container } = render(
      <ListFrame stickyHeader density="rich">
        <div />
      </ListFrame>,
    );
    const frame = container.querySelector('[data-slot="list-frame"]');
    expect(frame?.getAttribute("data-density")).toBe("rich");
    // stickyHeader is a deprecated no-op: the page scrolls a paginated list.
    expect(frame?.className).not.toContain("overflow-auto");
    expect(frame?.className).not.toContain("max-h");
    expect(frame?.className).not.toContain("**:");
    expect(frame?.className).not.toContain("*:data-[slot=data-table]");
  });
});

describe("ListPagination summary", () => {
  it("shows the summary alone on a single page", () => {
    render(
      <ListPagination
        page={1}
        pageSize={25}
        total={12}
        onPageChange={vi.fn()}
        itemLabel="padrões"
      />,
    );
    expect(screen.getByText("1–12 de 12 padrões")).toBeTruthy();
    expect(screen.queryByRole("navigation")).toBeNull();
  });
});

describe("ListFilterTabs overflow", () => {
  it("marks the edges the options continue past, for the fade", () => {
    const widths = { scrollWidth: 600, clientWidth: 300 };
    Object.defineProperty(HTMLElement.prototype, "scrollWidth", {
      configurable: true,
      get() {
        return this.getAttribute("data-slot") === "list-filter"
          ? widths.scrollWidth
          : 0;
      },
    });
    Object.defineProperty(HTMLElement.prototype, "clientWidth", {
      configurable: true,
      get() {
        return this.getAttribute("data-slot") === "list-filter"
          ? widths.clientWidth
          : 0;
      },
    });
    try {
      const { container } = render(
        <ListFilterTabs
          value="all"
          onValueChange={vi.fn()}
          items={[
            { value: "all", label: "Todas", count: 134 },
            { value: "REVIEW", label: "Em revisão", count: 7 },
          ]}
        />,
      );
      const scroller = container.querySelector<HTMLElement>(
        '[data-slot="list-filter"]',
      );
      expect(scroller?.hasAttribute("data-overflow-end")).toBe(true);
      expect(scroller?.hasAttribute("data-overflow-start")).toBe(false);
      // The scroller is the rounded track, so its rounded ends stay visible.
      expect(scroller?.className).toContain("rounded-lg");
      expect(scroller?.className).toContain("bg-muted");

      scroller!.scrollLeft = 300;
      fireEvent.scroll(scroller!);
      expect(scroller?.hasAttribute("data-overflow-end")).toBe(false);
      expect(scroller?.hasAttribute("data-overflow-start")).toBe(true);
    } finally {
      // Restore jsdom's own (zero) layout getters.
      Reflect.deleteProperty(HTMLElement.prototype, "scrollWidth");
      Reflect.deleteProperty(HTMLElement.prototype, "clientWidth");
    }
  });
});
