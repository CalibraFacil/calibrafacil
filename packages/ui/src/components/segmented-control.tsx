import { cn } from "../lib/utils";

/**
 * coss/ui segmented-control styling, shared with `Tabs` (whose default list is
 * a segmented control with a sliding indicator).
 */
export type SegmentedControlSize = "default" | "lg" | "sm";

export const segmentedControlItemSizeClassNames: Record<
  SegmentedControlSize,
  string
> = {
  default: "h-8.5 px-[calc(--spacing(2.5)-1px)] sm:h-7.5",
  lg: "h-9.5 px-[calc(--spacing(3)-1px)] sm:h-8.5",
  sm: "h-7.5 px-[calc(--spacing(2)-1px)] sm:h-6.5",
};

export const segmentedControlItemLayoutClassName =
  "gap-1.5 [&_svg:not([class*='opacity-'])]:opacity-80 [&_svg:not([class*='size-'])]:size-4.5 sm:[&_svg:not([class*='size-'])]:size-4 [&_svg]:pointer-events-none [&_svg]:-mx-0.5 [&_svg]:shrink-0";

export const segmentedControlIndicatorSurfaceClassName =
  "rounded-md bg-background shadow-sm/5 dark:bg-input";

type SegmentedControlOption<TValue extends string> = {
  value: TValue;
  label: string;
};

/**
 * A binary/few-option mode selector ("pick one of N", not on/off). Built on
 * native radio inputs so keyboard navigation (arrow keys), focus, and
 * single-select semantics come for free and accessibly — no effects, no JS state.
 * Styled as the coss/ui segmented control: a muted track and a raised,
 * shadow-xs segment for the checked option.
 */
function SegmentedControl<TValue extends string>({
  name,
  value,
  onValueChange,
  options,
  disabled,
  size = "default",
  className,
  "aria-labelledby": ariaLabelledBy,
}: {
  name: string;
  value: TValue;
  onValueChange: (value: TValue) => void;
  options: ReadonlyArray<SegmentedControlOption<TValue>>;
  disabled?: boolean;
  size?: SegmentedControlSize;
  className?: string;
  "aria-labelledby"?: string;
}) {
  return (
    <div
      role="radiogroup"
      aria-labelledby={ariaLabelledBy}
      data-slot="segmented-control"
      data-size={size}
      className={cn(
        // w-fit so it hugs its segments even inside a stretching flex column.
        "relative z-0 inline-flex w-fit items-center justify-center gap-0.5 rounded-lg bg-muted p-0.5",
        disabled && "cursor-not-allowed opacity-64",
        className,
      )}
    >
      {options.map((option) => {
        const checked = option.value === value;
        return (
          <label
            key={option.value}
            data-slot="segmented-control-item"
            data-checked={checked ? "" : undefined}
            className={cn(
              "relative inline-flex min-w-20 shrink-0 cursor-pointer select-none items-center justify-center whitespace-nowrap rounded-md border border-transparent font-medium text-base text-muted-foreground/72 outline-2 outline-transparent transition-[color,background-color,box-shadow,outline-color] duration-150 ease-out hover:text-muted-foreground has-focus-visible:outline-ring sm:text-sm",
              "data-checked:bg-background data-checked:text-foreground data-checked:shadow-sm/5 dark:data-checked:bg-input",
              segmentedControlItemLayoutClassName,
              segmentedControlItemSizeClassNames[size],
              disabled && "pointer-events-none",
            )}
          >
            <input
              type="radio"
              name={name}
              value={option.value}
              checked={checked}
              disabled={disabled}
              onChange={() => onValueChange(option.value)}
              className="sr-only"
            />
            {option.label}
          </label>
        );
      })}
    </div>
  );
}

export { SegmentedControl };
