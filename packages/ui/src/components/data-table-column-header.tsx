import { type Column } from "@tanstack/react-table";
import { ArrowDownAZIcon, ArrowDownIcon, ArrowUpIcon } from "lucide-react";

import { cn } from "../lib/utils";
import { Button } from "./button";
import type { DataTableColumnMeta } from "./data-table-meta";

interface DataTableColumnHeaderProps<
  TData,
  TValue,
> extends React.HTMLAttributes<HTMLDivElement> {
  column: Column<TData, TValue>;
  title: string;
}

/**
 * A sortable column title. The trigger takes the header's own type (size,
 * weight, colour), so a sortable and a plain header in one row match; a
 * negative margin keeps its text aligned with the column (on the end side for
 * a `numeric`/`align: "end"` column, with the glyph before the title). Only the sorted column shows an arrow;
 * the others show the sort glyph on hover or focus. `DataTable` sets
 * `aria-sort` on the header cell.
 */
export function DataTableColumnHeader<TData, TValue>({
  column,
  title,
  className,
}: DataTableColumnHeaderProps<TData, TValue>) {
  if (!column.getCanSort()) {
    return <div className={cn(className)}>{title}</div>;
  }

  const meta: DataTableColumnMeta | undefined = column.columnDef.meta;
  const alignEnd = Boolean(meta?.numeric || meta?.align === "end");
  const sorted = column.getIsSorted();

  return (
    <Button
      variant="ghost"
      size="sm"
      className={cn(
        "group/sort h-7 gap-1 px-1.5 font-[inherit] text-[length:inherit] text-inherit leading-none hover:text-foreground sm:h-7 sm:text-[length:inherit] data-[state=open]:bg-accent",
        // On an end-aligned column the glyph sits before the title, so the
        // title lines up with the numbers whether or not the glyph shows.
        alignEnd ? "-me-1.5 flex-row-reverse" : "-ms-1.5",
        className,
      )}
      onClick={() => column.toggleSorting(sorted === "asc")}
    >
      <span>{title}</span>
      {sorted === "desc" ? (
        <ArrowDownIcon className="size-3.5" />
      ) : sorted === "asc" ? (
        <ArrowUpIcon className="size-3.5" />
      ) : (
        <ArrowDownAZIcon className="size-3.5 opacity-0 group-hover/sort:opacity-72 group-focus-visible/sort:opacity-72" />
      )}
    </Button>
  );
}
