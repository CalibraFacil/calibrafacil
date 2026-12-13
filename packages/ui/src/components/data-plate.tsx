/**
 * DataPlate: the header card of an identity record (instrument, standard,
 * certificate, method, customer), and `DataPlateStrip`, the one-line meta row
 * of the bench header.
 *
 * A coss `Card`: a title row (the type icon in a soft tile, the title, the
 * status and revision slots) above a details grid with no inner borders.
 * `variant="plain"` drops the card chrome (border, shadow, padding, radius):
 * use it inside something that is already a card, such as a `Peek` drawer or a
 * sheet, so a card never sits inside a card.
 * Labels are sentence-case muted sans; values are sans unless they are codes,
 * serials or readings (`mono`). Real data only (spec §5, §7.2).
 *
 * Kept light on purpose (React, `cn`, the status tones and the coss `Card`,
 * whose only dependency is Base UI's `useRender`): the portal renders it in
 * its initial graph. Status and revision are slots, so the plate never
 * imports a badge or tooltip.
 */

import { t } from "@lingui/core/macro";
import type { SignalTone } from "@calibra-facil/shared/status-vocabulary";
import type { ComponentProps, ReactNode } from "react";

import { STATUS_TONE } from "../lib/status-tone";
import { cn } from "../lib/utils";
import { Card } from "./card";
import {
  type CssVarStyle,
  ICON_TILE_CLASS,
  LABEL_CLASS,
  MONO_CLASS,
} from "./record-styles";

export type DataPlateProps = Omit<ComponentProps<"section">, "title"> & {
  /**
   * Accessible name of the plate (`aria-label`), e.g. "Placa do instrumento".
   * Required: a screen reader lands on a named group, not a bare grid.
   */
  label: string;
  /** Type glyph (a metrology icon), shown in a soft tile before the title. */
  icon?: ReactNode;
  /**
   * `card` (default): the coss card. `plain`: no border, shadow, radius or
   * padding, for use inside a `Peek`, a sheet or any other card.
   */
  variant?: "card" | "plain";
  /** Optional title of the card (a name or a code). */
  title?: ReactNode;
  /** Status slot (a `StatusBadge`), right of the title. */
  status?: ReactNode;
  /** Revision slot (`RevisionStamp`), right of the title. */
  stamp?: ReactNode;
  /**
   * The most columns the details grid uses. Columns are never narrower than
   * 8 rem, so a narrow plate (a peek, a phone) wraps to fewer. Default: as
   * many 8 rem columns as fit.
   */
  columns?: number;
  /** Fields: `DataPlateField` elements. */
  children: ReactNode;
};

export function DataPlate({
  label,
  icon,
  title,
  status,
  stamp,
  columns,
  variant = "card",
  className,
  children,
  style,
  ref,
  ...props
}: DataPlateProps) {
  const hasHeading =
    title !== undefined || status !== undefined || stamp !== undefined;
  const gridStyle: CssVarStyle | undefined =
    columns === undefined ? undefined : { "--plate-cols": String(columns) };
  const iconTile =
    icon === undefined ? null : (
      <div
        aria-hidden="true"
        className={ICON_TILE_CLASS}
        data-slot="data-plate-icon"
      >
        {icon}
      </div>
    );

  const content = (
    <>
      {hasHeading ? (
        <div className="flex items-start gap-3" data-slot="data-plate-heading">
          {iconTile}
          <div className="flex min-h-9 min-w-0 flex-1 flex-wrap content-center items-center gap-x-3 gap-y-1.5">
            {title === undefined ? null : (
              <div className="min-w-0 flex-[1_1_12rem] truncate font-semibold text-base leading-6">
                {title}
              </div>
            )}
            {status === undefined && stamp === undefined ? null : (
              <div className="flex shrink-0 flex-wrap items-center gap-1.5 @xl/plate:ms-auto">
                {status}
                {stamp}
              </div>
            )}
          </div>
        </div>
      ) : null}
      <div className="flex items-start gap-4">
        {hasHeading ? null : iconTile}
        <dl
          className={cn(
            "grid min-w-0 flex-1 gap-x-6 gap-y-4",
            columns === undefined
              ? "grid-cols-[repeat(auto-fill,minmax(8rem,1fr))]"
              : "grid-cols-[repeat(auto-fill,minmax(max(8rem,calc((100%-(var(--plate-cols)-1)*1.5rem)/var(--plate-cols))),1fr))]",
          )}
          data-slot="data-plate-grid"
          style={gridStyle}
        >
          {children}
        </dl>
      </div>
    </>
  );

  if (variant === "plain") {
    return (
      <section
        aria-label={label}
        className={cn("@container/plate flex flex-col gap-5", className)}
        data-slot="data-plate"
        data-variant="plain"
        ref={ref}
        style={style}
        {...props}
      >
        {content}
      </section>
    );
  }

  return (
    <Card
      aria-label={label}
      className={cn("@container/plate gap-5 p-4 sm:p-6", className)}
      data-slot="data-plate"
      // The section takes the ref: the Card's own ref type is a div's.
      render={<section ref={ref} />}
      style={style}
      {...props}
    >
      {content}
    </Card>
  );
}

export type DataPlateFieldProps = Omit<ComponentProps<"div">, "children"> & {
  /** The label, in sentence case ("Nº de série"). */
  label: ReactNode;
  /** The value. `null`/`undefined`/`""` renders "—" (named "não informado"). */
  children?: ReactNode;
  /** Codes, serials, readings, units: Geist Mono with tabular figures. */
  mono?: boolean;
  /** Status tone for the value text (e.g. a due date that is late). */
  tone?: SignalTone;
  /** Columns the field spans once the plate is wide enough (32 rem). */
  span?: number;
  /** Let a long value wrap instead of truncating with an ellipsis. */
  wrap?: boolean;
};

/** One label / value pair of a {@link DataPlate}. */
export function DataPlateField({
  label,
  children,
  mono = false,
  tone,
  span,
  wrap = false,
  className,
  style,
  ...props
}: DataPlateFieldProps) {
  const empty = children === undefined || children === null || children === "";
  const spanStyle: CssVarStyle | undefined =
    span === undefined || span <= 1
      ? undefined
      : { "--field-span": String(span) };

  return (
    <div
      className={cn(
        "flex min-w-0 flex-col gap-1",
        span !== undefined &&
          span > 1 &&
          "@lg/plate:[grid-column:span_var(--field-span)]",
        className,
      )}
      data-slot="data-plate-field"
      style={spanStyle === undefined ? style : { ...style, ...spanStyle }}
      {...props}
    >
      <dt className={cn(LABEL_CLASS, "truncate")}>{label}</dt>
      <dd
        className={cn(
          "text-sm leading-5",
          mono && MONO_CLASS,
          wrap ? "break-words" : "truncate",
          tone === undefined ? "text-foreground" : STATUS_TONE[tone].text,
          tone !== undefined && "font-medium",
          empty && "text-muted-foreground/72",
        )}
        title={!wrap && typeof children === "string" ? children : undefined}
      >
        {empty ? (
          <>
            <span aria-hidden="true">—</span>
            <span className="sr-only">{t`não informado`}</span>
          </>
        ) : (
          children
        )}
      </dd>
    </div>
  );
}

export type DataPlateStripProps = Omit<ComponentProps<"dl">, "children"> & {
  /** Segments of the strip, left to right. */
  items: ReadonlyArray<{
    /** Stable key. */
    id: string;
    /** Visually hidden key (the strip shows values only), e.g. "Calibração". */
    label: string;
    value: ReactNode;
    /** Bold the segment (the one that changes while working, e.g. the point). */
    emphasis?: boolean;
    /** A code or reading: Geist Mono with tabular figures. */
    mono?: boolean;
    /** Leave it out under `sm`, where the strip would wrap to many lines. */
    hideOnPhone?: boolean;
  }>;
};

/**
 * The one-line meta row of the bench header
 * (`CAL-2026-0125 · Manômetro PAQ-0042 · PT-014 rev.3 · Ponto 3/11`). Values
 * are separated by small dots; the keys are visually hidden but read by
 * screen readers. Wraps instead of scrolling sideways: each separator sits in
 * the gap before its segment and the row clips its start, so no wrapped line
 * starts with a dot.
 */
export function DataPlateStrip({
  items,
  className,
  ...props
}: DataPlateStripProps) {
  return (
    <dl
      className={cn(
        "flex min-w-0 flex-wrap items-center gap-x-5 gap-y-1 overflow-hidden text-muted-foreground text-sm leading-5",
        className,
      )}
      data-slot="data-plate-strip"
      {...props}
    >
      {items.map((item, index) => (
        <div
          className={cn(
            "relative flex items-center whitespace-nowrap",
            index > 0 &&
              "before:absolute before:-start-[calc(0.625rem+1.5px)] before:top-1/2 before:size-[3px] before:-translate-y-1/2 before:rounded-full before:bg-muted-foreground/48",
            item.hideOnPhone && "max-sm:hidden",
          )}
          key={item.id}
        >
          <dt className="sr-only">{item.label}</dt>
          <dd
            className={cn(
              item.mono && MONO_CLASS,
              item.emphasis && "font-semibold text-foreground",
            )}
          >
            {item.value}
          </dd>
        </div>
      ))}
    </dl>
  );
}
