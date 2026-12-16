import { t } from "@lingui/core/macro";
import {
  type ColumnDef,
  type Header,
  type Row,
  type SortingState,
  type OnChangeFn,
  type ColumnFiltersState,
  type TableMeta,
  type VisibilityState,
  flexRender,
  getCoreRowModel,
  getSortedRowModel,
  getFilteredRowModel,
  useReactTable,
} from "@tanstack/react-table";
import { ChevronDownIcon } from "lucide-react";
import {
  useMemo,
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
import { Checkbox } from "./checkbox";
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

export type DataTableGroup<TData> = {
  id: string;
  label: ReactNode;
  leading?: ReactNode;
  count?: ReactNode;
  rows: ReadonlyArray<TData>;
};

export type DataTableSelection<TData> = {
  isSelected: (row: TData) => boolean;
  onToggle: (row: TData, options: { range: boolean }) => void;
  onToggleAll: () => void;
  all: boolean | "indeterminate";
  rowLabel: (row: TData) => string;
  allLabel?: string;
};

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
  groups?: ReadonlyArray<DataTableGroup<TData>>;
  collapsedGroups?: ReadonlySet<string>;
  onToggleGroup?: (id: string) => void;
  selection?: DataTableSelection<TData>;
  columnVisibility?: VisibilityState;
}

const SELECT_COLUMN_CLASS = "w-px pe-0";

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
  groups,
  collapsedGroups,
  onToggleGroup,
  selection,
  columnVisibility,
}: DataTableProps<TData, TValue>) {
  const [internalSorting, setInternalSorting] = useState<SortingState>([]);
  const sortingIsControlled = sorting !== undefined;
  const [columnFilters, setColumnFilters] = useState<ColumnFiltersState>([]);
  const rowsData = useMemo(
    () => (groups ? groups.flatMap((group) => group.rows) : data),
    [groups, data],
  );

  const table = useReactTable({
    data: rowsData,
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
      ...(columnVisibility ? { columnVisibility } : {}),
    },
    meta,
  });

  const tableLabel = label ?? (itemName ? capitalize(itemName) : undefined);
  const scrollLabel = itemName ? t`Tabela de ${itemName}` : undefined;
  const frameClassName = "w-full min-w-0";
  const visibleColumnCount =
    table.getVisibleLeafColumns().length + (selection ? 1 : 0);

  const headerRow = table.getHeaderGroups().map((headerGroup) => (
    <TableRow key={headerGroup.id}>
      {selection ? (
        <TableHead className={SELECT_COLUMN_CLASS}>
          <Checkbox
            data-slot="row-select-all"
            aria-label={selection.allLabel ?? t`Selecionar todas desta página`}
            checked={selection.all === true}
            indeterminate={selection.all === "indeterminate"}
            onClick={(event) => {
              event.preventDefault();
              selection.onToggleAll();
            }}
          />
        </TableHead>
      ) : null}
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
                {selection ? (
                  <TableCell className={SELECT_COLUMN_CLASS} />
                ) : null}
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

  const renderRow = (row: Row<TData>) => {
    const {
      className: extraClassName,
      onClick: extraOnClick,
      onKeyDown: extraOnKeyDown,
      tabIndex: extraTabIndex,
      ...extraProps
    } = getRowProps?.(row.original) ?? {};
    const clickable = Boolean(onRowClick || extraOnClick);
    const selected = selection?.isSelected(row.original) ?? false;
    return (
      <TableRow
        key={row.id}
        data-state={selected || row.getIsSelected() ? "selected" : undefined}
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
        {selection ? (
          <TableCell className={SELECT_COLUMN_CLASS}>
            <Checkbox
              data-slot="row-select"
              tabIndex={-1}
              aria-label={selection.rowLabel(row.original)}
              checked={selected}
              onClick={(event) => {
                event.preventDefault();
                event.stopPropagation();
                selection.onToggle(row.original, { range: event.shiftKey });
              }}
            />
          </TableCell>
        ) : null}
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
              empty={columnMeta?.empty?.()}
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
  };

  const anySelected = selection
    ? rows.some((row) => selection.isSelected(row.original))
    : false;

  const body = groups ? (
    groups.map((group, index) => {
      const members = new Set<TData>(group.rows);
      const groupRows = rows.filter((row) => members.has(row.original));
      if (groupRows.length === 0) return null;
      const collapsed = collapsedGroups?.has(group.id) ?? false;
      const bodyId = `group-${index}`;
      return (
        <DataTableGroupSection
          key={group.id}
          group={group}
          first={index === 0}
          collapsed={collapsed}
          columnCount={visibleColumnCount}
          onToggle={onToggleGroup ? () => onToggleGroup(group.id) : undefined}
          bodyId={bodyId}
        >
          {collapsed ? null : (
            <TableBody id={bodyId} data-slot="table-group-body">
              {groupRows.map(renderRow)}
            </TableBody>
          )}
        </DataTableGroupSection>
      );
    })
  ) : (
    <TableBody>{rows.map(renderRow)}</TableBody>
  );

  return (
    <Frame
      data-slot="data-table"
      data-density={density}
      data-selectable={selection ? "" : undefined}
      data-selecting={anySelected ? "" : undefined}
      data-grouped={groups ? "" : undefined}
      className={frameClassName}
    >
      <Table variant="card" aria-label={tableLabel} scrollLabel={scrollLabel}>
        <TableHeader>{headerRow}</TableHeader>
        {body}
      </Table>

      {footer}
    </Frame>
  );
}

function DataTableGroupSection<TData>({
  group,
  first,
  collapsed,
  columnCount,
  onToggle,
  bodyId,
  children,
}: {
  group: DataTableGroup<TData>;
  first: boolean;
  collapsed: boolean;
  columnCount: number;
  onToggle?: () => void;
  bodyId: string;
  children: ReactNode;
}) {
  const count = group.count ?? group.rows.length;
  const content = (
    <>
      {group.leading}
      <span className="font-medium text-foreground">{group.label}</span>
      <span className="text-muted-foreground tabular-nums">{count}</span>
    </>
  );
  return (
    <>
      <tbody data-slot="table-group-header" data-first={first ? "" : undefined}>
        <tr>
          <th
            colSpan={columnCount}
            scope="colgroup"
            className={cn(
              "px-1.5 pb-1.5 text-start font-normal text-sm",
              first ? "pt-2" : "pt-4",
            )}
          >
            {onToggle ? (
              <button
                type="button"
                aria-expanded={!collapsed}
                aria-controls={collapsed ? undefined : bodyId}
                onClick={onToggle}
                className="-mx-1 inline-flex h-7 items-center gap-2 rounded-md px-1 outline-none hover:bg-foreground/4 focus-visible:ring-2 focus-visible:ring-ring max-sm:h-11"
              >
                <ChevronDownIcon
                  aria-hidden
                  className={cn(
                    "size-3.5 text-muted-foreground transition-transform duration-150 motion-reduce:transition-none",
                    collapsed && "-rotate-90",
                  )}
                />
                {content}
              </button>
            ) : (
              <span className="inline-flex h-7 items-center gap-2">
                {content}
              </span>
            )}
          </th>
        </tr>
      </tbody>
      {children}
    </>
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
