import { t } from "@lingui/core/macro";
import {
  createContext,
  useContext,
  useRef,
  useState,
  type Context,
  type ReactElement,
  type ReactNode,
} from "react";

import { cn } from "../lib/utils";
import { SpokenGap } from "./spoken-separator";
import { Tooltip, TooltipPopup, TooltipTrigger } from "./tooltip";

export type TruncateSize = "xs" | "sm" | "md" | "lg";

export const truncateMaxWidthClassName: Record<TruncateSize, string> = {
  xs: "max-w-32",
  sm: "max-w-48",
  md: "max-w-64",
  lg: "max-w-96",
};

export const EMPTY_TABLE_VALUE = "—";

const EmptyCellLabelContext: Context<string | undefined> = createContext<
  string | undefined
>(undefined);

export function EmptyCellLabel({
  label,
  children,
}: {
  label: string | undefined;
  children: ReactNode;
}): ReactElement {
  return (
    <EmptyCellLabelContext.Provider value={label}>
      {children}
    </EmptyCellLabelContext.Provider>
  );
}

export function EmptyValue({ label }: { label?: string }): ReactElement {
  const cellLabel = useContext(EmptyCellLabelContext);
  return (
    <span data-slot="empty-value" className="text-muted-foreground">
      <span aria-hidden>{EMPTY_TABLE_VALUE}</span>
      <span className="sr-only">{label ?? cellLabel ?? t`sem valor`}</span>
    </span>
  );
}

export function TruncatedText({
  children,
  text,
  size = "md",
  className,
}: {
  children: ReactNode;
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
        <>
          <SpokenGap />
          <span
            className={cn(
              "block truncate text-muted-foreground text-xs leading-4",
              truncate ? truncateMaxWidthClassName[truncate] : undefined,
            )}
          >
            {secondary}
          </span>
        </>
      ) : null}
    </span>
  );
}
