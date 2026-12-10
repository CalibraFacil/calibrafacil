import { Fragment, ReactNode, useMemo, useState } from 'react'
import {
  type Column,
  type ColumnDef,
  type ColumnFiltersState,
  type Row,
  type RowData,
  type SortingState,
  type VisibilityState,
  flexRender,
  getCoreRowModel,
  getFacetedRowModel,
  getFacetedUniqueValues,
  getFilteredRowModel,
  getSortedRowModel,
  useReactTable,
} from '@tanstack/react-table'
import type { IconSvgElement } from '@hugeicons/react'
import { Search01Icon } from '@hugeicons/core-free-icons'
import { formatNumber } from '@calibra-facil/shared/format'

import { Button } from '@calibra-facil/ui/button'
import { Checkbox } from '@calibra-facil/ui/checkbox'
import { DataTableColumnHeader } from '@calibra-facil/ui/data-table-column-header'
import {
  DataTableFacetedFilter,
  type FacetOption,
} from '@calibra-facil/ui/data-table-faceted-filter'
import { DataTableViewOptions } from '@calibra-facil/ui/data-table-view-options'
import { EmptyState } from '@calibra-facil/ui/empty'
import { Frame } from '@calibra-facil/ui/frame'
import {
  ListFilterTabs,
  ListFooter,
  ListFrame,
  ListPagination,
  ListSearch,
  ListToolbar,
  ListToolbarEnd,
  clampListPage,
} from '@calibra-facil/ui/list-frame'
import { Skeleton } from '@calibra-facil/ui/skeleton'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@calibra-facil/ui/table'
import { useDebouncedSearch } from '@calibra-facil/ui/use-debounced-search'
import { cn } from '@calibra-facil/ui/utils'
import { StackedRows, StackedRowsSkeleton } from '@/shared/stacked-rows'

// Optional per-column display label (column-visibility menu) and numeric flag
// (right-aligned header and cells).
declare module '@tanstack/react-table' {
  interface ColumnMeta<TData extends RowData, TValue> {
    label?: string
    numeric?: boolean
  }
}

export type FacetConfig = {
  columnId: string
  title: string
  options: readonly FacetOption[]
}

/**
 * The one status-like facet of a list, shown as count tabs above the table
 * ("Todos 42 · Vencido 3 · …"). Counts follow the search and the other facets,
 * so a tab's number is the number of rows it will show. Controlled when
 * `value`/`onValueChange` are given (URL state), local otherwise. `'all'` means
 * no filter.
 */
export type PrimaryFilter = {
  columnId: string
  options: readonly FacetOption[]
  allLabel?: string
  ariaLabel?: string
  value?: string
  onValueChange?: (value: string) => void
  initialValue?: string
  /** `false` when the page drives the filter itself (clickable tiles): no tab row. */
  showTabs?: boolean
}

export type BulkSelection = {
  clear: () => void
  keepOnly: (rowIds: ReadonlyArray<string>) => void
}

const ALL = 'all'
const DEFAULT_NOUN = ['registro', 'registros'] as const
const EMPTY_FACETS: ReadonlyArray<FacetConfig> = []
const EMPTY_SORTING: SortingState = []
const EMPTY_FILTERS: ColumnFiltersState = []

/** Exact match against a list of wanted values (a string cell or an array cell). */
function matchesAnyOf(value: unknown, wanted: unknown): boolean {
  if (!Array.isArray(wanted) || wanted.length === 0) return true
  const cellValues: unknown[] = Array.isArray(value) ? value : [value]
  return wanted.some((entry) => cellValues.includes(entry))
}

// `arrIncludesSome` substring-matches a string cell ('NOT_EXPORTED' contains
// 'EXPORTED'): exact matching keeps a status filter honest.
function exactIncludesSome<TData>(
  row: Row<TData>,
  columnId: string,
  filterValue: unknown,
): boolean {
  return matchesAnyOf(row.getValue(columnId), filterValue)
}

// Global search: case-insensitive substring match across every cell value.
function globalIncludesFilter<TData>(
  row: Row<TData>,
  _columnId: string,
  filterValue: unknown,
): boolean {
  const query = String(filterValue).trim().toLowerCase()
  if (!query) return true
  return row.getAllCells().some((cell) =>
    String(cell.getValue() ?? '')
      .toLowerCase()
      .includes(query),
  )
}

function createSelectionColumn<TData>(): ColumnDef<TData, unknown> {
  return {
    id: '__select',
    enableSorting: false,
    enableHiding: false,
    header: ({ table }) => {
      const rows = table
        .getFilteredRowModel()
        .rows.filter((row) => row.getCanSelect())
      const selected = rows.filter((row) => row.getIsSelected()).length
      return (
        <Checkbox
          aria-label="Selecionar todos"
          checked={rows.length > 0 && selected === rows.length}
          indeterminate={selected > 0 && selected < rows.length}
          onCheckedChange={(value) => {
            const next = value === true
            table.setRowSelection((current) => {
              const draft = { ...current }
              for (const row of rows) {
                if (next) draft[row.id] = true
                else delete draft[row.id]
              }
              return draft
            })
          }}
        />
      )
    },
    cell: ({ row }) => (
      <Checkbox
        aria-label="Selecionar linha"
        checked={row.getIsSelected()}
        disabled={!row.getCanSelect()}
        onCheckedChange={(value) => row.toggleSelected(value === true)}
      />
    ),
  }
}

function isInteractiveTarget(target: EventTarget | null) {
  return (
    target instanceof HTMLElement &&
    Boolean(
      target.closest(
        'a,button,input,select,textarea,[role="button"],[role="link"],[role="checkbox"],[role="switch"],[role="menuitem"],[role="menuitemcheckbox"],[role="menuitemradio"],[role="option"]',
      ),
    )
  )
}

/**
 * Only events from the row's own DOM open it: React bubbles events through
 * portals, so a menu or dialog opened from a cell would otherwise reach the row
 * (same rule as the shared DataTable).
 */
function isRowOwnEvent(event: {
  currentTarget: EventTarget & Element
  target: EventTarget | null
}): boolean {
  return (
    event.target instanceof Node &&
    event.currentTarget.contains(event.target) &&
    !isInteractiveTarget(event.target)
  )
}

/** A sortable column header; `numeric` right-aligns it over a numeric column. */
export function SortHeader<TData, TValue>({
  column,
  title,
  numeric = false,
}: {
  column: Column<TData, TValue>
  title: string
  numeric?: boolean
}) {
  return (
    <div className={cn(numeric && 'flex justify-end')}>
      <DataTableColumnHeader
        column={column}
        title={title}
        className={cn(numeric && '-me-2.5 ms-0')}
      />
    </div>
  )
}

export function FinanceDataTable<TData>({
  columns,
  data,
  isLoading = false,
  getRowId,
  facets = EMPTY_FACETS,
  primaryFilter,
  searchPlaceholder = 'Buscar…',
  enableSearch = true,
  search,
  onSearchChange,
  enableRowSelection = false,
  bulkActions,
  onRowClick,
  initialSorting = EMPTY_SORTING,
  initialColumnFilters = EMPTY_FILTERS,
  facetFilters,
  onFacetFiltersChange,
  pageSize = 12,
  itemNoun = DEFAULT_NOUN,
  emptyState = 'Nenhum resultado.',
  emptyDescription,
  emptyIcon,
  emptyActions,
  renderMobileRow,
  mobileLabel = 'Registros',
  toolbarEnd,
  tableLabel,
}: {
  columns: ColumnDef<TData, unknown>[]
  data: TData[]
  isLoading?: boolean
  getRowId?: (row: TData) => string
  facets?: ReadonlyArray<FacetConfig>
  primaryFilter?: PrimaryFilter
  searchPlaceholder?: string
  enableSearch?: boolean
  /** The committed search (URL state). Local state when omitted. */
  search?: string
  /** Called once typing pauses; the caller writes it to the URL. */
  onSearchChange?: (value: string) => void
  enableRowSelection?: boolean | ((row: Row<TData>) => boolean)
  /**
   * The bulk controls over the selected rows. `selection.clear` empties the
   * selection; `selection.keepOnly(rowIds)` narrows it to those row ids (what a
   * partial failure leaves selected for a retry).
   */
  bulkActions?: (selected: TData[], selection: BulkSelection) => ReactNode
  onRowClick?: (row: TData) => void
  initialSorting?: SortingState
  initialColumnFilters?: ColumnFiltersState
  /**
   * The facet filters as page state (the URL): controlled when given together
   * with `onFacetFiltersChange`, local (from `initialColumnFilters`) otherwise.
   */
  facetFilters?: ColumnFiltersState
  onFacetFiltersChange?: (filters: ColumnFiltersState) => void
  pageSize?: number
  /** [singular, plural]: the footer reads "1–12 de 47 documentos". */
  itemNoun?: readonly [string, string]
  /** Title of the "nothing registered yet" state (the table has no rows at all). */
  emptyState?: string
  emptyDescription?: ReactNode
  emptyIcon?: IconSvgElement
  emptyActions?: ReactNode
  /** The phone layout (below `md`): one `<li>` per row, usually a `StackedRow`. */
  renderMobileRow?: (row: TData) => ReactNode
  mobileLabel?: string
  /** Extra controls at the right end of the toolbar. */
  toolbarEnd?: ReactNode
  /** Accessible name of the scrolling table region. */
  tableLabel?: string
}) {
  const [sorting, setSorting] = useState<SortingState>(initialSorting)
  const [localFacetFilters, setLocalFacetFilters] =
    useState<ColumnFiltersState>(initialColumnFilters)
  const secondaryFilters = facetFilters ?? localFacetFilters
  function setSecondaryFilters(next: ColumnFiltersState) {
    if (onFacetFiltersChange) onFacetFiltersChange(next)
    else setLocalFacetFilters(next)
  }
  const [columnVisibility, setColumnVisibility] = useState<VisibilityState>({})
  const [rowSelection, setRowSelection] = useState({})
  const [localSearch, setLocalSearch] = useState('')
  const [localPrimary, setLocalPrimary] = useState(
    primaryFilter?.initialValue ?? ALL,
  )
  const [pageState, setPageState] = useState(1)

  const committedSearch = search ?? localSearch
  const primaryValue = primaryFilter?.value ?? localPrimary
  const primaryColumnId = primaryFilter?.columnId

  // The box follows the keys; list and counts follow the committed value. The
  // timer fires later: it only calls setters (and the caller's URL writer).
  const searchBox = useDebouncedSearch({
    committed: committedSearch,
    delayMs: onSearchChange ? undefined : 0,
    onCommit: (value) => {
      if (onSearchChange) onSearchChange(value)
      else setLocalSearch(value)
      setPageState(1)
    },
  })

  const allColumns = useMemo<ColumnDef<TData, unknown>[]>(
    () =>
      enableRowSelection
        ? [createSelectionColumn<TData>(), ...columns]
        : columns,
    [columns, enableRowSelection],
  )

  // A deep link may name several values (`OPEN,OVERDUE`): one tab that shows
  // the rows of all of them.
  const columnFilters = useMemo<ColumnFiltersState>(
    () =>
      primaryColumnId && primaryValue !== ALL
        ? [
            ...secondaryFilters,
            { id: primaryColumnId, value: primaryValue.split(',') },
          ]
        : secondaryFilters,
    [primaryColumnId, primaryValue, secondaryFilters],
  )

  const table = useReactTable({
    data,
    columns: allColumns,
    state: {
      sorting,
      columnFilters,
      columnVisibility,
      rowSelection,
      globalFilter: committedSearch,
    },
    enableRowSelection,
    getRowId,
    globalFilterFn: globalIncludesFilter,
    filterFns: { arrIncludesSome: exactIncludesSome },
    onSortingChange: (updater) => {
      setSorting(updater)
      setPageState(1)
    },
    onColumnFiltersChange: (updater) => {
      const next =
        typeof updater === 'function' ? updater(columnFilters) : updater
      setSecondaryFilters(next.filter((entry) => entry.id !== primaryColumnId))
      setPageState(1)
    },
    onColumnVisibilityChange: setColumnVisibility,
    onRowSelectionChange: setRowSelection,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getFilteredRowModel: getFilteredRowModel(),
    getFacetedRowModel: getFacetedRowModel(),
    getFacetedUniqueValues: getFacetedUniqueValues(),
  })

  const isFiltered =
    secondaryFilters.length > 0 ||
    primaryValue !== ALL ||
    committedSearch.trim() !== ''
  const filteredRows = table.getRowModel().rows
  const filteredCount = filteredRows.length
  const page = clampListPage(pageState, pageSize, filteredCount)
  const pageRows = filteredRows.slice((page - 1) * pageSize, page * pageSize)
  const pageCount = Math.max(1, Math.ceil(filteredCount / pageSize))
  const selectedRows = table
    .getFilteredSelectedRowModel()
    .rows.map((row) => row.original)
  const noun = filteredCount === 1 ? itemNoun[0] : itemNoun[1]

  const primaryCounts = (() => {
    if (!primaryFilter) return null
    const base = table
      .getCoreRowModel()
      .rows.filter(
        (row) =>
          globalIncludesFilter(row, '', committedSearch) &&
          secondaryFilters.every((entry) =>
            matchesAnyOf(row.getValue(entry.id), entry.value),
          ),
      )
    const counts = new Map<string, number>()
    for (const row of base) {
      const value: unknown = row.getValue(primaryFilter.columnId)
      const list: unknown[] = Array.isArray(value) ? value : [value]
      for (const entry of new Set(list)) {
        if (typeof entry === 'string') {
          counts.set(entry, (counts.get(entry) ?? 0) + 1)
        }
      }
    }
    return { all: base.length, byValue: counts, rows: base }
  })()

  // The tab of a multi-value link ("Aberto + Vencido"), shown only while active.
  const combinedTab = (() => {
    if (!primaryFilter || !primaryCounts || !primaryValue.includes(',')) {
      return null
    }
    const parts = primaryValue.split(',')
    return {
      value: primaryValue,
      label: parts
        .map(
          (part) =>
            primaryFilter.options.find((option) => option.value === part)
              ?.label ?? part,
        )
        .join(' + '),
      count: primaryCounts.rows.filter((row) =>
        matchesAnyOf(row.getValue(primaryFilter.columnId), parts),
      ).length,
    }
  })()

  function setPrimary(value: string) {
    if (primaryFilter?.onValueChange) primaryFilter.onValueChange(value)
    else setLocalPrimary(value)
    setPageState(1)
  }

  function clearFilters() {
    searchBox.reset()
    if (onSearchChange) onSearchChange('')
    else setLocalSearch('')
    if (primaryFilter) setPrimary(ALL)
    setSecondaryFilters([])
    setPageState(1)
  }

  const tableClassName =
    !renderMobileRow && table.getVisibleLeafColumns().length > 4
      ? 'min-w-[44rem] lg:min-w-0'
      : undefined

  if (isLoading) {
    return (
      <ListFrame aria-busy="true">
        <ListToolbar>
          <Skeleton className="h-8 w-full sm:w-72" />
        </ListToolbar>
        <div className="hidden md:block">
          <Frame data-slot="data-table" className="w-full">
            <Table variant="card" className={tableClassName}>
              <TableHeader>
                <TableRow>
                  {allColumns.map((_column, index) => (
                    <TableHead key={index}>
                      <Skeleton className="h-3.5 w-20" />
                    </TableHead>
                  ))}
                </TableRow>
              </TableHeader>
              <TableBody>
                {Array.from({ length: 5 }).map((_row, rowIndex) => (
                  <TableRow key={rowIndex}>
                    {allColumns.map((_column, index) => (
                      <TableCell key={index} className="h-12">
                        <Skeleton className="h-4 w-full max-w-40" />
                      </TableCell>
                    ))}
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </Frame>
        </div>
        <div className="md:hidden">
          <StackedRowsSkeleton label={`Carregando ${itemNoun[1]}`} />
        </div>
      </ListFrame>
    )
  }

  // Nothing registered at all: a designed empty state instead of an empty table.
  if (data.length === 0) {
    return (
      <div className="rounded-xl border bg-card">
        <EmptyState
          size="sm"
          icon={emptyIcon ?? Search01Icon}
          title={emptyState}
          description={emptyDescription}
          actions={emptyActions}
        />
      </div>
    )
  }

  const hasSelection =
    Boolean(enableRowSelection) && selectedRows.length > 0 && bulkActions

  return (
    <ListFrame>
      <ListToolbar>
        {hasSelection ? (
          <div className="flex min-h-8 w-full flex-wrap items-center gap-2 px-1">
            <span className="font-medium text-sm tabular-nums">
              {formatNumber(selectedRows.length)}{' '}
              {selectedRows.length === 1 ? 'selecionado' : 'selecionados'}
            </span>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => table.resetRowSelection()}
            >
              Limpar seleção
            </Button>
            <div className="ms-auto flex flex-wrap items-center gap-2">
              {bulkActions(selectedRows, {
                clear: () => table.resetRowSelection(),
                keepOnly: (rowIds) =>
                  table.setRowSelection(
                    Object.fromEntries(rowIds.map((id) => [id, true])),
                  ),
              })}
            </div>
          </div>
        ) : (
          <>
            {enableSearch ? (
              <ListSearch
                value={searchBox.value}
                onValueChange={searchBox.onChange}
                placeholder={searchPlaceholder}
              />
            ) : null}
            {primaryFilter &&
            primaryCounts &&
            primaryFilter.showTabs !== false ? (
              <ListFilterTabs
                value={primaryValue}
                onValueChange={setPrimary}
                aria-label={primaryFilter.ariaLabel ?? 'Filtrar por situação'}
                items={[
                  {
                    value: ALL,
                    label: primaryFilter.allLabel ?? 'Todos',
                    count: primaryCounts.all,
                  },
                  ...primaryFilter.options.map((option) => ({
                    value: option.value,
                    label: option.label,
                    count: primaryCounts.byValue.get(option.value) ?? 0,
                  })),
                  ...(combinedTab ? [combinedTab] : []),
                ]}
              />
            ) : null}
            {facets.map((facet) => (
              <DataTableFacetedFilter
                key={facet.columnId}
                column={table.getColumn(facet.columnId)}
                title={facet.title}
                options={facet.options}
              />
            ))}
            <ListToolbarEnd>
              {toolbarEnd}
              <DataTableViewOptions table={table} />
            </ListToolbarEnd>
          </>
        )}
      </ListToolbar>

      {filteredCount === 0 ? (
        <div className="rounded-xl border bg-card">
          <EmptyState
            size="sm"
            icon={Search01Icon}
            title="Nenhum resultado"
            description="Nada corresponde à busca e aos filtros atuais."
            actions={
              isFiltered ? (
                <Button variant="outline" onClick={clearFilters}>
                  Limpar filtros
                </Button>
              ) : null
            }
          />
        </div>
      ) : (
        <>
          <div className={cn(renderMobileRow && 'hidden md:block')}>
            <Frame data-slot="data-table" className="w-full">
              <Table
                variant="card"
                scrollLabel={tableLabel ?? `Tabela de ${itemNoun[1]}`}
                className={tableClassName}
              >
                <TableHeader>
                  {table.getHeaderGroups().map((headerGroup) => (
                    <TableRow key={headerGroup.id}>
                      {headerGroup.headers.map((header) => (
                        <TableHead
                          key={header.id}
                          className={cn(
                            header.column.columnDef.meta?.numeric && 'text-end',
                          )}
                        >
                          {header.isPlaceholder
                            ? null
                            : flexRender(
                                header.column.columnDef.header,
                                header.getContext(),
                              )}
                        </TableHead>
                      ))}
                    </TableRow>
                  ))}
                </TableHeader>
                <TableBody>
                  {pageRows.map((row) => (
                    <TableRow
                      key={row.id}
                      data-state={row.getIsSelected() ? 'selected' : undefined}
                      className={
                        onRowClick
                          ? 'cursor-pointer outline-none focus-visible:*:[td]:bg-accent'
                          : undefined
                      }
                      tabIndex={onRowClick ? 0 : undefined}
                      onClick={(event) => {
                        if (!isRowOwnEvent(event)) return
                        onRowClick?.(row.original)
                      }}
                      onKeyDown={(event) => {
                        if (!onRowClick || !isRowOwnEvent(event)) return
                        if (event.key === 'Enter' || event.key === ' ') {
                          event.preventDefault()
                          onRowClick(row.original)
                        }
                      }}
                    >
                      {row.getVisibleCells().map((cell) => (
                        <TableCell
                          key={cell.id}
                          className={cn(
                            cell.column.columnDef.meta?.numeric &&
                              'text-end tabular-nums',
                          )}
                        >
                          {flexRender(
                            cell.column.columnDef.cell,
                            cell.getContext(),
                          )}
                        </TableCell>
                      ))}
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </Frame>
          </div>
          {renderMobileRow ? (
            <div className="md:hidden">
              <StackedRows label={mobileLabel}>
                {pageRows.map((row) => (
                  <Fragment key={row.id}>
                    {renderMobileRow(row.original)}
                  </Fragment>
                ))}
              </StackedRows>
            </div>
          ) : null}
        </>
      )}

      {filteredCount > 0 ? (
        <ListFooter>
          {pageCount > 1 ? (
            <ListPagination
              page={page}
              pageSize={pageSize}
              total={filteredCount}
              onPageChange={setPageState}
              itemLabel={noun}
              label={`Paginação de ${itemNoun[1]}`}
            />
          ) : (
            <span>
              {filteredCount !== data.length
                ? `${formatNumber(filteredCount)} de ${formatNumber(data.length)} ${itemNoun[1]}`
                : `${formatNumber(filteredCount)} ${noun}`}
            </span>
          )}
        </ListFooter>
      ) : null}
    </ListFrame>
  )
}
