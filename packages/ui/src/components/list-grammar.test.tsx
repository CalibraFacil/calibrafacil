// @vitest-environment jsdom

import type { ColumnDef } from "@tanstack/react-table";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { BulkActionBar } from "./bulk-action-bar";
import { DataTable } from "./data-table";
import { FilterBar, FilterMenuButton, HiddenByFilters } from "./filter-bar";
import { ListDisplayOptions } from "./list-display-options";

type Row = { id: string; name: string; status: "open" | "done" };

const ROWS: Row[] = [
  { id: "1", name: "Balança", status: "open" },
  { id: "2", name: "Termômetro", status: "done" },
  { id: "3", name: "Paquímetro", status: "open" },
];

const COLUMNS: ColumnDef<Row>[] = [
  { accessorKey: "name", header: "Nome" },
  { accessorKey: "status", header: "Status" },
];

describe("DataTable groups", () => {
  const groups = [
    {
      id: "open",
      label: "Abertas",
      rows: ROWS.filter((row) => row.status === "open"),
    },
    {
      id: "done",
      label: "Concluídas",
      rows: ROWS.filter((row) => row.status === "done"),
    },
  ];

  it("renders one card per group under a header with the count", () => {
    const { container } = render(
      <DataTable columns={COLUMNS} data={[]} groups={groups} label="Lista" />,
    );
    const headers = container.querySelectorAll(
      '[data-slot="table-group-header"]',
    );
    expect(headers).toHaveLength(2);
    expect(headers[0]?.textContent).toContain("Abertas");
    expect(headers[0]?.textContent).toContain("2");
    const bodies = container.querySelectorAll('[data-slot="table-group-body"]');
    expect(bodies).toHaveLength(2);
    const firstBody = container.querySelector<HTMLElement>(
      '[data-slot="table-group-body"]',
    );
    expect(firstBody && within(firstBody).getAllByRole("row")).toHaveLength(2);
  });

  it("collapses a group from its header", () => {
    const onToggleGroup = vi.fn();
    const { container, rerender } = render(
      <DataTable
        columns={COLUMNS}
        data={[]}
        groups={groups}
        label="Lista"
        onToggleGroup={onToggleGroup}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: /Abertas/ }));
    expect(onToggleGroup).toHaveBeenCalledWith("open");
    rerender(
      <DataTable
        columns={COLUMNS}
        data={[]}
        groups={groups}
        label="Lista"
        onToggleGroup={onToggleGroup}
        collapsedGroups={new Set(["open"])}
      />,
    );
    expect(
      container.querySelectorAll('[data-slot="table-group-body"]'),
    ).toHaveLength(1);
    expect(
      screen
        .getByRole("button", { name: /Abertas/ })
        .getAttribute("aria-expanded"),
    ).toBe("false");
  });

  it("hides a column the display options turned off", () => {
    render(
      <DataTable
        columns={COLUMNS}
        data={ROWS}
        label="Lista"
        columnVisibility={{ status: false }}
      />,
    );
    expect(screen.queryByText("Status")).toBeNull();
    expect(screen.getByText("Nome")).toBeTruthy();
  });
});

describe("DataTable selection", () => {
  it("adds a labelled checkbox per row and marks selected rows", () => {
    const onToggle = vi.fn();
    render(
      <DataTable
        columns={COLUMNS}
        data={ROWS}
        label="Lista"
        selection={{
          isSelected: (row) => row.id === "2",
          onToggle,
          onToggleAll: () => {},
          all: "indeterminate",
          rowLabel: (row) => `Selecionar ${row.name}`,
        }}
      />,
    );
    const box = screen.getByRole("checkbox", { name: "Selecionar Balança" });
    fireEvent.click(box, { shiftKey: true });
    expect(onToggle).toHaveBeenCalledWith(ROWS[0], { range: true });
    const selected = screen
      .getByRole("checkbox", { name: "Selecionar Termômetro" })
      .closest("tr");
    expect(selected?.getAttribute("data-state")).toBe("selected");
  });
});

describe("FilterBar", () => {
  const properties = [
    {
      id: "due",
      label: "Prazo",
      options: [
        { value: "overdue", label: "Atrasadas", count: 7 },
        { value: "soon", label: "Vencem em 7 dias", count: 3 },
      ],
    },
  ];

  it("renders nothing while no filter applies", () => {
    const { container } = render(
      <FilterBar
        properties={properties}
        values={{}}
        onChange={() => {}}
        onClearAll={() => {}}
      />,
    );
    expect(container.firstChild).toBeNull();
  });

  it("states property, operator and value, and removes the filter", () => {
    const onChange = vi.fn();
    render(
      <FilterBar
        properties={properties}
        values={{ due: ["overdue"] }}
        onChange={onChange}
        onClearAll={() => {}}
      />,
    );
    const chip = screen.getByRole("group", {
      name: "Filtro: Prazo é Atrasadas",
    });
    expect(chip.textContent).toContain("Prazo");
    expect(chip.textContent).toContain("é");
    fireEvent.click(
      screen.getByRole("button", { name: "Remover filtro Prazo" }),
    );
    expect(onChange).toHaveBeenCalledWith("due", []);
  });

  it("opens the property menu and lists each property", async () => {
    render(
      <FilterMenuButton
        activeCount={0}
        properties={properties}
        values={{}}
        onChange={() => {}}
        open
      />,
    );
    expect(await screen.findByRole("menuitem", { name: /Prazo/ })).toBeTruthy();
    expect(screen.getByText("Filtrar por")).toBeTruthy();
  });

  it("says how many rows the filters hide", () => {
    const onClear = vi.fn();
    render(
      <HiddenByFilters
        message="12 calibrações ocultas pelos filtros"
        onClear={onClear}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: /Limpar filtros/ }));
    expect(onClear).toHaveBeenCalled();
  });
});

describe("ListDisplayOptions", () => {
  it("marks the trigger while the display differs from the default", () => {
    const { rerender } = render(
      <ListDisplayOptions modified={false} onReset={() => {}} />,
    );
    expect(screen.getByRole("button", { name: "Exibição" })).toBeTruthy();
    rerender(<ListDisplayOptions modified onReset={() => {}} />);
    expect(
      screen.getByRole("button", { name: "Exibição (alterada)" }),
    ).toBeTruthy();
  });
});

describe("BulkActionBar", () => {
  it("appears only with a selection and clears it", () => {
    const onClear = vi.fn();
    const { rerender, container } = render(
      <BulkActionBar count={0} label="0" onClear={onClear} />,
    );
    expect(container.firstChild).toBeNull();
    rerender(
      <BulkActionBar count={3} label="3 selecionadas" onClear={onClear} />,
    );
    expect(
      screen.getByRole("toolbar", { name: "Ações na seleção" }),
    ).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Limpar seleção" }));
    expect(onClear).toHaveBeenCalled();
  });
});
