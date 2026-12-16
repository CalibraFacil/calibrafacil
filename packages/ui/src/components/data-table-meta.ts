import type { RowData } from "@tanstack/react-table";

import type { TruncateSize } from "./table-cells";

declare module "@tanstack/react-table" {
  interface ColumnMeta<TData extends RowData, TValue> {
    label?: string;
    numeric?: boolean;
    align?: "start" | "center" | "end";
    truncate?: boolean | TruncateSize;
    minWidth?: number | string;
    headerClassName?: string;
    cellClassName?: string;
    empty?: () => string;
  }
}

export type DataTableColumnMeta = {
  numeric?: boolean;
  align?: "start" | "center" | "end";
  truncate?: boolean | TruncateSize;
  minWidth?: number | string;
  headerClassName?: string;
  cellClassName?: string;
};
