import type { Table } from "@tanstack/react-table";
import { HugeiconsIcon } from "@hugeicons/react";
import { Settings02Icon } from "@hugeicons/core-free-icons";

import { Button } from "./button";
import {
  Menu,
  MenuCheckboxItem,
  MenuGroup,
  MenuGroupLabel,
  MenuPopup,
  MenuTrigger,
} from "./menu";

function columnLabel(meta: unknown, fallback: string): string {
  if (
    meta !== null &&
    typeof meta === "object" &&
    "label" in meta &&
    typeof meta.label === "string"
  ) {
    return meta.label;
  }
  return fallback;
}

/** Column visibility toggle for a TanStack table (columns with enableHiding). */
export function DataTableViewOptions<TData>({
  table,
}: {
  table: Table<TData>;
}) {
  const hideable = table
    .getAllColumns()
    .filter((column) => column.getCanHide());

  if (hideable.length === 0) return null;

  return (
    <Menu>
      <MenuTrigger
        render={<Button variant="outline" size="sm" className="ml-auto" />}
      >
        <HugeiconsIcon icon={Settings02Icon} className="size-4" />
        Colunas
      </MenuTrigger>
      <MenuPopup align="end" className="w-44">
        <MenuGroup>
          <MenuGroupLabel>Exibir colunas</MenuGroupLabel>
          {hideable.map((column) => (
            <MenuCheckboxItem
              key={column.id}
              checked={column.getIsVisible()}
              onCheckedChange={(value) =>
                column.toggleVisibility(value === true)
              }
            >
              {columnLabel(column.columnDef.meta, column.id)}
            </MenuCheckboxItem>
          ))}
        </MenuGroup>
      </MenuPopup>
    </Menu>
  );
}
