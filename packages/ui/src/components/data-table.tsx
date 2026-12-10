import {
  type ColumnDef,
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
import { useState } from "react";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "./table";
import { Frame, FrameFooter } from "./frame";
import { Skeleton } from "./skeleton";
import { DataTablePagination } from "./data-table-pagination";

interface PaginationInfo {
  page: number;
  totalPages: number;
  total: number;
  limit: number;
}

interface DataTableProps<TData, TValue> {
  columns: ColumnDef<TData, TValue>[];
  data: TData[];
  pagination?: PaginationInfo;
  onPageChange?: (page: number) => void;
  isLoading?: boolean;
  onRowClick?: (row: TData) => void;
  meta?: TableMeta<TData>;
  /** Noun used by the pagination summary (e.g. "ordens de serviço"). */
  itemName?: string;
  /**
   * Controlled sorting: when provided, the table stops sorting rows itself
   * (`manualSorting`) and reports header clicks via `onSortingChange` — for
   * server-side sorting alongside server-side pagination.
   */
  sorting?: SortingState;
  onSortingChange?: OnChangeFn<SortingState>;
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

  // Wider tables keep a readable width on a phone and scroll sideways inside
  // the frame, instead of squeezing every column to a word per line.
  const tableClassName =
    columns.length > 4 ? "min-w-[48rem] lg:min-w-0" : undefined;

  if (isLoading) {
    return (
      <Frame data-slot="data-table" aria-busy="true" className="w-full">
        <Table variant="card" className={tableClassName}>
          <TableHeader>
            <TableRow>
              {columns.map((_, i) => (
                <TableHead key={i}>
                  <Skeleton className="h-3.5 w-20" />
                </TableHead>
              ))}
            </TableRow>
          </TableHeader>
          <TableBody>
            {Array.from({ length: 5 }).map((_, i) => (
              <TableRow key={i}>
                {columns.map((_, j) => (
                  <TableCell key={j} className="h-12">
                    <Skeleton className="h-4 w-full max-w-48" />
                  </TableCell>
                ))}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </Frame>
    );
  }

  const showPagination = Boolean(
    pagination && pagination.totalPages > 1 && onPageChange,
  );

  return (
    <Frame data-slot="data-table" className="w-full">
      <Table
        variant="card"
        scrollLabel={itemName ? `Tabela de ${itemName}` : undefined}
        className={
          table.getVisibleLeafColumns().length > 4
            ? "min-w-[48rem] lg:min-w-0"
            : undefined
        }
      >
        <TableHeader>
          {table.getHeaderGroups().map((headerGroup) => (
            <TableRow key={headerGroup.id}>
              {headerGroup.headers.map((header) => (
                <TableHead key={header.id}>
                  {header.isPlaceholder ? null : header.column.columnDef
                      .header ? (
                    flexRender(
                      header.column.columnDef.header,
                      header.getContext(),
                    )
                  ) : header.column.id === "actions" ? (
                    // A row-actions column still needs a header name.
                    <span className="sr-only">Ações</span>
                  ) : null}
                </TableHead>
              ))}
            </TableRow>
          ))}
        </TableHeader>
        <TableBody>
          {table.getRowModel().rows?.length ? (
            table.getRowModel().rows.map((row) => (
              <TableRow
                key={row.id}
                data-state={row.getIsSelected() && "selected"}
                className={
                  onRowClick
                    ? // A <tr> takes no ring in a collapsed-border table: the
                      // focused row is tinted and framed by inset shadows on
                      // its cells (top/bottom on each, the side on the ends).
                      "cursor-pointer outline-none [&:focus-visible>td]:bg-accent [&:focus-visible>td]:shadow-[inset_0_2px_0_var(--primary),inset_0_-2px_0_var(--primary)] [&:focus-visible>td:first-child]:shadow-[inset_2px_0_0_var(--primary),inset_0_2px_0_var(--primary),inset_0_-2px_0_var(--primary)] [&:focus-visible>td:last-child]:shadow-[inset_-2px_0_0_var(--primary),inset_0_2px_0_var(--primary),inset_0_-2px_0_var(--primary)]"
                    : ""
                }
                tabIndex={onRowClick ? 0 : undefined}
                onClick={(event) => {
                  if (!isRowOwnEvent(event)) return;

                  onRowClick?.(row.original);
                }}
                onKeyDown={(event) => {
                  if (!onRowClick || !isRowOwnEvent(event)) {
                    return;
                  }

                  if (event.key === "Enter" || event.key === " ") {
                    event.preventDefault();
                    onRowClick(row.original);
                  }
                }}
              >
                {row.getVisibleCells().map((cell) => (
                  <TableCell key={cell.id}>
                    {flexRender(cell.column.columnDef.cell, cell.getContext())}
                  </TableCell>
                ))}
              </TableRow>
            ))
          ) : (
            <TableRow>
              <TableCell
                colSpan={columns.length}
                className="h-24 text-center text-muted-foreground"
              >
                Nenhum resultado encontrado.
              </TableCell>
            </TableRow>
          )}
        </TableBody>
      </Table>

      {showPagination && pagination && onPageChange ? (
        <FrameFooter className="px-2 py-2">
          <DataTablePagination
            page={pagination.page}
            total={pagination.total}
            limit={pagination.limit}
            onPageChange={onPageChange}
            itemName={itemName}
          />
        </FrameFooter>
      ) : null}
    </Frame>
  );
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

/**
 * Whether a click or key event on a row should open it. React bubbles events
 * through portals along the component tree, so a menu, popover or dialog opened
 * from a cell (rendered elsewhere in the DOM) would otherwise reach the row:
 * only events whose target is inside the row's own DOM, and not on an
 * interactive element in it, count.
 */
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
