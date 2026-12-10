import { ComponentProps, useState } from "react";
import { Calendar01Icon } from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";

import { cn } from "../lib/utils";
import { Button } from "./button";
import { Calendar } from "./calendar";
import { Popover, PopoverContent, PopoverTrigger } from "./popover";
import { formatLocalDay } from "@calibra-facil/shared/format";

/** A quick-select shortcut shown beside the calendar (e.g. periodicity intervals). */
interface DatePickerPreset {
  label: string;
  /** Resolves the date this preset selects, computed at click time. */
  getDate: () => Date;
}

interface DatePickerProps {
  id?: string;
  /** Set by a labelled `Field` while it shows an error for this control. */
  "aria-invalid"?: boolean;
  "aria-describedby"?: string;
  name?: string;
  value?: Date;
  onChange?: (date: Date | undefined) => void;
  placeholder?: string;
  disabled?: boolean;
  className?: string;
  /** Format function for displaying the date */
  formatDate?: (date: Date) => string;
  /** Quick-select shortcuts rendered in a sidebar beside the calendar */
  presets?: readonly DatePickerPreset[];
  /** Calendar props to pass through */
  calendarProps?: Omit<
    ComponentProps<typeof Calendar>,
    "mode" | "selected" | "onSelect"
  >;
}

function DatePicker({
  id,
  "aria-invalid": ariaInvalid,
  "aria-describedby": ariaDescribedBy,
  name,
  value,
  onChange,
  placeholder = "Selecione uma data",
  disabled = false,
  className,
  formatDate = formatLocalDay,
  presets,
  calendarProps,
}: DatePickerProps) {
  const [open, setOpen] = useState(false);
  // Controlled so presets can move the visible month onto the chosen date.
  const [month, setMonth] = useState<Date>(() => value ?? new Date());
  const hasPresets = Boolean(presets && presets.length > 0);

  function handleOpenChange(next: boolean) {
    if (next && value) {
      setMonth(value);
    }
    setOpen(next);
  }

  return (
    <Popover open={open} onOpenChange={handleOpenChange}>
      {/* While open, Base UI appends focus-guard spans as siblings of the
          trigger. They are position:fixed and add no height, but they do make
          the trigger stop being :last-child — which is what Tailwind's
          `space-y-*` keys its margin off, so a caller's field wrapper would
          silently grow by one gap and push the page down. `display: contents`
          keeps the trigger's layout identical while hiding the guards from the
          caller's child selectors. */}
      <div className="contents">
        <PopoverTrigger
          disabled={disabled}
          render={
            <Button
              id={id}
              name={name}
              aria-invalid={ariaInvalid}
              aria-describedby={ariaDescribedBy}
              variant="outline"
              disabled={disabled}
              data-empty={!value}
              className={cn(
                "w-full justify-start text-left font-normal data-[empty=true]:text-muted-foreground/72 aria-invalid:border-destructive/36 focus-visible:aria-invalid:border-destructive/64 focus-visible:aria-invalid:ring-destructive/16",
                className,
              )}
            />
          }
        >
          <HugeiconsIcon
            icon={Calendar01Icon}
            strokeWidth={2}
            className="-ms-0.5 opacity-80"
          />
          {value ? formatDate(value) : <span>{placeholder}</span>}
        </PopoverTrigger>
      </div>
      <PopoverContent className="w-auto p-0" align="start">
        <div className={cn("flex", hasPresets && "max-sm:flex-col")}>
          {hasPresets ? (
            <div className="flex flex-col gap-0.5 p-2 max-sm:order-1 max-sm:border-t sm:border-e">
              {presets?.map((preset) => (
                <Button
                  key={preset.label}
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="w-full justify-start font-normal"
                  onClick={() => {
                    const date = preset.getDate();
                    onChange?.(date);
                    setMonth(date);
                  }}
                >
                  {preset.label}
                </Button>
              ))}
            </div>
          ) : null}
          <Calendar
            mode="single"
            selected={value}
            month={month}
            onMonthChange={setMonth}
            onSelect={(date) => {
              onChange?.(date);
              setOpen(false);
            }}
            captionLayout="label"
            {...calendarProps}
          />
        </div>
      </PopoverContent>
    </Popover>
  );
}

export { DatePicker };
export type { DatePickerPreset };
