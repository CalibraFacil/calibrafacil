import { mergeProps } from "@base-ui/react/merge-props";
import { useRender } from "@base-ui/react/use-render";
import type { SignalTone } from "@calibra-facil/shared/status-vocabulary";
import type { LucideIcon } from "lucide-react";
import { Children, type ComponentProps, type ReactNode } from "react";

import { STATUS_TONE } from "../lib/status-tone";
import { cn } from "../lib/utils";

export type SignalTileProps = Omit<
  useRender.ComponentProps<"div">,
  "children"
> & {
  label: ReactNode;
  value: ReactNode;
  hint?: ReactNode;
  delta?: { label: ReactNode; tone?: SignalTone };
  icon?: LucideIcon;
  tone?: SignalTone;
};

export function SignalTile({
  label,
  value,
  hint,
  delta,
  icon: Icon,
  tone = "neutral",
  className,
  render,
  ...props
}: SignalTileProps) {
  const toneClasses = STATUS_TONE[tone];
  const defaultProps = {
    "data-slot": "signal-tile",
    "data-tone": tone,
    className: cn(
      "group/tile relative flex min-w-0 flex-col gap-1.5 rounded-xl border bg-card p-3.5 not-dark:bg-clip-padding text-card-foreground shadow-xs/5 outline-none sm:p-4",
      toneClasses.tile,
      "in-data-[slot=stat-strip]:rounded-none in-data-[slot=stat-strip]:border-border in-data-[slot=stat-strip]:bg-card in-data-[slot=stat-strip]:shadow-none",
      render &&
        "transition-colors hover:bg-accent/40 in-data-[slot=stat-strip]:hover:bg-[color-mix(in_srgb,var(--card),var(--color-black)_2%)] focus-visible:z-10 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset dark:in-data-[slot=stat-strip]:hover:bg-[color-mix(in_srgb,var(--card),var(--color-white)_3%)]",
      className,
    ),
    children: (
      <>
        <span className="flex min-h-5 items-center justify-between gap-2">
          <span className="flex min-w-0 items-center gap-1.5 font-medium text-muted-foreground text-xs sm:text-sm">
            {tone !== "neutral" ? (
              <span
                aria-hidden
                className={cn(
                  "hidden size-1.5 shrink-0 rounded-full in-data-[slot=stat-strip]:inline-block",
                  toneClasses.dot,
                )}
              />
            ) : null}
            <span className="line-clamp-2 min-w-0">{label}</span>
          </span>
          {delta ? (
            <span
              className={cn(
                "shrink-0 font-medium text-xs tabular-nums",
                STATUS_TONE[delta.tone ?? "neutral"].text,
              )}
            >
              {delta.label}
            </span>
          ) : Icon ? (
            <Icon
              aria-hidden
              className={cn("size-4 shrink-0", toneClasses.icon)}
            />
          ) : null}
        </span>
        <span
          className={cn(
            "font-mono font-semibold text-xl leading-none tracking-tight tabular-nums sm:text-2xl",
            toneClasses.value,
          )}
        >
          {value}
        </span>
        {hint ? (
          <span
            title={typeof hint === "string" ? hint : undefined}
            className="line-clamp-2 min-w-0 text-pretty text-muted-foreground text-xs tabular-nums"
          >
            {hint}
          </span>
        ) : null}
      </>
    ),
  };

  return useRender({
    defaultTagName: "div",
    props: mergeProps<"div">(defaultProps, props),
    render,
  });
}

type StatStripColumns = 2 | 3 | 4 | 5 | 6;

const COLUMN_STEPS: ReadonlyArray<StatStripColumns> = [2, 3, 4, 5, 6];

const COLUMN_CLASS = {
  2: "",
  3: "@md:grid-cols-3",
  4: "@3xl:grid-cols-4",
  5: "@md:grid-cols-3 @3xl:grid-cols-5",
  6: "@md:grid-cols-3 @4xl:grid-cols-6",
} satisfies Record<StatStripColumns, string>;

export function StatStrip({
  columns = 4,
  className,
  children,
  ...props
}: ComponentProps<"div"> & { columns?: StatStripColumns }) {
  const cells = Children.toArray(children).length;
  const fitting = COLUMN_STEPS.filter(
    (step) => step <= Math.min(columns, Math.max(cells, 2)),
  );
  const effectiveColumns = fitting[fitting.length - 1];
  return (
    <div
      data-slot="stat-strip"
      className={cn(
        "@container overflow-hidden rounded-2xl border bg-card not-dark:bg-clip-padding shadow-xs/5",
        className,
      )}
      {...props}
    >
      <div
        data-slot="stat-strip-grid"
        data-columns={effectiveColumns ?? columns}
        className={cn(
          "-me-px -mb-px grid grid-cols-2",
          "*:border-border *:border-e *:border-b *:border-t-0 *:border-s-0",
          "@max-md:*:last:odd:col-span-2",
          COLUMN_CLASS[effectiveColumns ?? columns],
        )}
      >
        {children}
      </div>
    </div>
  );
}
