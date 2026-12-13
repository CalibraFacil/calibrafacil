import { t } from "@lingui/core/macro";
import { mergeProps } from "@base-ui/react/merge-props";
import { useRender } from "@base-ui/react/use-render";
import {
  createContext,
  useCallback,
  useContext,
  type ComponentProps,
  type CSSProperties,
  type ReactElement,
  type ReactNode,
} from "react";
import { observeOverflowEdges } from "../lib/overflow-edges";
import { cn } from "../lib/utils";

export type TableVariant = "default" | "card";

/**
 * Row height per table type, set with `data-density` (`density` props) and
 * read by the cells as CSS variables (packages/ui/src/styles/tables.css; see
 * "Tables" in docs/architecture/shared-ui-package.md):
 * - `compact`: 32 px rows and header, 13 px body, 12 px header (logs, long read-only summaries);
 * - `default`: 40 px (stock coss; one-line registers, value tables);
 * - `rich`: 56 px rows (two lines: 14/20 primary + 12/16 muted), 40 px header;
 * - `entry`: 40 px rows with a pointer, 48 px on touch (editable grids, inputs 32/44 px).
 */
export type TableDensity = "compact" | "default" | "rich" | "entry";

export type TableProps = ComponentProps<"table"> & {
  variant?: TableVariant;
  /** Row height token; omit to inherit the enclosing frame's. */
  density?: TableDensity;
  render?: useRender.ComponentProps<"div">["render"];
  /**
   * Accessible name of the scroll container, a `region` landmark. Defaults to
   * the table's `aria-label`, else "Tabela". While the content overflows the
   * container also becomes focusable, so a keyboard user can scroll it with
   * the arrow keys.
   */
  scrollLabel?: string;
  /** Classes for the scroll container (the `table-container` div). */
  containerClassName?: string;
  /** Inline style of the scroll container (a `TableFrame`'s height cap). */
  containerStyle?: CSSProperties;
};

/**
 * Names the container as a region, makes it focusable only while its content
 * overflows (a table that fits stays out of the tab order), and marks the
 * edges its columns continue past (`data-overflow-start` / `-end`: the edge
 * fades, a pinned first column draws its end hairline; tables.css).
 */
function observeScrollable(node: HTMLDivElement) {
  return observeOverflowEdges(node, ({ x, y }) => {
    if (x || y) node.tabIndex = 0;
    else node.removeAttribute("tabindex");
  });
}

export function Table({
  className,
  variant = "default",
  density,
  render,
  scrollLabel,
  containerClassName,
  containerStyle,
  children,
  ...props
}: TableProps): ReactElement {
  const containerRef = useCallback(
    (node: HTMLDivElement | null) =>
      node ? observeScrollable(node) : undefined,
    [],
  );
  const regionLabel = scrollLabel ?? props["aria-label"] ?? t`Tabela`;
  const defaultProps = {
    children: (
      <table
        className={cn(
          "w-full caption-bottom in-data-[variant=card]:border-separate in-data-[variant=card]:border-spacing-0 leading-5",
          className,
        )}
        data-slot="table"
        {...props}
      >
        {children}
      </table>
    ),
    className: cn(
      "relative w-full overflow-x-auto outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset",
      containerClassName,
    ),
    style: containerStyle,
    role: "region",
    "aria-label": regionLabel,
    "data-slot": "table-container",
    "data-variant": variant,
    "data-density": density,
  };

  return useRender({
    defaultTagName: "div",
    props: mergeProps<"div">(defaultProps, {}),
    render,
    ref: containerRef,
  });
}

type TableSection = "head" | "body" | "foot";

const TableSectionContext = createContext<TableSection>("body");

export function TableHeader({
  className,
  ...props
}: ComponentProps<"thead">): ReactElement {
  return (
    <TableSectionContext.Provider value="head">
      <thead
        className={cn("[&_tr]:border-b", className)}
        data-slot="table-header"
        {...props}
      />
    </TableSectionContext.Provider>
  );
}

export function TableBody({
  className,
  ...props
}: ComponentProps<"tbody">): ReactElement {
  return (
    <TableSectionContext.Provider value="body">
      <tbody
        className={cn(
          // The card variant's body (one opaque rounded card of hairline rows,
          // the corners painted on the corner cells, the 2 %/4 % hover and
          // selected tints) is plain CSS in tables.css.
          "relative in-data-[variant=card]:rounded-xl in-data-[variant=card]:shadow-xs/5 before:pointer-events-none before:absolute before:inset-px not-in-data-[variant=card]:before:hidden before:rounded-[calc(var(--radius-xl)-1px)] before:shadow-[0_1px_--theme(--color-black/4%)] dark:before:shadow-[0_-1px_--theme(--color-white/8%)] [&_tr:last-child]:border-0",
          className,
        )}
        data-slot="table-body"
        {...props}
      />
    </TableSectionContext.Provider>
  );
}

export function TableFooter({
  className,
  ...props
}: ComponentProps<"tfoot">): ReactElement {
  return (
    <TableSectionContext.Provider value="foot">
      <tfoot
        className={cn(
          // The default variant's 2 % footer tint is in tables.css.
          "border-t in-data-[variant=card]:border-none bg-transparent font-medium [&>tr]:last:border-b-0",
          className,
        )}
        data-slot="table-footer"
        {...props}
      />
    </TableSectionContext.Provider>
  );
}

/**
 * A row. The default variant tints a hovered/selected row 2 %/4 % over
 * `--table-surface` (the page background; a `TableFrame` sets it to the
 * card), so the step is the same on whichever surface the table sits on; the
 * card variant tints its cells. Both live in tables.css.
 */
export function TableRow({
  className,
  ...props
}: ComponentProps<"tr">): ReactElement {
  return (
    <tr
      className={cn("relative border-b", className)}
      data-slot="table-row"
      {...props}
    />
  );
}

type CellOptions = {
  /**
   * A number column: right-aligned, header and cells alike (`data-numeric`).
   * Tables already set tabular figures for every cell (tokens.css).
   */
  numeric?: boolean;
};

/**
 * A header cell: stock coss (no fill, muted, sentence case), its height and
 * size from the density tokens. `scope` defaults to `col` in a `TableHeader`
 * and `row` in a body or footer (a row header).
 */
export function TableHead({
  className,
  numeric,
  scope,
  ...props
}: ComponentProps<"th"> & CellOptions): ReactElement {
  const section = useContext(TableSectionContext);
  return (
    <th
      className={cn(
        "whitespace-nowrap px-2.5 text-start align-middle font-medium text-muted-foreground leading-none data-numeric:text-end has-[[role=checkbox]]:w-px last:has-[[role=checkbox]]:ps-0 first:has-[[role=checkbox]]:pe-0",
        className,
      )}
      data-numeric={numeric ? "" : undefined}
      data-slot="table-head"
      scope={scope ?? (section === "head" ? "col" : "row")}
      {...props}
    />
  );
}

/**
 * A body cell. One line (stock `whitespace-nowrap`); `wrap` opts a cell into
 * wrapping (`data-wrap`), which makes its row taller than its siblings, so use
 * it only where the table's rows may vary (a notes column in a detail table).
 */
export function TableCell({
  className,
  numeric,
  wrap,
  ...props
}: ComponentProps<"td"> &
  CellOptions & {
    /** Lets the text wrap (`data-wrap`); cells stay on one line otherwise. */
    wrap?: boolean;
  }): ReactElement {
  return (
    <td
      className={cn(
        "whitespace-nowrap bg-clip-padding px-2.5 in-data-[slot=table-footer]:py-3.5 align-middle data-wrap:whitespace-normal data-numeric:text-end in-data-[variant=card]:first:ps-[calc(--spacing(2.5)-1px)] in-data-[variant=card]:last:pe-[calc(--spacing(2.5)-1px)] has-[[role=checkbox]]:w-px last:has-[[role=checkbox]]:ps-0 first:has-[[role=checkbox]]:pe-0",
        className,
      )}
      data-numeric={numeric ? "" : undefined}
      data-wrap={wrap ? "" : undefined}
      data-slot="table-cell"
      {...props}
    />
  );
}

export function TableCaption({
  className,
  ...props
}: ComponentProps<"caption">): ReactElement {
  return (
    <caption
      className={cn(
        "in-data-[variant=card]:my-4 mt-4 text-muted-foreground text-sm",
        className,
      )}
      data-slot="table-caption"
      {...props}
    />
  );
}

/**
 * Takes the place of a table's body when there is nothing to list: no data
 * yet, no results for the filters, an error. It is the same opaque card the
 * rows would be (`rounded-xl border bg-card`), so inside a `ListFrame` the
 * tray holds one card either way, never a box inside a box. Put an
 * `EmptyState` (or plain text) inside; it replaces the headers too, so a
 * screen reader is not told about an empty table first.
 */
export function TableState({
  className,
  children,
  ...props
}: ComponentProps<"div"> & { children?: ReactNode }): ReactElement {
  return (
    <div
      className={cn(
        "relative rounded-xl border bg-card bg-clip-padding shadow-xs/5 before:pointer-events-none before:absolute before:inset-0 before:rounded-[calc(var(--radius-xl)-1px)] before:shadow-[0_1px_--theme(--color-black/4%)] dark:before:shadow-[0_-1px_--theme(--color-white/8%)]",
        className,
      )}
      data-slot="table-state"
      {...props}
    >
      {children}
    </div>
  );
}
