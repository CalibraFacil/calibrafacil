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
import { EmptyCellLabel } from "./table-cells";

export type TableVariant = "default" | "card";

export type TableDensity = "compact" | "default" | "rich" | "entry";

export type TableProps = ComponentProps<"table"> & {
  variant?: TableVariant;
  density?: TableDensity;
  render?: useRender.ComponentProps<"div">["render"];
  scrollLabel?: string;
  containerClassName?: string;
  containerStyle?: CSSProperties;
};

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
          "border-t in-data-[variant=card]:border-none bg-transparent font-medium [&>tr]:last:border-b-0",
          className,
        )}
        data-slot="table-footer"
        {...props}
      />
    </TableSectionContext.Provider>
  );
}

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
  numeric?: boolean;
};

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

export function TableCell({
  className,
  numeric,
  wrap,
  empty,
  children,
  ...props
}: ComponentProps<"td"> &
  CellOptions & {
    wrap?: boolean;
    empty?: string;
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
    >
      {empty === undefined ? (
        children
      ) : (
        <EmptyCellLabel label={empty}>{children}</EmptyCellLabel>
      )}
    </td>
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
