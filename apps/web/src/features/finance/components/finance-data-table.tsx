import { Fragment, ReactNode, useMemo, useState } from 'react'
import {
  type Column,
  type ColumnDef,
  type ColumnFiltersState,
  type Row,
  type RowSelectionState,
  type SortingState,
  type Table as TanstackTable,
  type VisibilityState,
  getCoreRowModel,
  getFacetedRowModel,
  getFacetedUniqueValues,
  getFilteredRowModel,
  getSortedRowModel,
  useReactTable,
} from '@tanstack/react-table'
import { SearchIcon, type LucideIcon } from 'lucide-react'
import { plural, t } from '@lingui/core/macro'

import { Button } from '@calibra-facil/ui/button'
import { Checkbox } from '@calibra-facil/ui/checkbox'
import { DataTable, type DataTableRowProps } from '@calibra-facil/ui/data-table'
import { DataTableColumnHeader } from '@calibra-facil/ui/data-table-column-header'
import {
  DataTableFacetedFilter,
  type FacetOption,
} from '@calibra-facil/ui/data-table-faceted-filter'
import { DataTableViewOptions } from '@calibra-facil/ui/data-table-view-options'
import { EmptyState } from '@calibra-facil/ui/empty'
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
import { TableState, type TableDensity } from '@calibra-facil/ui/table'
import { useDebouncedSearch } from '@calibra-facil/ui/use-debounced-search'
import { cn } from '@calibra-facil/ui/utils'
import { StackedRows, StackedRowsSkeleton } from '@/shared/stacked-rows'

export type FacetConfig = {
  columnId: string
  title: string
  options: readonly FacetOption[]
}

export type PrimaryFilter = {
  columnId: string
  options: readonly FacetOption[]
  allLabel?: string
  ariaLabel?: string
  value?: string
  onValueChange?: (value: string) => void
  initialValue?: string
  showTabs?: boolean
}

export type BulkSelection = {
  clear: () => void
  keepOnly: (rowIds: ReadonlyArray<string>) => void
}

const ALL = 'all'
const EMPTY_FACETS: ReadonlyArray<FacetConfig> = []
const EMPTY_SORTING: SortingState = []
const EMPTY_FILTERS: ColumnFiltersState = []

function matchesAnyOf(value: unknown, wanted: unknown): boolean {
  if (!Array.isArray(wanted) || wanted.length === 0) return true
  const cellValues: unknown[] = Array.isArray(value) ? value : [value]
  return wanted.some((entry) => cellValues.includes(entry))
}

function exactIncludesSome<TData>(
  row: Row<TData>,
  columnId: string,
  filterValue: unknown,
): boolean {
  return matchesAnyOf(row.getValue(columnId), filterValue)
}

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

function createSelectionColumn<TData>(
  table: TanstackTable<TData>,
  rowOf: (original: TData) => Row<TData> | undefined,
): ColumnDef<TData, unknown> {
  return {
    id: '__select',
    enableSorting: false,
    enableHiding: false,
    header: () => {
      const listed = table.getFilteredRowModel().rows
      const rows = listed.filter((row) => row.getCanSelect())
      const selected = rows.filter((row) => row.getIsSelected()).length
      const everyListedSelected =
        listed.length > 0 && selected === listed.length
      const everySelectableSelected =
        rows.length > 0 && selected === rows.length
      return (
        <Checkbox
          aria-label={t`Selecionar todos`}
          checked={everyListedSelected}
          indeterminate={selected > 0 && !everyListedSelected}
          onCheckedChange={() => {
            const next = !everySelectableSelected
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
    cell: ({ row }) => {
      const source = rowOf(row.original)
      return (
        <Checkbox
          aria-label={t`Selecionar linha`}
          checked={source?.getIsSelected() ?? false}
          disabled={!source?.getCanSelect()}
          onCheckedChange={(value) => source?.toggleSelected(value === true)}
        />
      )
    },
  }
}

export function SortHeader<TData, TValue>({
  column,
  title,
}: {
  column: Column<TData, TValue>
  title: string
}) {
  return <DataTableColumnHeader column={column} title={title} />
}

export function FinanceDataTable<TData>({
  columns,
  data,
  isLoading = false,
  getRowId,
  facets = EMPTY_FACETS,
  primaryFilter,
  searchPlaceholder = t`Buscar…`,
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
  pageSize = 25,
  itemNoun = [t`registro`, t`registros`],
  emptyState = t`Nenhum resultado.`,
  emptyDescription,
  emptyIcon,
  emptyActions,
  renderMobileRow,
  mobileLabel = t`Registros`,
  toolbarEnd,
  tableLabel,
  density = 'default',
  rowSelection: controlledRowSelection,
  onRowSelectionChange,
}: {
  columns: ColumnDef<TData, unknown>[]
  data: TData[]
  isLoading?: boolean
  getRowId?: (row: TData) => string
  facets?: ReadonlyArray<FacetConfig>
  primaryFilter?: PrimaryFilter
  searchPlaceholder?: string
  enableSearch?: boolean
  search?: string
  onSearchChange?: (value: string) => void
  enableRowSelection?: boolean | ((row: Row<TData>) => boolean)
  bulkActions?: (selected: TData[], selection: BulkSelection) => ReactNode
  onRowClick?: (row: TData) => void
  initialSorting?: SortingState
  initialColumnFilters?: ColumnFiltersState
  facetFilters?: ColumnFiltersState
  onFacetFiltersChange?: (filters: ColumnFiltersState) => void
  pageSize?: number
  itemNoun?: readonly [string, string]
  emptyState?: string
  emptyDescription?: ReactNode
  emptyIcon?: LucideIcon
  emptyActions?: ReactNode
  renderMobileRow?: (row: TData) => ReactNode
  mobileLabel?: string
  toolbarEnd?: ReactNode
  tableLabel?: string
  density?: TableDensity
  rowSelection?: RowSelectionState
  onRowSelectionChange?: (next: RowSelectionState) => void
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
  const [localRowSelection, setLocalRowSelection] = useState<RowSelectionState>(
    {},
  )
  const rowSelection = controlledRowSelection ?? localRowSelection
  const [localSearch, setLocalSearch] = useState('')
  const [localPrimary, setLocalPrimary] = useState(
    primaryFilter?.initialValue ?? ALL,
  )
  const [pageState, setPageState] = useState(1)

  const committedSearch = search ?? localSearch
  const primaryValue = primaryFilter?.value ?? localPrimary
  const primaryColumnId = primaryFilter?.columnId

  const searchBox = useDebouncedSearch({
    committed: committedSearch,
    delayMs: onSearchChange ? undefined : 0,
    onCommit: (value) => {
      if (onSearchChange) onSearchChange(value)
      else setLocalSearch(value)
      setPageState(1)
    },
  })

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
    columns,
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
    onRowSelectionChange: (updater) => {
      const next =
        typeof updater === 'function' ? updater(rowSelection) : updater
      if (onRowSelectionChange) onRowSelectionChange(next)
      else setLocalRowSelection(next)
    },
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
  const selectedRows = table
    .getFilteredSelectedRowModel()
    .rows.map((row) => row.original)
  const noun = filteredCount === 1 ? itemNoun[0] : itemNoun[1]
  const items = itemNoun[1]
  const selectedCount = selectedRows.length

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

  const sortingChange = (
    updater: SortingState | ((old: SortingState) => SortingState),
  ) => {
    setSorting(updater)
    setPageState(1)
  }
  const rowByOriginal = new Map(pageRows.map((row) => [row.original, row]))
  const rowOf = (original: TData) => rowByOriginal.get(original)
  const visibleColumns = table.getAllLeafColumns().flatMap((column, index) => {
    const def = columns[index]
    return def && column.getIsVisible() ? [def] : []
  })
  const displayColumns = enableRowSelection
    ? [createSelectionColumn(table, rowOf), ...visibleColumns]
    : visibleColumns
  const getRowProps = (original: TData): DataTableRowProps => {
    const props: DataTableRowProps = {}
    if (rowOf(original)?.getIsSelected()) {
      Object.assign(props, { 'data-state': 'selected' })
    }
    return props
  }
  const dataTable = (
    <DataTable
      columns={displayColumns}
      data={isLoading ? [] : pageRows.map((row) => row.original)}
      isLoading={isLoading}
      density={density}
      sorting={sorting}
      onSortingChange={sortingChange}
      onRowClick={onRowClick}
      getRowProps={getRowProps}
      itemName={itemNoun[1]}
      label={tableLabel}
    />
  )

  if (isLoading) {
    return (
      <ListFrame>
        <ListToolbar>
          <Skeleton className="h-8 w-full sm:w-72" />
        </ListToolbar>
        <div className={cn(renderMobileRow && 'hidden md:block')}>
          {dataTable}
        </div>
        {renderMobileRow ? (
          <div className="md:hidden">
            <StackedRowsSkeleton label={t`Carregando ${items}`} />
          </div>
        ) : null}
      </ListFrame>
    )
  }

  if (data.length === 0) {
    return (
      <TableState>
        <EmptyState
          size="sm"
          icon={emptyIcon ?? SearchIcon}
          title={emptyState}
          description={emptyDescription}
          actions={emptyActions}
        />
      </TableState>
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
              {plural(selectedCount, {
                0: '0 selecionados',
                one: '# selecionado',
                other: '# selecionados',
              })}
            </span>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => table.resetRowSelection()}
            >
              {t`Limpar seleção`}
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
                aria-label={primaryFilter.ariaLabel ?? t`Filtrar por situação`}
                items={[
                  {
                    value: ALL,
                    label: primaryFilter.allLabel ?? t`Todos`,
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
        <TableState>
          <EmptyState
            size="sm"
            icon={SearchIcon}
            title={t`Nenhum resultado`}
            description={t`Nada corresponde à busca e aos filtros atuais.`}
            actions={
              isFiltered ? (
                <Button variant="outline" onClick={clearFilters}>
                  {t`Limpar filtros`}
                </Button>
              ) : null
            }
          />
        </TableState>
      ) : (
        <>
          <div className={cn(renderMobileRow && 'hidden md:block')}>
            {dataTable}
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
          <ListFooter>
            <ListPagination
              page={page}
              pageSize={pageSize}
              total={filteredCount}
              onPageChange={setPageState}
              itemLabel={noun}
              label={t`Paginação de ${items}`}
            />
          </ListFooter>
        </>
      )}
    </ListFrame>
  )
}
