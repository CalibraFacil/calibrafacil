import {
  ArrowLeft01Icon,
  ArrowRight01Icon,
  Cancel01Icon,
  Search01Icon,
} from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react";
import { Toggle } from "@base-ui/react/toggle";
import { ToggleGroup } from "@base-ui/react/toggle-group";
import { formatNumber } from "@calibra-facil/shared/format";
import type { ComponentProps, ReactNode } from "react";

import { cn } from "../lib/utils";
import { Button } from "./button";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
} from "./input-group";

/**
 * The list page body: a coss Frame (muted surround) holding a toolbar, the
 * table card and a footer. A `DataTable` placed inside drops its own frame,
 * so the toolbar, the rows and the pagination read as one object.
 *
 * ```tsx
 * <ListFrame stickyHeader>
 *   <ListToolbar>
 *     <ListSearch value={q} onValueChange={setQ} placeholder="Buscar por número, cliente…" />
 *     <ListFilterTabs value={status} onValueChange={setStatus} items={statusItems} />
 *     <ListToolbarEnd><Button variant="outline">Exportar</Button></ListToolbarEnd>
 *   </ListToolbar>
 *   <DataTable columns={columns} data={rows} onRowClick={open} />
 *   <ListFooter><ListPagination page={page} pageSize={20} total={total} onPageChange={setPage} itemLabel="calibrações" /></ListFooter>
 * </ListFrame>
 * ```
 */
export function ListFrame({
  stickyHeader = false,
  density = "default",
  className,
  ...props
}: ComponentProps<"div"> & {
  /**
   * Keeps the column headers in view: the table scrolls inside the frame
   * (up to `--list-frame-max-height`, 70 svh by default) instead of the page.
   * The scroller gets a top scroll-padding of one header row, so a row reached
   * with Tab is never hidden under the sticky header.
   */
  stickyHeader?: boolean;
  /** `compact` tightens rows to ~36px for long operational lists. */
  density?: "default" | "compact";
}) {
  return (
    <div
      data-slot="list-frame"
      data-density={density}
      data-sticky-header={stickyHeader ? "" : undefined}
      className={cn(
        "relative flex min-w-0 flex-col rounded-2xl bg-muted/72 p-1",
        // A nested DataTable keeps its card table but not its own frame.
        "*:data-[slot=data-table]:bg-transparent *:data-[slot=data-table]:p-0",
        // Headers: small, muted, on the frame surface.
        "**:data-[slot=table-head]:h-9 **:data-[slot=table-head]:text-xs",
        density === "compact" &&
          "**:data-[slot=table-cell]:py-1.5 **:data-[slot=table-head]:h-8",
        stickyHeader &&
          "**:data-[slot=table-container]:max-h-(--list-frame-max-height,70svh) **:data-[slot=table-container]:scroll-pt-10 **:data-[slot=table-container]:overflow-auto **:data-[slot=table-head]:sticky **:data-[slot=table-head]:top-0 **:data-[slot=table-head]:z-10 **:data-[slot=table-head]:bg-[color-mix(in_srgb,var(--background),var(--color-black)_3%)] dark:**:data-[slot=table-head]:bg-[color-mix(in_srgb,var(--background),var(--color-white)_3%)]",
        className,
      )}
      {...props}
    />
  );
}

/** The row above the table: search, filters, then `ListToolbarEnd`. */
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

/** Pushes its children to the right end of the toolbar (view options, export). */
export function ListToolbarEnd({ className, ...props }: ComponentProps<"div">) {
  return (
    <div
      data-slot="list-toolbar-end"
      className={cn("ms-auto flex items-center gap-2", className)}
      {...props}
    />
  );
}

/**
 * Instant search: filters as the user types (no "Buscar" button). Controlled;
 * debounce server queries with `useDeferredValue` at the call site. Escape or
 * the clear button empties it.
 */
export function ListSearch({
  value,
  onValueChange,
  placeholder = "Buscar…",
  "aria-label": ariaLabel,
  className,
}: {
  value: string;
  onValueChange: (value: string) => void;
  placeholder?: string;
  /** Defaults to the placeholder without the ellipsis. */
  "aria-label"?: string;
  className?: string;
}) {
  return (
    <InputGroup
      data-slot="list-search"
      className={cn("w-full sm:w-72", className)}
    >
      <InputGroupAddon>
        <HugeiconsIcon
          icon={Search01Icon}
          aria-hidden
          className="size-4 opacity-72"
        />
      </InputGroupAddon>
      <InputGroupInput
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
            aria-label="Limpar busca"
            onClick={() => onValueChange("")}
          >
            <HugeiconsIcon icon={Cancel01Icon} className="size-3.5" />
          </InputGroupButton>
        </InputGroupAddon>
      ) : null}
    </InputGroup>
  );
}

export type ListFilterItem<TValue extends string> = {
  value: TValue;
  label: ReactNode;
  /** Rows in this filter; shown muted after the label. */
  count?: number;
};

/**
 * A segmented status filter with counts ("Todas 134 · Em execução 12 · …"),
 * replacing a status select. It narrows the list below, so it is a group of
 * pressed-state buttons (`aria-pressed`, arrow keys move between them), not a
 * tab list: tabs promise a panel per tab. For switching between views of a
 * page use `PageTabs`. Exactly one option is always pressed; pressing the
 * current one again keeps it. Scrolls sideways on a phone.
 */
export function ListFilterTabs<TValue extends string>({
  value,
  onValueChange,
  items,
  "aria-label": ariaLabel = "Filtrar por status",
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
      // p-0.5 keeps the focus ring inside the scroll box, which clips.
      className={cn(
        "max-w-full overflow-x-auto p-0.5 [scrollbar-width:none]",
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
        className="flex w-fit items-center gap-0.5 rounded-lg bg-muted p-0.5"
      >
        {items.map((item) => (
          <Toggle
            key={item.value}
            value={item.value}
            data-slot="list-filter-item"
            className={cn(
              "relative inline-flex shrink-0 cursor-pointer items-center justify-center whitespace-nowrap rounded-md border border-transparent font-medium text-base text-muted-foreground/72 outline-none transition-[color,background-color,box-shadow] hover:text-muted-foreground focus-visible:ring-2 focus-visible:ring-ring sm:text-sm",
              // The raised segment of the coss segmented control, small size.
              // Literal classes (not imported from segmented-control.tsx) so
              // an app that does not scan that file still generates them.
              "data-pressed:bg-background data-pressed:text-foreground data-pressed:shadow-sm/5 dark:data-pressed:bg-input",
              "h-7.5 gap-1.5 px-[calc(--spacing(2)-1px)] sm:h-6.5",
            )}
          >
            {item.label}
            {/* Collapsed by flex; keeps "Revisão 7" apart in the accessible name. */}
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

/** The row under the table: a summary on the left, pagination on the right. */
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

/** Keeps a 1-based page inside `1..pageCount` (a stale `?page=9` after a filter). */
export function clampListPage(page: number, pageSize: number, total: number) {
  const pageCount = Math.max(1, Math.ceil(Math.max(0, total) / pageSize));
  if (!Number.isFinite(page)) return 1;
  return Math.min(Math.max(1, Math.trunc(page)), pageCount);
}

/** "1–20 de 134" for a 1-based `page` (clamped to the last page); "0 de 0" when empty. */
export function formatListRange(page: number, pageSize: number, total: number) {
  if (total <= 0) return "0 de 0";
  const current = clampListPage(page, pageSize, total);
  const first = (current - 1) * pageSize + 1;
  const last = Math.min(current * pageSize, total);
  return `${formatNumber(first)}–${formatNumber(last)} de ${formatNumber(total)}`;
}

/**
 * Range summary plus previous/next: the one pager of the design system
 * (`DataTable` renders it too, through `DataTablePagination`). Fills a
 * `ListFooter` on its own (summary left, buttons right); `page` is 1-based and
 * clamped to the last page, so a page past the end reads as the last one and
 * "previous" goes to the page before it.
 */
export function ListPagination({
  page,
  pageSize,
  total,
  onPageChange,
  itemLabel,
  label = "Paginação",
}: {
  page: number;
  pageSize: number;
  total: number;
  onPageChange: (page: number) => void;
  /** Plural noun after the range: "calibrações". */
  itemLabel?: string;
  /**
   * Accessible name of the pager's `nav`. Give each pager on a page its own
   * ("Paginação de calibrações") so the landmarks are told apart.
   */
  label?: string;
}) {
  const pageCount = Math.max(1, Math.ceil(Math.max(0, total) / pageSize));
  const current = clampListPage(page, pageSize, total);
  return (
    <>
      <span data-slot="list-pagination-summary">
        {formatListRange(current, pageSize, total)}
        {itemLabel ? ` ${itemLabel}` : null}
      </span>
      <nav aria-label={label} className="flex items-center gap-1">
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label="Página anterior"
          disabled={current <= 1}
          onClick={() => onPageChange(current - 1)}
        >
          <HugeiconsIcon icon={ArrowLeft01Icon} />
        </Button>
        <span className="px-1 text-xs">
          <span className="sr-only">Página </span>
          {formatNumber(current)} / {formatNumber(pageCount)}
        </span>
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label="Próxima página"
          disabled={current >= pageCount}
          onClick={() => onPageChange(current + 1)}
        >
          <HugeiconsIcon icon={ArrowRight01Icon} />
        </Button>
      </nav>
    </>
  );
}
