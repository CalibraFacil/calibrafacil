import { t } from "@lingui/core/macro";
import { useRef, useState, type ReactElement, type ReactNode } from "react";

import { cn } from "../lib/utils";
import { Tooltip, TooltipPopup, TooltipTrigger } from "./tooltip";

/**
 * The one column max-width scale for truncating cells (instead of a different
 * `max-w-*` per column): `xs` 8rem, `sm` 12rem, `md` 16rem (default), `lg`
 * 24rem.
 */
export type TruncateSize = "xs" | "sm" | "md" | "lg";

export const truncateMaxWidthClassName: Record<TruncateSize, string> = {
  xs: "max-w-32",
  sm: "max-w-48",
  md: "max-w-64",
  lg: "max-w-96",
};

/** The one placeholder for an empty table value. */
export const EMPTY_TABLE_VALUE = "—";

/**
 * "—" for a missing value, with a hidden "sem valor" so a screen reader does
 * not read out a dash.
 */
export function EmptyValue(): ReactElement {
  return (
    <span data-slot="empty-value" className="text-muted-foreground">
      <span aria-hidden>{EMPTY_TABLE_VALUE}</span>
      <span className="sr-only">{t`sem valor`}</span>
    </span>
  );
}

/**
 * One line of free text that truncates at the column's max width; the full
 * text shows in a tooltip, only when it is actually cut. Identifiers, numbers,
 * dates and status never truncate (size their column instead).
 */
export function TruncatedText({
  children,
  text,
  size = "md",
  className,
}: {
  children: ReactNode;
  /** Full text for the tooltip; defaults to `children` when it is a string. */
  text?: string;
  size?: TruncateSize;
  className?: string;
}): ReactElement {
  const ref = useRef<HTMLSpanElement>(null);
  const [open, setOpen] = useState(false);
  const full = text ?? (typeof children === "string" ? children : undefined);
  const classes = cn(
    "block min-w-0 truncate",
    truncateMaxWidthClassName[size],
    className,
  );
  if (!full) {
    return (
      <span data-slot="truncated-text" className={classes}>
        {children}
      </span>
    );
  }
  return (
    <Tooltip
      open={open}
      onOpenChange={(next) => {
        const node = ref.current;
        // Only a cut text needs its tooltip.
        setOpen(next && node !== null && node.scrollWidth > node.clientWidth);
      }}
    >
      <TooltipTrigger
        render={
          <span ref={ref} data-slot="truncated-text" className={classes} />
        }
      >
        {children}
      </TooltipTrigger>
      <TooltipPopup className="max-w-96">{full}</TooltipPopup>
    </Tooltip>
  );
}

/**
 * The cell of a `rich` row: a 14/20 primary line over a 12/16 muted line,
 * each on one line. Pass `truncate` to cut both at a scale width (the primary
 * keeps its tooltip); identifiers should not truncate.
 */
export function TwoLineCell({
  primary,
  secondary,
  truncate,
  className,
}: {
  primary: ReactNode;
  secondary?: ReactNode;
  truncate?: TruncateSize;
  className?: string;
}): ReactElement {
  return (
    <span
      data-slot="two-line-cell"
      className={cn("flex min-w-0 flex-col", className)}
    >
      {truncate ? (
        <TruncatedText size={truncate} className="leading-5">
          {primary}
        </TruncatedText>
      ) : (
        <span className="block leading-5">{primary}</span>
      )}
      {secondary !== undefined && secondary !== null ? (
        <span
          className={cn(
            "block truncate text-muted-foreground text-xs leading-4",
            truncate ? truncateMaxWidthClassName[truncate] : undefined,
          )}
        >
          {secondary}
        </span>
      ) : null}
    </span>
  );
}
