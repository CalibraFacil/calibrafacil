import { t } from "@lingui/core/macro";
import { ListFilterIcon, PlusIcon, XIcon, type LucideIcon } from "lucide-react";
import type { ReactElement, ReactNode } from "react";

import { cn } from "../lib/utils";
import { Button } from "./button";
import {
  Menu,
  MenuCheckboxItem,
  MenuGroup,
  MenuGroupLabel,
  MenuPopup,
  MenuRadioGroup,
  MenuRadioItem,
  MenuShortcut,
  MenuSub,
  MenuSubPopup,
  MenuSubTrigger,
  MenuTrigger,
} from "./menu";
import { Middot } from "./spoken-separator";

export type FilterOption = {
  value: string;
  label: string;
  leading?: ReactNode;
  count?: number;
};

export type FilterProperty = {
  id: string;
  label: string;
  icon?: LucideIcon;
  options: ReadonlyArray<FilterOption>;
  multiple?: boolean;
  onOpen?: () => void;
};

export type FilterValues = Readonly<Record<string, ReadonlyArray<string>>>;

type FilterChange = (propertyId: string, values: ReadonlyArray<string>) => void;

function OptionRow({ option }: { option: FilterOption }) {
  return (
    <>
      {option.leading}
      <span className="min-w-0 flex-1 truncate">{option.label}</span>
      {option.count !== undefined ? (
        <span
          className="ms-4 text-muted-foreground text-xs tabular-nums"
          data-slot="filter-option-count"
        >
          {option.count}
        </span>
      ) : null}
    </>
  );
}

function FilterOptions({
  property,
  values,
  onChange,
}: {
  property: FilterProperty;
  values: ReadonlyArray<string>;
  onChange: FilterChange;
}) {
  if (property.multiple) {
    return property.options.map((option) => (
      <MenuCheckboxItem
        key={option.value}
        checked={values.includes(option.value)}
        closeOnClick={false}
        onCheckedChange={(checked) =>
          onChange(
            property.id,
            checked
              ? [...values, option.value]
              : values.filter((value) => value !== option.value),
          )
        }
      >
        <OptionRow option={option} />
      </MenuCheckboxItem>
    ));
  }
  return (
    <MenuRadioGroup
      value={values[0] ?? ""}
      onValueChange={(next) => {
        if (typeof next === "string") onChange(property.id, [next]);
      }}
    >
      {property.options.map((option) => (
        <MenuRadioItem key={option.value} value={option.value}>
          <span className="flex min-w-0 flex-1 items-center gap-2">
            <OptionRow option={option} />
          </span>
        </MenuRadioItem>
      ))}
    </MenuRadioGroup>
  );
}

export function FilterMenu({
  properties,
  values,
  onChange,
  trigger,
  open,
  onOpenChange,
  shortcut,
  children,
}: {
  properties: ReadonlyArray<FilterProperty>;
  values: FilterValues;
  onChange: FilterChange;
  trigger: ReactElement;
  children: ReactNode;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  shortcut?: string;
}) {
  return (
    <Menu
      {...(open === undefined ? {} : { open })}
      onOpenChange={(next) => onOpenChange?.(next)}
    >
      <MenuTrigger render={trigger} data-slot="filter-menu-trigger">
        {children}
      </MenuTrigger>
      <MenuPopup align="start" className="min-w-56" data-filter-menu="">
        <MenuGroup>
          <MenuGroupLabel className="flex items-center justify-between gap-4">
            {t`Filtrar por`}
            {shortcut ? <MenuShortcut>{shortcut}</MenuShortcut> : null}
          </MenuGroupLabel>
          {properties.map((property) => {
            const Icon = property.icon;
            return (
              <MenuSub
                key={property.id}
                onOpenChange={(next) => {
                  if (next) property.onOpen?.();
                }}
              >
                <MenuSubTrigger>
                  {Icon ? (
                    <Icon aria-hidden className="text-muted-foreground" />
                  ) : null}
                  {property.label}
                </MenuSubTrigger>
                <MenuSubPopup className="min-w-56">
                  <FilterOptions
                    property={property}
                    values={values[property.id] ?? []}
                    onChange={onChange}
                  />
                </MenuSubPopup>
              </MenuSub>
            );
          })}
        </MenuGroup>
      </MenuPopup>
    </Menu>
  );
}

function FilterChipView({
  property,
  values,
  onChange,
}: {
  property: FilterProperty;
  values: ReadonlyArray<string>;
  onChange: FilterChange;
}) {
  const labels = values.map(
    (value) =>
      property.options.find((option) => option.value === value)?.label ?? value,
  );
  const operator = values.length > 1 ? t`é um de` : t`é`;
  const valueText =
    labels.length > 2 ? t`${labels.length} valores` : labels.join(", ");
  const name = property.label;
  const summary = `${name} ${operator} ${labels.join(", ")}`;
  const Icon = property.icon;
  return (
    <div
      role="group"
      aria-label={t`Filtro: ${summary}`}
      data-slot="filter-chip"
      className="inline-flex h-7 max-w-full items-stretch overflow-hidden rounded-md border bg-background text-sm shadow-xs/5 max-sm:h-9 dark:bg-input/32"
    >
      <span className="inline-flex items-center gap-1.5 px-2 text-foreground">
        {Icon ? (
          <Icon aria-hidden className="size-3.5 text-muted-foreground" />
        ) : null}
        {name}
      </span>
      <span className="inline-flex items-center border-s px-2 text-muted-foreground">
        {operator}
      </span>
      <Menu
        onOpenChange={(next) => {
          if (next) property.onOpen?.();
        }}
      >
        <MenuTrigger
          render={
            <button
              type="button"
              aria-label={t`Alterar ${name}: ${valueText}`}
              className="inline-flex min-w-0 items-center gap-1.5 border-s px-2 font-medium outline-none hover:bg-accent focus-visible:bg-accent focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
            />
          }
        >
          {values.length === 1
            ? property.options.find((option) => option.value === values[0])
                ?.leading
            : null}
          <span className="truncate">{valueText}</span>
        </MenuTrigger>
        <MenuPopup align="start" className="min-w-56">
          <FilterOptions
            property={property}
            values={values}
            onChange={onChange}
          />
        </MenuPopup>
      </Menu>
      <button
        type="button"
        aria-label={t`Remover filtro ${name}`}
        title={t`Remover filtro`}
        onClick={() => onChange(property.id, [])}
        className="inline-flex w-7 items-center justify-center border-s text-muted-foreground outline-none hover:bg-accent hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset max-sm:w-9"
      >
        <XIcon aria-hidden className="size-3.5" />
      </button>
    </div>
  );
}

export function FilterBar({
  properties,
  values,
  onChange,
  onClearAll,
  extraChips,
  end,
  className,
}: {
  properties: ReadonlyArray<FilterProperty>;
  values: FilterValues;
  onChange: FilterChange;
  onClearAll: () => void;
  extraChips?: ReactNode;
  end?: ReactNode;
  className?: string;
}) {
  const applied = properties.filter(
    (property) => (values[property.id]?.length ?? 0) > 0,
  );
  if (applied.length === 0 && !extraChips) return null;
  return (
    <div
      data-slot="filter-bar"
      role="group"
      aria-label={t`Filtros aplicados`}
      className={cn(
        "flex flex-wrap items-center gap-1.5 px-1 pb-2 sm:px-1.5",
        className,
      )}
    >
      {extraChips}
      {applied.map((property) => (
        <FilterChipView
          key={property.id}
          property={property}
          values={values[property.id] ?? []}
          onChange={onChange}
        />
      ))}
      {properties.length > applied.length ? (
        <FilterMenu
          properties={properties}
          values={values}
          onChange={onChange}
          trigger={
            <Button
              type="button"
              variant="ghost"
              size="xs"
              className="text-muted-foreground"
              aria-label={t`Adicionar filtro`}
            />
          }
        >
          <PlusIcon aria-hidden />
          {t`Filtro`}
        </FilterMenu>
      ) : null}
      <div className="ms-auto flex items-center gap-1">
        <Button
          type="button"
          variant="ghost"
          size="xs"
          className="text-muted-foreground"
          onClick={onClearAll}
          data-slot="filter-bar-clear"
        >
          {t`Limpar`}
        </Button>
        {end}
      </div>
    </div>
  );
}

export function FilterMenuButton({
  activeCount,
  ...props
}: {
  activeCount: number;
} & Omit<Parameters<typeof FilterMenu>[0], "trigger" | "children">) {
  return (
    <FilterMenu
      {...props}
      trigger={
        <Button
          variant="outline"
          size="icon-sm"
          aria-label={
            activeCount > 0 ? t`Filtrar (${activeCount} aplicados)` : t`Filtrar`
          }
          title={t`Filtrar`}
        />
      }
    >
      <ListFilterIcon aria-hidden />
    </FilterMenu>
  );
}

export function HiddenByFilters({
  message,
  onClear,
  className,
}: {
  message: string;
  onClear: () => void;
  className?: string;
}) {
  return (
    <p
      data-slot="hidden-by-filters"
      className={cn(
        "flex flex-wrap items-center justify-center gap-x-1.5 gap-y-1 px-2 pt-3 pb-1 text-center text-muted-foreground text-sm",
        className,
      )}
    >
      <span className="tabular-nums">{message}</span>
      <Middot />
      <Button
        type="button"
        variant="link"
        size="xs"
        className="h-auto px-0 text-foreground"
        onClick={onClear}
      >
        {t`Limpar filtros`}
        <XIcon aria-hidden />
      </Button>
    </p>
  );
}
