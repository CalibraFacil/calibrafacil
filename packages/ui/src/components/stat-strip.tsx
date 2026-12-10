import { mergeProps } from "@base-ui/react/merge-props";
import { useRender } from "@base-ui/react/use-render";
import type { SignalTone } from "@calibra-facil/shared/status-vocabulary";
import { HugeiconsIcon, type IconSvgElement } from "@hugeicons/react";
import { Children, type ComponentProps, type ReactNode } from "react";

import { STATUS_TONE } from "../lib/status-tone";
import { cn } from "../lib/utils";

export type SignalTileProps = Omit<
  useRender.ComponentProps<"div">,
  "children"
> & {
  label: ReactNode;
  value: ReactNode;
  /** Sub-line under the value: context, a unit, "em 30 dias". */
  hint?: ReactNode;
  /** A change next to the label ("+12", "−3%"), painted by its own tone. */
  delta?: { label: ReactNode; tone?: SignalTone };
  /** Top-right glyph, painted by the tile's tone. Ignored when `delta` is set. */
  icon?: IconSvgElement;
  /**
   * Paints the value (and icon). Standalone, a non-neutral tone also tints the
   * tile; inside a `StatStrip` the tile stays plain and a dot marks the tone.
   */
  tone?: SignalTone;
};

/**
 * A KPI tile: quiet label, large tabular value, optional sub-line and delta.
 * Pass `render={<Link to="…" />}` to make the whole tile a link to the list it
 * summarises (it then gets a hover state and a focus ring).
 */
export function SignalTile({
  label,
  value,
  hint,
  delta,
  icon,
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
      // Inside a strip: no radius, shadow or tint, and only the trailing and
      // bottom hairlines (the strip's grid sets those on every cell).
      "in-data-[slot=stat-strip]:rounded-none in-data-[slot=stat-strip]:border-border in-data-[slot=stat-strip]:bg-card in-data-[slot=stat-strip]:shadow-none",
      render &&
        "transition-colors hover:bg-accent/40 in-data-[slot=stat-strip]:hover:bg-[color-mix(in_srgb,var(--card),var(--color-black)_2%)] focus-visible:z-10 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset dark:in-data-[slot=stat-strip]:hover:bg-[color-mix(in_srgb,var(--card),var(--color-white)_3%)]",
      className,
    ),
    children: (
      <>
        {/* Spans only: the tile may render as a <button>, whose content
            model allows phrasing content (no <div>). */}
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
          ) : icon ? (
            <HugeiconsIcon
              icon={icon}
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
            // Two lines before it clips; a plain-text hint keeps its full
            // wording in the tooltip.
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

// Container queries, not viewport breakpoints: a strip in a detail page's main
// column (sidebar + rail) can be ~330px wide on a 1024px screen, where a
// viewport `sm:grid-cols-3` clipped the values. A tile needs ~150px (~190px
// for a currency value such as "R$ 1.250.430,00"), so a step applies once the
// strip itself is wide enough for it (@md 448px, @3xl 768px, @4xl 896px).
const COLUMN_CLASS = {
  2: "",
  3: "@md:grid-cols-3",
  4: "@3xl:grid-cols-4",
  5: "@md:grid-cols-3 @3xl:grid-cols-5",
  6: "@md:grid-cols-3 @4xl:grid-cols-6",
} satisfies Record<StatStripColumns, string>;

/**
 * A row of `SignalTile`s in one bordered card with hairline dividers, like
 * the KPI strip of a SaaS overview. Two columns while the strip is narrow (an
 * odd last tile spans both), `columns` once the strip itself is wide enough. Use it only when the numbers inform
 * a decision on the page below; three or four tiles read best.
 *
 * `columns` is a maximum: with fewer children the strip uses one column per
 * child (three tiles with `columns={4}` fill three equal columns, no empty
 * track). Every cell draws its own trailing and bottom hairline, and the grid
 * sits one pixel past the card's right and bottom edges so the outermost
 * hairlines are clipped. The strip itself is `bg-card`, so a row the tiles
 * cannot fill at a step (five tiles on the three-column `@md` row) stays
 * plain card: there are no gap-painted cells. Any direct child is a cell
 * (skeletons included).
 *
 * ```tsx
 * <StatStrip columns={4}>
 *   <SignalTile label="Atrasadas" value={3} tone="critical" render={<Link to="…" />} />
 *   …
 * </StatStrip>
 * ```
 */
export function StatStrip({
  columns = 4,
  className,
  children,
  ...props
}: ComponentProps<"div"> & { columns?: StatStripColumns }) {
  const cells = Children.toArray(children).length;
  // The widest step that fits both the cap and the tile count (the steps are
  // ascending). A plain filter, not `findLast`: the portal targets ES2022.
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
