import { t } from "@lingui/core/macro";
import type { SignalTone } from "@calibra-facil/shared/status-vocabulary";
import { CheckIcon, SearchIcon } from "lucide-react";
import {
  useId,
  useState,
  type ComponentProps,
  type ComponentType,
  type KeyboardEvent,
  type ReactElement,
  type ReactNode,
} from "react";

import { STATUS_TONE } from "../lib/status-tone";
import { cn } from "../lib/utils";
import { Kbd } from "./kbd";
import { Popover, PopoverPopup, PopoverTrigger } from "./popover";

type PillIcon = ComponentType<{ className?: string; "aria-hidden"?: boolean }>;

export type PropertyPillProps = Omit<ComponentProps<"button">, "children"> & {
  icon?: PillIcon;
  unset?: boolean;
  tone?: SignalTone;
  children?: ReactNode;
};

export function PropertyPill({
  icon: Icon,
  unset = false,
  tone,
  className,
  children,
  type = "button",
  ...props
}: PropertyPillProps): ReactElement {
  return (
    <button
      className={cn(
        "inline-flex h-8 max-w-full shrink-0 items-center gap-1.5 rounded-full border bg-background px-3 text-sm outline-none transition-colors hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1 focus-visible:ring-offset-background disabled:pointer-events-none disabled:opacity-64 data-popup-open:bg-accent sm:h-7",
        unset && "border-dashed text-muted-foreground",
        tone && !unset && STATUS_TONE[tone].text,
        className,
      )}
      data-slot="property-pill"
      data-unset={unset ? "" : undefined}
      type={type}
      {...props}
    >
      {Icon ? (
        <Icon
          aria-hidden
          className={cn(
            "size-4 shrink-0 sm:size-3.5",
            unset || !tone ? "text-muted-foreground" : STATUS_TONE[tone].icon,
          )}
        />
      ) : null}
      <span className="truncate">{children}</span>
    </button>
  );
}

export function PropertyChip({
  icon: Icon,
  tone,
  className,
  children,
  ...props
}: Omit<ComponentProps<"span">, "children"> & {
  icon?: PillIcon;
  tone?: SignalTone;
  children: ReactNode;
}): ReactElement {
  return (
    <span
      className={cn(
        "inline-flex h-8 max-w-full shrink-0 items-center gap-1.5 rounded-full border border-transparent bg-muted/60 px-3 text-sm sm:h-7",
        tone && STATUS_TONE[tone].text,
        className,
      )}
      data-slot="property-chip"
      {...props}
    >
      {Icon ? (
        <Icon
          aria-hidden
          className={cn(
            "size-4 shrink-0 sm:size-3.5",
            tone ? STATUS_TONE[tone].icon : "text-muted-foreground",
          )}
        />
      ) : null}
      <span className="truncate">{children}</span>
    </span>
  );
}

export type PropertyOption<TValue extends string> = {
  value: TValue;
  label: string;
  detail?: string;
  icon?: PillIcon;
};

function normalize(text: string): string {
  return text
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase();
}

export function filterPropertyOptions<TValue extends string>(
  options: readonly PropertyOption<TValue>[],
  search: string,
): PropertyOption<TValue>[] {
  const query = normalize(search.trim());
  if (!query) return [...options];
  return options.filter((option) =>
    normalize(`${option.label} ${option.detail ?? ""}`).includes(query),
  );
}

export function digitShortcutIndex(event: {
  key: string;
  ctrlKey: boolean;
  metaKey: boolean;
  altKey: boolean;
}): number | null {
  if (event.ctrlKey || event.metaKey || event.altKey) return null;
  if (!/^[1-9]$/.test(event.key)) return null;
  return Number(event.key) - 1;
}

export function PropertyPicker<TValue extends string>({
  label,
  icon,
  value,
  options,
  onValueChange,
  display,
  unset = false,
  tone,
  searchable,
  keepOpenFor,
  disabled,
  children,
  triggerClassName,
  trigger,
  open: openProp,
  onOpenChange: onOpenChangeProp,
  "data-testid": testId,
}: {
  label: string;
  icon?: PillIcon;
  value: TValue | null;
  options: readonly PropertyOption<TValue>[];
  onValueChange: (value: TValue) => void;
  display: ReactNode;
  unset?: boolean;
  tone?: SignalTone;
  searchable?: boolean;
  keepOpenFor?: (value: TValue) => boolean;
  disabled?: boolean;
  children?: ReactNode;
  triggerClassName?: string;
  trigger?: ReactElement;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  "data-testid"?: string;
}): ReactElement {
  const [ownOpen, setOwnOpen] = useState(false);
  const open = openProp ?? ownOpen;
  const setOpen = (next: boolean) => {
    setOwnOpen(next);
    onOpenChangeProp?.(next);
  };
  const [search, setSearch] = useState("");
  const [highlight, setHighlight] = useState(0);
  const listId = useId();
  const withSearch = searchable ?? options.length > 5;
  const visible = filterPropertyOptions(options, search);
  const active = Math.min(highlight, Math.max(visible.length - 1, 0));

  const choose = (option: PropertyOption<TValue> | undefined) => {
    if (!option) return;
    onValueChange(option.value);
    if (!keepOpenFor?.(option.value)) onOpenChange(false);
  };

  const current = Math.max(
    0,
    options.findIndex((option) => option.value === value),
  );
  const onOpenChange = (next: boolean) => {
    setOpen(next);
    setSearch("");
    setHighlight(current);
  };

  const onListKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const target = event.target;
    const inExtraField =
      target instanceof HTMLElement &&
      target.closest("[data-slot=property-picker-extra]") !== null;
    if (inExtraField) return;
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      const step = event.key === "ArrowDown" ? 1 : -1;
      setHighlight(
        (active + step + visible.length) % Math.max(visible.length, 1),
      );
      return;
    }
    if (event.key === "Enter" && !event.ctrlKey && !event.metaKey) {
      event.preventDefault();
      choose(visible[active]);
      return;
    }
    const digit = search === "" ? digitShortcutIndex(event) : null;
    if (digit !== null && digit < visible.length) {
      event.preventDefault();
      choose(visible[digit]);
    }
  };

  return (
    <Popover open={open} onOpenChange={onOpenChange}>
      <PopoverTrigger
        disabled={disabled}
        render={
          trigger ?? (
            <PropertyPill
              aria-label={label}
              className={triggerClassName}
              data-testid={testId}
              icon={icon}
              tone={tone}
              unset={unset}
            />
          )
        }
      >
        {display}
      </PopoverTrigger>
      <PopoverPopup
        align="start"
        className="w-72 gap-0 p-0"
        data-slot="property-picker"
        onKeyDown={onListKeyDown}
      >
        {withSearch ? (
          <div className="flex items-center gap-2 border-b px-3">
            <SearchIcon
              aria-hidden
              className="size-4 shrink-0 text-muted-foreground"
            />
            <input
              aria-controls={listId}
              aria-label={label}
              className="h-10 w-full bg-transparent text-sm outline-none placeholder:text-muted-foreground"
              onChange={(event) => {
                setSearch(event.target.value);
                setHighlight(0);
              }}
              placeholder={t`${label}…`}
              value={search}
            />
          </div>
        ) : null}
        <div
          aria-label={label}
          className="flex flex-col p-1"
          id={listId}
          role="listbox"
          tabIndex={withSearch ? -1 : 0}
        >
          {visible.length === 0 ? (
            <p className="px-2 py-1.5 text-muted-foreground text-sm">
              {t`Nada encontrado`}
            </p>
          ) : null}
          {visible.map((option, index) => {
            const OptionIcon = option.icon;
            const selected = option.value === value;
            return (
              <button
                aria-selected={selected}
                className={cn(
                  "flex min-h-9 w-full items-center gap-2 rounded-md px-2 text-start text-sm outline-none sm:min-h-8",
                  index === active && "bg-accent",
                )}
                data-highlighted={index === active ? "" : undefined}
                key={option.value}
                onClick={() => choose(option)}
                onPointerMove={() => setHighlight(index)}
                role="option"
                tabIndex={-1}
                type="button"
              >
                {OptionIcon ? (
                  <OptionIcon
                    aria-hidden
                    className="size-4 shrink-0 text-muted-foreground"
                  />
                ) : null}
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="truncate">{option.label}</span>
                  {option.detail ? (
                    <span className="truncate text-muted-foreground text-xs">
                      {option.detail}
                    </span>
                  ) : null}
                </span>
                {selected ? (
                  <CheckIcon aria-hidden className="size-4 shrink-0" />
                ) : null}
                {search === "" && index < 9 ? (
                  <Kbd aria-hidden className="max-sm:hidden">
                    {index + 1}
                  </Kbd>
                ) : null}
              </button>
            );
          })}
        </div>
        {children ? (
          <div
            className="flex flex-col gap-3 border-t p-3"
            data-slot="property-picker-extra"
          >
            {children}
          </div>
        ) : null}
      </PopoverPopup>
    </Popover>
  );
}

export function PropertyPopover({
  label,
  icon,
  display,
  unset = false,
  tone,
  disabled,
  children,
  className,
  "data-testid": testId,
}: {
  label: string;
  icon?: PillIcon;
  display: ReactNode;
  unset?: boolean;
  tone?: SignalTone;
  disabled?: boolean;
  children: ReactNode;
  className?: string;
  "data-testid"?: string;
}): ReactElement {
  return (
    <Popover>
      <PopoverTrigger
        disabled={disabled}
        render={
          <PropertyPill
            aria-label={label}
            data-testid={testId}
            icon={icon}
            tone={tone}
            unset={unset}
          />
        }
      >
        {display}
      </PopoverTrigger>
      <PopoverPopup
        align="start"
        className={cn("w-80 gap-3 p-3", className)}
        data-slot="property-popover"
      >
        {children}
      </PopoverPopup>
    </Popover>
  );
}
