import type { RowData } from "@tanstack/react-table";

import type { TruncateSize } from "./table-cells";

declare module "@tanstack/react-table" {
  // Column options `DataTable` and `DataTableColumnHeader` read
  // (`columnDef.meta`). Apps may add their own keys to the same interface.
  interface ColumnMeta<TData extends RowData, TValue> {
    /** Display label (the view-options column menu). */
    label?: string;
    /** A number column: header and cells right-aligned, tabular figures. */
    numeric?: boolean;
    /** Horizontal alignment of the header and cells; `numeric` implies `end`. */
    align?: "start" | "center" | "end";
    /**
     * Truncate the cells to one line at a width of the shared scale (`true`
     * = `md`), with the full text in a tooltip when the value is a string.
     * Never for identifiers, numbers, dates or status.
     */
    truncate?: boolean | TruncateSize;
    /** Minimum column width (CSS length or px), so it does not squeeze. */
    minWidth?: number | string;
    /** Extra classes for this column's header cell. */
    headerClassName?: string;
    /** Extra classes for this column's body cells. */
    cellClassName?: string;
  }
}

/** The `columnDef.meta` keys the table components read. */
export type DataTableColumnMeta = {
  numeric?: boolean;
  align?: "start" | "center" | "end";
  truncate?: boolean | TruncateSize;
  minWidth?: number | string;
  headerClassName?: string;
  cellClassName?: string;
};
