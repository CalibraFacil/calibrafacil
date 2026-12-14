import type { ComponentProps, ReactElement } from "react";

import { cn } from "../lib/utils";
import { Table, type TableDensity } from "./table";

export type TableFrameProps = Omit<ComponentProps<"table">, "aria-label"> & {
  label: string;
  density?: TableDensity;
  headerTint?: boolean;
  stickyHeader?: boolean;
  maxHeight?: string;
  pinFirstColumn?: boolean;
  frameClassName?: string;
};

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
