import { type Column } from "@tanstack/react-table";
import { HugeiconsIcon } from "@hugeicons/react";
import {
  ArrowDown02Icon,
  ArrowUp02Icon,
  SortingAZ02Icon,
} from "@hugeicons/core-free-icons";

import { cn } from "../lib/utils";
import { Button } from "./button";

interface DataTableColumnHeaderProps<
  TData,
  TValue,
> extends React.HTMLAttributes<HTMLDivElement> {
  column: Column<TData, TValue>;
  title: string;
}

export function DataTableColumnHeader<TData, TValue>({
  column,
  title,
  className,
}: DataTableColumnHeaderProps<TData, TValue>) {
  if (!column.getCanSort()) {
    return <div className={cn(className)}>{title}</div>;
  }

  return (
    <Button
      variant="ghost"
      size="sm"
      className={cn(
        "-ms-2.5 text-muted-foreground hover:text-foreground data-[state=open]:bg-accent",
        className,
      )}
      onClick={() => column.toggleSorting(column.getIsSorted() === "asc")}
    >
      <span>{title}</span>
      {column.getIsSorted() === "desc" ? (
        <HugeiconsIcon icon={ArrowDown02Icon} className="size-3.5" />
      ) : column.getIsSorted() === "asc" ? (
        <HugeiconsIcon icon={ArrowUp02Icon} className="size-3.5" />
      ) : (
        <HugeiconsIcon icon={SortingAZ02Icon} className="size-3.5" />
      )}
    </Button>
  );
}
