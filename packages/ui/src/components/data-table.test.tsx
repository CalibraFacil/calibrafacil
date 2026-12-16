// @vitest-environment jsdom

import { readFileSync } from "node:fs";
import { join } from "node:path";
import { fireEvent, render, screen } from "@testing-library/react";
import { createPortal } from "react-dom";
import { describe, expect, it, vi } from "vitest";
import type { ColumnDef } from "@tanstack/react-table";

import { DataTable } from "./data-table";
import { EmptyValue } from "./table-cells";

type Row = {
  id: number;
  name: string;
};

const columns: Array<ColumnDef<Row>> = [
  {
    accessorKey: "name",
    header: "Nome",
  },
];

describe("DataTable row interactions", () => {
  it("activates clickable rows with the keyboard", () => {
    const onRowClick = vi.fn();
    render(
      <DataTable
        columns={columns}
        data={[{ id: 1, name: "NC-001" }]}
        onRowClick={onRowClick}
      />,
    );

    const row = screen.getByText("NC-001").closest("tr");
    expect(row).not.toBeNull();

    fireEvent.keyDown(row!, { key: "Enter" });

    expect(onRowClick).toHaveBeenCalledWith({ id: 1, name: "NC-001" });
  });

  it("does not trigger row clicks from nested interactive controls", () => {
    const onRowClick = vi.fn();
    render(
      <DataTable
        columns={[
          {
            id: "action",
            header: "Ação",
            cell: () => <button type="button">Abrir menu</button>,
          },
        ]}
        data={[{ id: 1, name: "NC-001" }]}
        onRowClick={onRowClick}
      />,
    );

    fireEvent.click(screen.getByRole("button", { name: "Abrir menu" }));

    expect(onRowClick).not.toHaveBeenCalled();
  });

  it("ignores clicks from content a cell portals elsewhere (menus, dialogs)", () => {
    const onRowClick = vi.fn();
    render(
      <DataTable
        columns={[
          {
            id: "menu",
            header: "Ações",
            cell: () => createPortal(<div>Remover padrão</div>, document.body),
          },
        ]}
        data={[{ id: 1, name: "NC-001" }]}
        onRowClick={onRowClick}
      />,
    );

    fireEvent.click(screen.getByText("Remover padrão"));

    expect(onRowClick).not.toHaveBeenCalled();
  });

  it("lets getRowProps own the row keys, tab stop and click", () => {
    const onKeyDown = vi.fn();
    const onClick = vi.fn();
    const onRowClick = vi.fn();
    render(
      <DataTable
        columns={columns}
        data={[
          { id: 1, name: "NC-001" },
          { id: 2, name: "NC-002" },
        ]}
        onRowClick={onRowClick}
        getRowProps={(row) => ({
          tabIndex: row.id === 1 ? 0 : -1,
          "aria-current": row.id === 2 ? "true" : undefined,
          onKeyDown,
          onClick,
        })}
      />,
    );

    const first = screen.getByText("NC-001").closest("tr");
    const second = screen.getByText("NC-002").closest("tr");
    expect(first?.tabIndex).toBe(0);
    expect(second?.tabIndex).toBe(-1);
    expect(second?.getAttribute("aria-current")).toBe("true");
    const css = readFileSync(
      join(import.meta.dirname, "..", "styles", "tables.css"),
      "utf8",
    );
    expect(css).toMatch(
      /tr\[aria-current="true"\] > td \{[^}]*background-color: var\(--table-surface, var\(--card\)\);[^}]*background-image: linear-gradient\(var\(--select-bg\), var\(--select-bg\)\);/,
    );
    expect(css).toMatch(
      /tr\[aria-current="true"\]:focus-visible\s*> td:first-child \{[^}]*inset 0 2px var\(--ring\),[^}]*inset 0 -2px var\(--ring\),[^}]*inset 4px 0 var\(--select\);/,
    );

    fireEvent.keyDown(first!, { key: "Enter" });
    expect(onKeyDown).toHaveBeenCalledOnce();
    expect(onRowClick).not.toHaveBeenCalled();

    fireEvent.click(first!);
    expect(onClick).toHaveBeenCalledOnce();
    expect(onRowClick).toHaveBeenCalledWith({ id: 1, name: "NC-001" });
  });
});

type Order = { id: number; code: string; customer: string; total: number };

const orders: Order[] = [
  { id: 1, code: "OS-001", customer: "Marte Indústria", total: 1200 },
  { id: 2, code: "OS-002", customer: "Vênus Ltda", total: 80 },
];

const orderColumns: Array<ColumnDef<Order>> = [
  { accessorKey: "code", header: "OS", enableSorting: true },
  {
    accessorKey: "customer",
    header: "Cliente",
    meta: { truncate: "sm", minWidth: "12rem" },
  },
  { accessorKey: "total", header: "Total", meta: { numeric: true } },
];

describe("DataTable surfaces (table system T1)", () => {
  it("drops its own frame inside a ListFrame at any depth (ancestor rule)", () => {
    const { container } = render(
      <DataTable columns={orderColumns} data={orders} itemName="ordens" />,
    );
    expect(container.querySelector('[data-slot="data-table"]')).not.toBeNull();
    const css = readFileSync(
      join(import.meta.dirname, "..", "styles", "tables.css"),
      "utf8",
    );
    expect(css).toMatch(
      /\n\[data-slot="list-frame"\] \[data-slot="data-table"\] \{\s*background-color: transparent;\s*padding: 0;/,
    );
    expect(container.innerHTML).not.toContain("min-w-[48rem]");
  });

  it("names the table and its scroll region from itemName", () => {
    render(
      <DataTable columns={orderColumns} data={orders} itemName="ordens" />,
    );
    expect(screen.getByRole("table", { name: "Ordens" })).toBeTruthy();
    expect(
      screen.getByRole("region", { name: "Tabela de ordens" }),
    ).toBeTruthy();
  });

  it("puts scope=col on headers and aria-sort on the sorted one", () => {
    render(
      <DataTable
        columns={orderColumns}
        data={orders}
        sorting={[{ id: "code", desc: true }]}
        onSortingChange={vi.fn()}
      />,
    );
    const headers = screen.getAllByRole("columnheader");
    expect(headers.map((th) => th.getAttribute("scope"))).toEqual([
      "col",
      "col",
      "col",
    ]);
    expect(headers[0]?.getAttribute("aria-sort")).toBe("descending");
    expect(headers[1]?.hasAttribute("aria-sort")).toBe(false);
  });

  it("right-aligns numeric columns, header and cells alike", () => {
    render(<DataTable columns={orderColumns} data={orders} />);
    const totalHeader = screen.getByRole("columnheader", { name: "Total" });
    expect(totalHeader.hasAttribute("data-numeric")).toBe(true);
    const cell = screen.getByText("1200").closest("td");
    expect(cell?.hasAttribute("data-numeric")).toBe(true);
    expect(cell?.className).toContain("data-numeric:text-end");
  });

  it("truncates meta.truncate columns at the shared scale and applies minWidth", () => {
    render(<DataTable columns={orderColumns} data={orders} />);
    const text = screen.getByText("Marte Indústria");
    expect(text.getAttribute("data-slot")).toBe("truncated-text");
    expect(text.className).toContain("max-w-48");
    const header = screen.getByRole("columnheader", { name: "Cliente" });
    expect(header.style.minWidth).toBe("12rem");
  });

  it("keeps cells on one line unless they opt in", () => {
    render(<DataTable columns={orderColumns} data={orders} />);
    const cell = screen.getByText("OS-001").closest("td");
    expect(cell?.className).toContain("whitespace-nowrap");
    expect(cell?.hasAttribute("data-wrap")).toBe(false);
  });

  it("sets the density on its frame for the cells to read", () => {
    const { container } = render(
      <DataTable columns={orderColumns} data={orders} density="rich" />,
    );
    expect(
      container
        .querySelector('[data-slot="data-table"]')
        ?.getAttribute("data-density"),
    ).toBe("rich");
  });
});

describe("DataTable states (table system T5)", () => {
  it("loads with real headers, skeleton rows at the column count, and a status", () => {
    const { container } = render(
      <DataTable
        columns={orderColumns}
        data={[]}
        isLoading
        itemName="ordens"
        loadingRows={3}
      />,
    );
    expect(screen.getByRole("status").textContent).toBe("Carregando ordens…");
    expect(screen.getByRole("columnheader", { name: "Cliente" })).toBeTruthy();
    const rows = container.querySelectorAll('[data-slot="table-skeleton-row"]');
    expect(rows).toHaveLength(3);
    expect(rows[0]?.querySelectorAll("td")).toHaveLength(3);
    expect(rows[0]?.querySelector("td")?.getAttribute("data-slot")).toBe(
      "table-cell",
    );
  });

  it("replaces the whole table with the empty state, in the rows' card", () => {
    const { container } = render(
      <DataTable
        columns={orderColumns}
        data={[]}
        empty={<p>Nenhuma OS ainda</p>}
      />,
    );
    expect(screen.queryByRole("table")).toBeNull();
    const state = container.querySelector('[data-slot="table-state"]');
    expect(state?.textContent).toBe("Nenhuma OS ainda");
  });

  it("shows the error instead of the rows", () => {
    render(
      <DataTable
        columns={orderColumns}
        data={orders}
        error={<p>Não foi possível carregar</p>}
      />,
    );
    expect(screen.queryByRole("table")).toBeNull();
    expect(screen.getByText("Não foi possível carregar")).toBeTruthy();
  });
});

describe("DataTable footer (table system T5)", () => {
  it("shows the range summary on a single page, without a pager", () => {
    const { container } = render(
      <DataTable
        columns={orderColumns}
        data={orders}
        itemName="ordens"
        pagination={{ page: 1, totalPages: 1, total: 2, limit: 25 }}
        onPageChange={vi.fn()}
      />,
    );
    expect(screen.getByText("1–2 de 2 ordens")).toBeTruthy();
    expect(screen.queryByRole("navigation")).toBeNull();
    expect(container.querySelector('[data-slot="list-footer"]')).not.toBeNull();
  });

  it("pages with the shared pager when there is more than one page", () => {
    const onPageChange = vi.fn();
    render(
      <DataTable
        columns={orderColumns}
        data={orders}
        itemName="ordens"
        pagination={{ page: 2, totalPages: 6, total: 142, limit: 25 }}
        onPageChange={onPageChange}
      />,
    );
    expect(screen.getByText("26–50 de 142 ordens")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Próxima página" }));
    expect(onPageChange).toHaveBeenCalledWith(3);
  });
});

describe("DataTable empty cells", () => {
  it("reads an empty cell in its column's own words", () => {
    render(
      <DataTable<Row & { technician: string | null }, unknown>
        columns={[
          { accessorKey: "name", header: "Nome" },
          {
            accessorKey: "technician",
            header: "Técnico",
            meta: { empty: () => "Sem técnico" },
            cell: ({ row }) => row.original.technician ?? <EmptyValue />,
          },
          {
            id: "note",
            header: "Nota",
            cell: () => <EmptyValue />,
          },
        ]}
        data={[{ id: 1, name: "OS-001", technician: null }]}
      />,
    );

    const cells = screen.getByText("OS-001").closest("tr")!.cells;
    expect(cells[1]!.textContent).toBe("—Sem técnico");
    expect(cells[2]!.textContent).toBe("—sem valor");
  });
});
