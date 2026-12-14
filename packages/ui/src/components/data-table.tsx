import { t } from "@lingui/core/macro";
import {
  type ColumnDef,
  type Header,
  type SortingState,
  type OnChangeFn,
  type ColumnFiltersState,
  type TableMeta,
  flexRender,
  getCoreRowModel,
  getSortedRowModel,
  getFilteredRowModel,
  useReactTable,
} from "@tanstack/react-table";
import {
  useState,
  type ComponentProps,
  type CSSProperties,
  type MouseEvent,
  type ReactNode,
} from "react";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  TableState,
  type TableDensity,
} from "./table";
import { Frame } from "./frame";
import { Skeleton } from "./skeleton";
import { DataTablePagination } from "./data-table-pagination";
import { TruncatedText } from "./table-cells";
import type { DataTableColumnMeta } from "./data-table-meta";
import { cn } from "../lib/utils";

function alignClassName(meta: DataTableColumnMeta | undefined) {
  if (!meta || meta.numeric) return undefined;
  if (meta.align === "end") return "text-end";
  if (meta.align === "center") return "text-center";
  return undefined;
}

function minWidthStyle(
  meta: DataTableColumnMeta | undefined,
): CSSProperties | undefined {
  return meta?.minWidth === undefined ? undefined : { minWidth: meta.minWidth };
}

function ariaSort<TData>(
  header: Header<TData, unknown>,
): "ascending" | "descending" | undefined {
  const sorted = header.column.getIsSorted();
  if (sorted === "asc") return "ascending";
  if (sorted === "desc") return "descending";
  return undefined;
}

interface PaginationInfo {
  page: number;
  totalPages: number;
  total: number;
  limit: number;
}

export type DataTableRowProps = Omit<ComponentProps<"tr">, "children">;

interface DataTableProps<TData, TValue> {
  columns: ColumnDef<TData, TValue>[];
  data: TData[];
  pagination?: PaginationInfo;
  onPageChange?: (page: number) => void;
  isLoading?: boolean;
  onRowClick?: (row: TData) => void;
  meta?: TableMeta<TData>;
  itemName?: string;
  sorting?: SortingState;
  onSortingChange?: OnChangeFn<SortingState>;
  getRowProps?: (row: TData) => DataTableRowProps;
  density?: TableDensity;
  label?: string;
  loadingRows?: number;
  empty?: ReactNode;
  error?: ReactNode;
}

export function DataTable<TData, TValue>({
  columns,
  data,
  pagination,
  onPageChange,
  isLoading = false,
  onRowClick,
  meta,
  itemName,
  sorting,
  onSortingChange,
  getRowProps,
  density,
  label,
  loadingRows = 5,
  empty,
  error,
}: DataTableProps<TData, TValue>) {
  const [internalSorting, setInternalSorting] = useState<SortingState>([]);
  const sortingIsControlled = sorting !== undefined;
  const [columnFilters, setColumnFilters] = useState<ColumnFiltersState>([]);

  const table = useReactTable({
    data,
    columns,
    getCoreRowModel: getCoreRowModel(),
    manualSorting: sortingIsControlled,
    onSortingChange:
      sortingIsControlled && onSortingChange
        ? onSortingChange
        : setInternalSorting,
    getSortedRowModel: getSortedRowModel(),
    onColumnFiltersChange: setColumnFilters,
    getFilteredRowModel: getFilteredRowModel(),
    state: {
      sorting: sorting ?? internalSorting,
      columnFilters,
    },
    meta,
  });

  const tableLabel = label ?? (itemName ? capitalize(itemName) : undefined);
  const scrollLabel = itemName ? t`Tabela de ${itemName}` : undefined;

  const frameClassName = "w-full min-w-0";

  const headerRow = table.getHeaderGroups().map((headerGroup) => (
    <TableRow key={headerGroup.id}>
      {headerGroup.headers.map((header) => {
        const columnMeta = header.column.columnDef.meta;
        return (
          <TableHead
            key={header.id}
            numeric={columnMeta?.numeric}
            aria-sort={ariaSort(header)}
            style={minWidthStyle(columnMeta)}
            className={cn(
              alignClassName(columnMeta),
              columnMeta?.headerClassName,
            )}
          >
            {header.isPlaceholder ? null : header.column.columnDef.header ? (
              flexRender(header.column.columnDef.header, header.getContext())
            ) : header.column.id === "actions" ? (
              <span className="sr-only">{t`Ações`}</span>
            ) : null}
          </TableHead>
        );
      })}
    </TableRow>
  ));

  if (isLoading) {
    const visibleColumns = table.getVisibleLeafColumns();
    return (
      <Frame
        data-slot="data-table"
        data-density={density}
        aria-busy="true"
        className={frameClassName}
      >
        <span role="status" className="sr-only">
          {itemName ? t`Carregando ${itemName}…` : t`Carregando…`}
        </span>
        <Table variant="card" aria-label={tableLabel} scrollLabel={scrollLabel}>
          <TableHeader>{headerRow}</TableHeader>
          <TableBody>
            {Array.from({ length: loadingRows }).map((_, i) => (
              <TableRow key={i} data-slot="table-skeleton-row">
                {visibleColumns.map((column) => (
                  <TableCell
                    key={column.id}
                    numeric={column.columnDef.meta?.numeric}
                    className={cn(
                      alignClassName(column.columnDef.meta),
                      column.columnDef.meta?.cellClassName,
                    )}
                  >
                    <Skeleton className="inline-block h-4 w-full max-w-48 align-middle" />
                  </TableCell>
                ))}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </Frame>
    );
  }

  const rows = table.getRowModel().rows;
  const footer =
    pagination && pagination.total > 0 ? (
      <DataTablePagination
        page={pagination.page}
        total={pagination.total}
        limit={pagination.limit}
        onPageChange={onPageChange}
        itemName={itemName}
      />
    ) : null;

  if (error || rows.length === 0) {
    return (
      <Frame
        data-slot="data-table"
        data-density={density}
        className={frameClassName}
      >
        <TableState>
          {error ?? empty ?? (
            <p className="px-6 py-10 text-center text-muted-foreground text-sm">
              {t`Nenhum resultado encontrado.`}
            </p>
          )}
        </TableState>
      </Frame>
    );
  }

  return (
    <Frame
      data-slot="data-table"
      data-density={density}
      className={frameClassName}
    >
      <Table variant="card" aria-label={tableLabel} scrollLabel={scrollLabel}>
        <TableHeader>{headerRow}</TableHeader>
        <TableBody>
          {rows.map((row) => {
            const {
              className: extraClassName,
              onClick: extraOnClick,
              onKeyDown: extraOnKeyDown,
              tabIndex: extraTabIndex,
              ...extraProps
            } = getRowProps?.(row.original) ?? {};
            const clickable = Boolean(onRowClick || extraOnClick);
            return (
              <TableRow
                key={row.id}
                data-state={row.getIsSelected() && "selected"}
                {...extraProps}
                className={cn(
                  clickable && "cursor-pointer outline-none",
                  extraClassName,
                )}
                tabIndex={extraTabIndex ?? (onRowClick ? 0 : undefined)}
                onClick={(event: MouseEvent<HTMLTableRowElement>) => {
                  if (!isRowOwnEvent(event)) return;
                  extraOnClick?.(event);
                  onRowClick?.(row.original);
                }}
                onKeyDown={(event) => {
                  if (extraOnKeyDown) {
                    extraOnKeyDown(event);
                    return;
                  }
                  if (!onRowClick || !isRowOwnEvent(event)) {
                    return;
                  }

                  if (event.key === "Enter" || event.key === " ") {
                    event.preventDefault();
                    onRowClick(row.original);
                  }
                }}
              >
                {row.getVisibleCells().map((cell) => {
                  const columnMeta = cell.column.columnDef.meta;
                  const content = flexRender(
                    cell.column.columnDef.cell,
                    cell.getContext(),
                  );
                  const truncate = columnMeta?.truncate;
                  const value = cell.getValue();
                  return (
                    <TableCell
                      key={cell.id}
                      numeric={columnMeta?.numeric}
                      className={cn(
                        alignClassName(columnMeta),
                        columnMeta?.cellClassName,
                      )}
                    >
                      {truncate ? (
                        <TruncatedText
                          size={truncate === true ? "md" : truncate}
                          text={typeof value === "string" ? value : undefined}
                        >
                          {content}
                        </TruncatedText>
                      ) : (
                        content
                      )}
                    </TableCell>
                  );
                })}
              </TableRow>
            );
          })}
        </TableBody>
      </Table>

      {footer}
    </Frame>
  );
}

function capitalize(text: string) {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

function isInteractiveEventTarget(target: EventTarget | null) {
  return (
    target instanceof HTMLElement &&
    Boolean(
      target.closest(
        'a,button,input,select,textarea,[role="button"],[role="link"],[role="checkbox"],[role="switch"],[role="menuitem"],[role="menuitemcheckbox"],[role="menuitemradio"],[role="option"]',
      ),
    )
  );
}

function isRowOwnEvent(event: {
  currentTarget: EventTarget & Element;
  target: EventTarget | null;
}): boolean {
  return (
    event.target instanceof Node &&
    event.currentTarget.contains(event.target) &&
    !isInteractiveEventTarget(event.target)
  );
}
