import type { ComponentProps, ReactElement } from "react";

import { cn } from "../lib/utils";
import { Table, type TableDensity } from "./table";

export type TableFrameProps = Omit<ComponentProps<"table">, "aria-label"> & {
  /** The table's accessible name (`aria-label`); also names its scroll region. */
  label: string;
  density?: TableDensity;
  /**
   * One flat header tint (the card mixed with 2 % black; white in dark). It is
   * opaque and painted once: on `thead`, or on the sticky `th` in a bounded
   * scroller, never on both.
   */
  headerTint?: boolean;
  /**
   * A bounded scroller: the body scrolls inside the frame (up to `maxHeight`)
   * under a sticky header whose fill is the opaque surface it sits on, with an
   * inset hairline under it. The rounded frame clips the scroller. Use it for
   * long embedded value tables and entry grids, never for a paginated list
   * (the page scrolls those).
   */
  stickyHeader?: boolean;
  /** Height cap of the sticky scroller (any CSS length). Default `24rem`. */
  maxHeight?: string;
  /**
   * For a comparison, value or entry table that scrolls sideways (a phone):
   * the first column stays pinned, opaque in its row's own tint, and the end
   * edge fades while columns continue past it.
   */
  pinFirstColumn?: boolean;
  /** Classes for the rounded frame. */
  frameClassName?: string;
};

/**
 * The embedded table: a table inside a record section or a card (value
 * tables, review readings, a client's tabs, standards' editors). One rounded
 * `border bg-card` frame that clips its content (so a row's hover tint, a
 * sticky header and a scrolled body all follow its corners) around the plain
 * `Table` (hairline rows, no row fill, header without fill unless
 * `headerTint`).
 *
 * ```tsx
 * <TableFrame label="Valores certificados" headerTint stickyHeader maxHeight="20rem">
 *   <TableHeader>…</TableHeader>
 *   <TableBody>…</TableBody>
 * </TableFrame>
 * ```
 *
 * A list page uses `ListFrame` + `DataTable` instead (muted tray, card rows).
 */
export function TableFrame({
  label,
  density,
  headerTint = false,
  stickyHeader = false,
  maxHeight = "24rem",
  pinFirstColumn = false,
  frameClassName,
  ...props
}: TableFrameProps): ReactElement {
  return (
    <div
      data-slot="table-frame"
      data-table-sticky={stickyHeader ? "" : undefined}
      data-table-head-tint={headerTint ? "" : undefined}
      data-table-pin-first={pinFirstColumn ? "" : undefined}
      className={cn(
        "relative min-w-0 overflow-hidden rounded-xl border bg-card bg-clip-padding shadow-xs/5",
        frameClassName,
      )}
    >
      <Table
        variant="default"
        density={density}
        aria-label={label}
        containerClassName={
          stickyHeader ? "overflow-auto scroll-pt-10" : undefined
        }
        containerStyle={stickyHeader ? { maxHeight } : undefined}
        {...props}
      />
    </div>
  );
}
