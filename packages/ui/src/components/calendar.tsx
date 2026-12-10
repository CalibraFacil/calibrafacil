import { formatLocalDay } from "@calibra-facil/shared/format";
import {
  ArrowLeft01Icon,
  ArrowRight01Icon,
  UnfoldMoreIcon,
} from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { ptBR } from "date-fns/locale";
import type { ComponentProps, ReactElement } from "react";
import {
  type ClassNames,
  type CustomComponents,
  DayPicker,
  getDefaultClassNames,
} from "react-day-picker";

import { cn } from "../lib/utils";

/*
 * coss/ui calendar on react-day-picker v10 (coss targets `@daypicker/react`;
 * the repo keeps react-day-picker). Adapted: pt-BR by default, Hugeicons
 * chevrons, and stable module-level components.
 */

const buttonClassNames =
  "relative flex size-(--cell-size) text-base sm:text-sm items-center justify-center rounded-lg text-foreground not-in-data-selected:hover:bg-accent disabled:pointer-events-none disabled:opacity-64 [&_svg:not([class*='opacity-'])]:opacity-80 [&_svg:not([class*='size-'])]:size-4.5 sm:[&_svg:not([class*='size-'])]:size-4 [&_svg]:pointer-events-none [&_svg]:shrink-0";

const COSS_CLASS_NAMES: Partial<ClassNames> = {
  button_next: buttonClassNames,
  button_previous: buttonClassNames,
  caption_label:
    "text-base sm:text-sm font-medium flex items-center gap-2 h-full",
  day: "size-(--cell-size) text-sm py-px",
  day_button: cn(
    buttonClassNames,
    "in-data-disabled:pointer-events-none in-[.range-middle]:rounded-none in-[.range-end:not(.range-start)]:rounded-s-none in-[.range-start:not(.range-end)]:rounded-e-none in-[.range-middle]:in-data-selected:bg-accent in-data-selected:bg-primary in-[.range-middle]:in-data-selected:text-foreground in-data-disabled:text-muted-foreground/72 in-data-outside:text-muted-foreground/72 in-data-selected:in-data-outside:text-primary-foreground in-data-selected:text-primary-foreground in-data-disabled:line-through outline-none in-[[data-selected]:not(.range-middle)]:transition-[border-radius,box-shadow] focus-visible:z-1 focus-visible:ring-[3px] focus-visible:ring-ring/50",
  ),
  dropdown: "absolute bg-popover inset-0 opacity-0",
  dropdown_root:
    "relative has-focus:border-ring has-focus:ring-ring/50 has-focus:ring-[3px] border border-input shadow-xs/5 rounded-lg px-[calc(--spacing(3)-1px)] h-9 sm:h-8 [&_svg:not([class*='opacity-'])]:opacity-80 [&_svg:not([class*='size-'])]:size-4.5 sm:[&_svg:not([class*='size-'])]:size-4 [&_svg]:pointer-events-none [&_svg]:-me-1",
  dropdowns:
    "w-full flex items-center text-base sm:text-sm justify-center h-(--cell-size) gap-1.5 *:[span]:font-medium",
  hidden: "invisible",
  month: "w-full",
  month_caption:
    "relative mx-(--cell-size) px-1 mb-1 flex h-(--cell-size) items-center justify-center z-2",
  months: "relative flex flex-col sm:flex-row gap-2",
  nav: "absolute top-0 flex w-full justify-between z-1",
  outside:
    "text-muted-foreground data-selected:bg-accent/50 data-selected:text-muted-foreground",
  range_end: "range-end",
  range_middle: "range-middle",
  range_start: "range-start",
  today:
    "*:after:pointer-events-none *:after:absolute *:after:bottom-1 *:after:start-1/2 *:after:z-1 *:after:size-[3px] *:after:-translate-x-1/2 *:after:rounded-full *:after:bg-primary [&[data-selected]:not(.range-middle)>*]:after:bg-background [&[data-disabled]>*]:after:bg-foreground/30",
  week_number:
    "size-(--cell-size) p-0 text-xs font-medium text-muted-foreground/72",
  weekday:
    "size-(--cell-size) p-0 text-xs font-medium text-muted-foreground/72",
};

const CLASS_NAME_KEYS = getDefaultClassNames();

function isClassNameKey(key: string): key is keyof ClassNames {
  return key in CLASS_NAME_KEYS;
}

/** coss defaults plus the caller's classes for the same part. */
function mergeClassNames(user: Partial<ClassNames> | undefined) {
  const merged: Partial<ClassNames> = { ...COSS_CLASS_NAMES };
  for (const [key, value] of Object.entries(user ?? {})) {
    if (value === undefined || !isClassNameKey(key)) continue;
    merged[key] = cn(COSS_CLASS_NAMES[key], value);
  }
  return merged;
}

// react-day-picker renders `components.*` as element types, so these must be
// stable module-level components: defining them inline in Calendar's render
// gave DayPicker a new type every render, remounting the grid and dropping
// focus/state.
function CalendarRoot({
  className,
  rootRef,
  ...props
}: ComponentProps<CustomComponents["Root"]>): ReactElement {
  return (
    <div className={className} data-slot="calendar" ref={rootRef} {...props} />
  );
}

function CalendarChevron({
  className,
  orientation,
}: ComponentProps<CustomComponents["Chevron"]>): ReactElement {
  if (orientation === "left" || orientation === "right") {
    return (
      <HugeiconsIcon
        aria-hidden="true"
        className={cn(className, "rtl:rotate-180")}
        icon={orientation === "left" ? ArrowLeft01Icon : ArrowRight01Icon}
        strokeWidth={2}
      />
    );
  }

  return (
    <HugeiconsIcon
      aria-hidden="true"
      className={className}
      icon={UnfoldMoreIcon}
      strokeWidth={2}
    />
  );
}

function Calendar({
  className,
  classNames,
  fixedWeeks = true,
  showOutsideDays = true,
  // The product is pt-BR throughout, so the calendar defaults to it instead of
  // react-day-picker's en-US: month caption, weekday initials and the
  // Sunday-first week all follow the locale. Overridable per instance.
  locale = ptBR,
  components,
  formatters,
  ...props
}: ComponentProps<typeof DayPicker>): ReactElement {
  return (
    <DayPicker
      className={cn(
        "w-fit p-2 [--cell-size:--spacing(10)] sm:[--cell-size:--spacing(9)]",
        className,
      )}
      classNames={mergeClassNames(classNames)}
      components={{
        Chevron: CalendarChevron,
        Root: CalendarRoot,
        ...components,
      }}
      fixedWeeks={fixedWeeks}
      formatters={{
        // 'default' resolves to the browser locale (en-US on most machines),
        // which is what leaked "August 2026" into the pt-BR UI.
        formatMonthDropdown: (date) => formatLocalDay(date, "month"),
        ...formatters,
      }}
      locale={locale}
      showOutsideDays={showOutsideDays}
      {...props}
    />
  );
}

export { Calendar };
