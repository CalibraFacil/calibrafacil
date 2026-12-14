import { t } from "@lingui/core/macro";
import {
  ChevronLeftIcon,
  ChevronRightIcon,
  SearchIcon,
  XIcon,
} from "lucide-react";
import { Toggle } from "@base-ui/react/toggle";
import { ToggleGroup } from "@base-ui/react/toggle-group";
import { formatNumber } from "@calibra-facil/shared/format";
import type { ComponentProps, ReactNode, Ref } from "react";

import { observeOverflowEdges } from "../lib/overflow-edges";
import { cn } from "../lib/utils";
import { Button } from "./button";
import type { TableDensity } from "./table";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
} from "./input-group";

export function ListFrame({
  stickyHeader: _stickyHeader,
  density = "default",
  className,
  ...props
}: ComponentProps<"div"> & {
  stickyHeader?: boolean;
  density?: TableDensity;
}) {
  return (
    <div
      data-slot="list-frame"
      data-density={density}
      className={cn(
        "relative flex min-w-0 flex-col rounded-2xl bg-muted/72 p-1",
        className,
      )}
      {...props}
    />
  );
}

export function ListToolbar({ className, ...props }: ComponentProps<"div">) {
  return (
    <div
      data-slot="list-toolbar"
      className={cn(
        "flex flex-wrap items-center gap-2 px-1 pt-1 pb-2 sm:px-1.5",
        className,
      )}
      {...props}
    />
  );
}

export function ListToolbarEnd({ className, ...props }: ComponentProps<"div">) {
  return (
    <div
      data-slot="list-toolbar-end"
      className={cn("ms-auto flex items-center gap-2", className)}
      {...props}
    />
  );
}

export function ListSearch({
  value,
  onValueChange,
  placeholder = t`Buscar…`,
  "aria-label": ariaLabel,
  className,
  inputRef,
}: {
  value: string;
  onValueChange: (value: string) => void;
  inputRef?: Ref<HTMLInputElement>;
  placeholder?: string;
  "aria-label"?: string;
  className?: string;
}) {
  return (
    <InputGroup
      data-slot="list-search"
      className={cn("w-full sm:w-72", className)}
    >
      <InputGroupAddon>
        <SearchIcon aria-hidden className="size-4 opacity-72" />
      </InputGroupAddon>
      <InputGroupInput
        ref={inputRef}
        type="search"
        size="sm"
        value={value}
        placeholder={placeholder}
        aria-label={ariaLabel ?? placeholder.replace(/[….]+$/, "")}
        onChange={(event) => onValueChange(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === "Escape" && value) {
            event.preventDefault();
            onValueChange("");
          }
        }}
        className="[&::-webkit-search-cancel-button]:hidden"
      />
      {value ? (
        <InputGroupAddon align="inline-end">
          <InputGroupButton
            size="icon-xs"
            aria-label={t`Limpar busca`}
            onClick={() => onValueChange("")}
          >
            <XIcon className="size-3.5" />
          </InputGroupButton>
        </InputGroupAddon>
      ) : null}
    </InputGroup>
  );
}

function observeFilterEdges(node: HTMLDivElement | null) {
  return node ? observeOverflowEdges(node) : undefined;
}

export type ListFilterItem<TValue extends string> = {
  value: TValue;
  label: ReactNode;
  count?: number;
};

export function ListFilterTabs<TValue extends string>({
  value,
  onValueChange,
  items,
  "aria-label": ariaLabel = t`Filtrar por status`,
  className,
}: {
  value: TValue;
  onValueChange: (value: TValue) => void;
  items: ReadonlyArray<ListFilterItem<TValue>>;
  "aria-label"?: string;
  className?: string;
}) {
  return (
    <div
      data-slot="list-filter"
      ref={observeFilterEdges}
      className={cn(
        "w-fit max-w-full overflow-x-auto rounded-lg bg-muted p-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden",
        className,
      )}
    >
      <ToggleGroup
        value={[value]}
        onValueChange={(next) => {
          const match = items.find((item) => next.includes(item.value));
          if (match && match.value !== value) onValueChange(match.value);
        }}
        aria-label={ariaLabel}
        className="flex w-fit items-center gap-0.5"
      >
        {items.map((item) => (
          <Toggle
            key={item.value}
            value={item.value}
            data-slot="list-filter-item"
            className={cn(
              "relative inline-flex shrink-0 cursor-pointer items-center justify-center whitespace-nowrap rounded-md border border-transparent font-medium text-base text-muted-foreground/72 outline-none transition-[color,background-color,box-shadow] hover:text-muted-foreground focus-visible:ring-2 focus-visible:ring-ring sm:text-sm",
              "data-pressed:bg-background data-pressed:text-foreground data-pressed:shadow-sm/5 dark:data-pressed:bg-input",
              "h-7.5 gap-1.5 px-[calc(--spacing(2)-1px)] sm:h-6.5",
            )}
          >
            {item.label}
            {item.count !== undefined ? " " : null}
            {item.count !== undefined ? (
              <span className="font-normal text-muted-foreground text-xs tabular-nums">
                {item.count}
              </span>
            ) : null}
          </Toggle>
        ))}
      </ToggleGroup>
    </div>
  );
}

export function ListFooter({ className, ...props }: ComponentProps<"div">) {
  return (
    <div
      data-slot="list-footer"
      className={cn(
        "flex flex-wrap items-center justify-between gap-2 px-2.5 pt-2 pb-1 text-muted-foreground text-sm tabular-nums",
        className,
      )}
      {...props}
    />
  );
}

export function clampListPage(page: number, pageSize: number, total: number) {
  const pageCount = Math.max(1, Math.ceil(Math.max(0, total) / pageSize));
  if (!Number.isFinite(page)) return 1;
  return Math.min(Math.max(1, Math.trunc(page)), pageCount);
}

export function formatListRange(page: number, pageSize: number, total: number) {
  if (total <= 0) return t`0 de 0`;
  const current = clampListPage(page, pageSize, total);
  const first = (current - 1) * pageSize + 1;
  const last = Math.min(current * pageSize, total);
  const from = formatNumber(first);
  const to = formatNumber(last);
  const count = formatNumber(total);
  return t`${from}–${to} de ${count}`;
}

export function ListPagination({
  page,
  pageSize,
  total,
  onPageChange,
  itemLabel,
  order,
  label = t`Paginação`,
}: {
  page: number;
  pageSize: number;
  total: number;
  order?: ReactNode;
  onPageChange?: (page: number) => void;
  itemLabel?: string;
  label?: string;
}) {
  const pageCount = Math.max(1, Math.ceil(Math.max(0, total) / pageSize));
  const current = clampListPage(page, pageSize, total);
  return (
    <>
      <span data-slot="list-pagination-summary">
        {formatListRange(current, pageSize, total)}
        {itemLabel ? ` ${itemLabel}` : null}
        {order ? (
          <span data-slot="list-pagination-order"> · {order}</span>
        ) : null}
      </span>
      {pageCount > 1 && onPageChange ? (
        <nav aria-label={label} className="flex items-center gap-1">
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label={t`Página anterior`}
            disabled={current <= 1}
            onClick={() => onPageChange(current - 1)}
          >
            <ChevronLeftIcon />
          </Button>
          <span className="px-1 text-xs">
            <span className="sr-only">{t`Página`} </span>
            {formatNumber(current)} / {formatNumber(pageCount)}
          </span>
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label={t`Próxima página`}
            disabled={current >= pageCount}
            onClick={() => onPageChange(current + 1)}
          >
            <ChevronRightIcon />
          </Button>
        </nav>
      ) : null}
    </>
  );
}
