import { t } from "@lingui/core/macro";
import { Toggle as TogglePrimitive } from "@base-ui/react/toggle";
import { SlidersHorizontalIcon } from "lucide-react";
import { useId, type ReactNode } from "react";

import { cn } from "../lib/utils";
import { Button } from "./button";
import { Popover, PopoverPopup, PopoverTitle, PopoverTrigger } from "./popover";
import { Select, SelectContent, SelectItem, SelectTrigger } from "./select";

export const LIST_NO_GROUPING = "none";

export type ListDisplayGrouping = {
  value: string;
  label: string;
};

export type ListDisplayProperty = {
  id: string;
  label: string;
  locked?: boolean;
};

export type ListDisplayOptionsProps = {
  groupings?: ReadonlyArray<ListDisplayGrouping>;
  group?: string;
  onGroupChange?: (value: string) => void;
  properties?: ReadonlyArray<ListDisplayProperty>;
  hidden?: ReadonlySet<string>;
  onHiddenChange?: (hidden: ReadonlySet<string>) => void;
  modified: boolean;
  onReset: () => void;
  shortcutHint?: ReactNode;
  layout?: ReactNode;
};

export function ListDisplayOptions({
  groupings = [],
  group = LIST_NO_GROUPING,
  onGroupChange,
  properties = [],
  hidden = new Set(),
  onHiddenChange,
  modified,
  onReset,
  shortcutHint,
  layout,
}: ListDisplayOptionsProps) {
  const propertiesLabelId = useId();
  const groupOptions: ReadonlyArray<ListDisplayGrouping> = [
    { value: LIST_NO_GROUPING, label: t`Sem agrupamento` },
    ...groupings,
  ];
  const groupLabel =
    groupOptions.find((option) => option.value === group)?.label ??
    groupOptions[0]?.label;
  const toggle = (id: string, visible: boolean) => {
    const next = new Set(hidden);
    if (visible) next.delete(id);
    else next.add(id);
    onHiddenChange?.(next);
  };
  return (
    <Popover>
      <PopoverTrigger
        render={
          <Button
            variant="outline"
            size="icon-sm"
            aria-label={modified ? t`Exibição (alterada)` : t`Exibição`}
            title={t`Exibição`}
            className="relative"
          />
        }
        data-slot="list-display-trigger"
      >
        <SlidersHorizontalIcon aria-hidden />
        {modified ? (
          <span
            aria-hidden
            data-slot="list-display-modified"
            className="absolute -end-0.5 -top-0.5 size-2 rounded-full bg-info ring-2 ring-background"
          />
        ) : null}
      </PopoverTrigger>
      <PopoverPopup
        align="end"
        className="w-[min(22rem,calc(100vw-2rem))]"
        data-list-display=""
      >
        <div className="flex items-center justify-between gap-2">
          <PopoverTitle className="text-sm">{t`Exibição`}</PopoverTitle>
          {shortcutHint}
        </div>
        {layout ? (
          <div data-slot="list-display-layout" className="flex flex-col">
            {layout}
          </div>
        ) : null}
        {groupings.length > 0 && onGroupChange ? (
          <div className="flex items-center justify-between gap-3">
            <span className="text-muted-foreground text-sm">
              {t`Agrupar por`}
            </span>
            <Select
              value={group}
              onValueChange={(value) => {
                if (typeof value === "string") onGroupChange(value);
              }}
            >
              <SelectTrigger
                size="sm"
                className="w-44"
                aria-label={t`Agrupar por`}
              >
                {groupLabel}
              </SelectTrigger>
              <SelectContent>
                {groupOptions.map((option) => (
                  <SelectItem key={option.value} value={option.value}>
                    {option.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        ) : null}
        {properties.length > 0 && onHiddenChange ? (
          <div
            className={cn(
              "flex flex-col gap-2",
              groupings.length > 0 && "border-t pt-3",
            )}
          >
            <span
              className="text-muted-foreground text-sm"
              id={propertiesLabelId}
            >
              {t`Propriedades visíveis`}
            </span>
            <div
              role="group"
              aria-labelledby={propertiesLabelId}
              className="flex flex-wrap gap-1.5"
            >
              {properties.map((property) => {
                const visible = property.locked || !hidden.has(property.id);
                return (
                  <TogglePrimitive
                    key={property.id}
                    pressed={visible}
                    disabled={property.locked}
                    onPressedChange={(pressed) => toggle(property.id, pressed)}
                    data-slot="list-display-property"
                    className={cn(
                      "inline-flex h-7 cursor-pointer items-center rounded-full border px-2.5 text-sm outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring max-sm:h-9 data-disabled:cursor-default",
                      "data-pressed:border-transparent data-pressed:bg-secondary data-pressed:text-foreground",
                      "not-data-pressed:border-dashed not-data-pressed:text-muted-foreground hover:not-data-pressed:text-foreground",
                    )}
                  >
                    {property.label}
                  </TogglePrimitive>
                );
              })}
            </div>
          </div>
        ) : null}
        {modified ? (
          <div className="-mb-1 flex justify-end border-t pt-3">
            <Button
              variant="ghost"
              size="sm"
              onClick={onReset}
              data-slot="list-display-reset"
            >
              {t`Restaurar padrão`}
            </Button>
          </div>
        ) : null}
      </PopoverPopup>
    </Popover>
  );
}
