import { Link, useNavigate } from '@tanstack/react-router'
import { plural, t } from '@lingui/core/macro'
import { useRef, useState } from 'react'
import { CalendarClockIcon, GaugeIcon, ShapesIcon } from 'lucide-react'
import {
  parseAsBoolean,
  parseAsInteger,
  parseAsString,
  parseAsStringLiteral,
  useQueryState,
} from 'nuqs'

import {
  CORRECTIVE_ACTION_STATUS,
  type CorrectiveActionStatus,
} from '@calibra-facil/schemas/machines'
import { formatCalendarDate } from '@calibra-facil/shared/format'
import { Button } from '@calibra-facil/ui/button'
import { BulkActionBar } from '@calibra-facil/ui/bulk-action-bar'
import { DataTable } from '@calibra-facil/ui/data-table'
import {
  FilterBar,
  FilterMenuButton,
  type FilterProperty,
} from '@calibra-facil/ui/filter-bar'
import { ListDisplayOptions } from '@calibra-facil/ui/list-display-options'
import { StatusGlyph } from '@calibra-facil/ui/status-glyph'
import { CopySelectionAction } from '@/components/list/copy-selection-action'
import {
  listShortcutHint,
  useListShortcuts,
} from '@/components/list/list-shortcuts'
import { SavedViewTabs } from '@/components/list/saved-view-tabs'
import {
  LIST_DISPLAY_KEYS,
  groupRows,
  useListDisplay,
  visibleRowsOf,
} from '@/components/list/use-list-display'
import { useListSelection } from '@/components/list/use-list-selection'
import { useSavedViews } from '@/components/list/use-saved-views'
import { EmptyState } from '@calibra-facil/ui/empty'
import { TableState } from '@calibra-facil/ui/table'
import {
  ListFooter,
  ListFrame,
  ListPagination,
  ListSearch,
  ListToolbar,
  ListToolbarEnd,
} from '@calibra-facil/ui/list-frame'
import { CorrectiveActionIcon } from '@calibra-facil/ui/metrology-icons'
import { PageContainer } from '@calibra-facil/ui/page-container'
import { ListErrorState } from '@/components/list/list-states'
import { PageHeader, type PageMetaItem } from '@calibra-facil/ui/page-header'
import { useClampedPage } from '@calibra-facil/ui/use-clamped-page'
import { useDebouncedSearch } from '@calibra-facil/ui/use-debounced-search'
import { useDashboardContextState } from '@/contexts/dashboard-context'
import {
  CloudOnlyOfflineState,
  useDesktopCloudOnlyUnavailable,
} from '@/runtime/sync-status'
import { IconTile } from '@/shared/icon-tile'
import {
  StackedRow,
  StackedRows,
  StackedRowsSkeleton,
} from '@/shared/stacked-rows'
import {
  capaColumns,
  CapaSeverityBadge,
} from '@/features/quality/components/capa-columns'
import { CapaStatusBadge } from '@/features/quality/components/capa-status-badge'
import {
  CAPA_CATEGORY_LABELS,
  CAPA_SEVERITY_LABELS,
  formatCapaAge,
  labelOf,
} from '@/features/quality/labels'
import { useCapaListData, useCapaSummaryData } from '@/features/quality/queries'
import {
  CAPA_CATEGORIES,
  CAPA_SEVERITIES,
  type CapaRow,
} from '@/features/quality/types'

const CAPA_LIST_LIMIT = 25

const CAPA_PROPERTIES = [
  'title',
  'severity',
  'responsibleName',
  'dueDate',
  'ageDays',
] as const

function statusTabs(): ReadonlyArray<{
  value: CorrectiveActionStatus | ''
  label: string
}> {
  return [{ value: '', label: t`Todas` }, ...CORRECTIVE_ACTION_STATUS.options]
}

function capaFacts(capa: CapaRow) {
  const dueOn = capa.dueDate ? formatCalendarDate(capa.dueDate, 'date') : null
  return [
    <CapaSeverityBadge key="severity" severity={capa.severity} />,
    dueOn
      ? capa.isOverdue
        ? t`Atrasada · prazo ${dueOn}`
        : t`Prazo ${dueOn}`
      : null,
    capa.responsibleName,
    formatCapaAge(capa),
  ]
}

export function CAPAListPage() {
  const navigate = useNavigate()
  const cloudOnlyUnavailable = useDesktopCloudOnlyUnavailable()
  const { activeOrganizationId, isContextSwitching } =
    useDashboardContextState()
  const [urlPage, setPage] = useQueryState(
    'page',
    parseAsInteger.withDefault(1),
  )
  const [search, setSearch] = useQueryState(
    'query',
    parseAsString.withDefault(''),
  )
  const [statusFilter, setStatusFilter] = useQueryState(
    'status',
    parseAsStringLiteral([...CORRECTIVE_ACTION_STATUS.states, '']).withDefault(
      '',
    ),
  )
  const [severityFilter, setSeverityFilter] = useQueryState(
    'severity',
    parseAsStringLiteral([...CAPA_SEVERITIES, '']).withDefault(''),
  )
  const [categoryFilter, setCategoryFilter] = useQueryState(
    'category',
    parseAsStringLiteral([...CAPA_CATEGORIES, '']).withDefault(''),
  )
  const [overdueFilter, setOverdueFilter] = useQueryState(
    'overdue',
    parseAsBoolean.withDefault(false),
  )

  const searchBox = useDebouncedSearch({
    committed: search,
    onCommit: (value) => {
      void setSearch(value)
      void setPage(1)
    },
  })
  const committedSearch = search.trim()
  const display = useListDisplay<'status'>({
    groupings: ['status'],
    properties: CAPA_PROPERTIES,
  })
  const savedViews = useSavedViews({
    listKey: 'capa',
    keys: [
      'status',
      'query',
      'severity',
      'category',
      'overdue',
      ...LIST_DISPLAY_KEYS,
    ],
    tabKey: 'status',
  })
  const searchInput = useRef<HTMLInputElement>(null)
  const [filterMenuOpen, setFilterMenuOpen] = useState(false)

  const organizationId = activeOrganizationId ?? 'no-org'
  const canLoad =
    !cloudOnlyUnavailable &&
    Boolean(activeOrganizationId) &&
    !isContextSwitching

  const { data, isPlaceholderData, error, refetch } = useCapaListData({
    organizationId,
    page: urlPage,
    search: committedSearch,
    statusFilter,
    severityFilter,
    categoryFilter,
    overdueFilter,
    enabled: canLoad,
  })
  const { data: summary } = useCapaSummaryData({
    organizationId,
    enabled: canLoad,
  })

  const rows = data?.data ?? []
  const groups =
    display.group === 'none'
      ? undefined
      : groupRows(
          rows,
          (capa) => capa.status,
          CORRECTIVE_ACTION_STATUS.states.map((status) => ({
            id: status,
            label: CORRECTIVE_ACTION_STATUS.label(status),
            leading: (
              <StatusGlyph
                glyph={CORRECTIVE_ACTION_STATUS.glyph(status)}
                tone={CORRECTIVE_ACTION_STATUS.tone(status)}
              />
            ),
          })),
        )
  const visibleRows = visibleRowsOf(groups, rows, display.collapsed)
  const selection = useListSelection({
    rows: visibleRows,
    getId: (capa) => String(capa.id),
  })
  useListShortcuts({
    onFilter: () => setFilterMenuOpen(true),
    onSearch: () => searchInput.current?.focus(),
    onClearSelection: selection.count > 0 ? selection.clear : undefined,
  })
  const filterProperties: FilterProperty[] = [
    {
      id: 'due',
      label: t`Prazo`,
      icon: CalendarClockIcon,
      options: [
        {
          value: 'overdue',
          label: t`Atrasadas`,
          leading: <StatusGlyph glyph="failed" tone="critical" />,
          count: summary?.overdue,
        },
      ],
    },
    {
      id: 'severity',
      label: t`Severidade`,
      icon: GaugeIcon,
      options: CAPA_SEVERITIES.map((severity) => ({
        value: severity,
        label: labelOf(CAPA_SEVERITY_LABELS, severity) ?? severity,
      })),
    },
    {
      id: 'category',
      label: t`Categoria`,
      icon: ShapesIcon,
      options: CAPA_CATEGORIES.map((category) => ({
        value: category,
        label: labelOf(CAPA_CATEGORY_LABELS, category) ?? category,
      })),
    },
  ]
  const filterValues = {
    due: overdueFilter ? ['overdue'] : [],
    severity: severityFilter ? [severityFilter] : [],
    category: categoryFilter ? [categoryFilter] : [],
  }
  const changeFilter = (id: string, values: ReadonlyArray<string>) => {
    const last = values.at(-1)
    if (id === 'due') void setOverdueFilter(last === 'overdue')
    if (id === 'severity')
      void setSeverityFilter(
        CAPA_SEVERITIES.find((severity) => severity === last) ?? '',
      )
    if (id === 'category')
      void setCategoryFilter(
        CAPA_CATEGORIES.find((category) => category === last) ?? '',
      )
    void setPage(1)
  }
  const clamped = useClampedPage({
    page: urlPage,
    pageSize: CAPA_LIST_LIMIT,
    total: data?.pagination.total ?? 0,
    query: { data, isPlaceholderData },
    rowCount: rows.length,
    onPageChange: setPage,
  })
  const { page, urlSync } = clamped
  const isLoading = !canLoad || clamped.isLoading

  if (cloudOnlyUnavailable) {
    return <CloudOnlyOfflineState title={t`CAPA indisponível offline`} />
  }

  const countOf = (status: string) =>
    summary?.byStatus.find((item) => item.status === status)?.count ?? 0
  const totalCount = summary
    ? summary.byStatus.reduce((sum, item) => sum + item.count, 0)
    : 0
  const closedCount = summary ? countOf('CLOSED') : 0
  const openCount = totalCount - closedCount
  const overdueCount = summary?.overdue ?? 0

  const narrowed = Boolean(
    committedSearch || severityFilter || categoryFilter || overdueFilter,
  )
  const tabCount = (status: string): number | undefined => {
    if (!summary || narrowed) return undefined
    return status === '' ? totalCount : countOf(status)
  }

  const filtered = narrowed || Boolean(statusFilter)
  const clearFilters = () => {
    searchBox.reset()
    void setSearch('')
    void setStatusFilter('')
    void setSeverityFilter('')
    void setCategoryFilter('')
    void setOverdueFilter(false)
    void setPage(1)
  }

  const meta: PageMetaItem[] | undefined = summary
    ? [
        overdueCount > 0
          ? {
              label: plural(overdueCount, {
                0: '0 atrasadas',
                one: '# atrasada',
                other: '# atrasadas',
              }),
              tone: 'critical',
            }
          : { label: t`Nenhuma atrasada` },
        { label: t`${openCount} em aberto` },
        { label: t`${totalCount} no total` },
      ]
    : undefined

  const header = (
    <PageHeader
      title={t`Ações corretivas (CAPA)`}
      media={<IconTile icon={CorrectiveActionIcon} />}
      description={
        meta
          ? undefined
          : t`Ações corretivas e preventivas (ISO/IEC 17025, 8.7): causa raiz, implementação e verificação de eficácia.`
      }
      meta={meta}
      primaryAction={
        <Button render={<Link to="/dashboard/capa/new" />}>
          {t`Nova CAPA`}
        </Button>
      }
    />
  )

  const openCapa = (capa: CapaRow) =>
    navigate({ to: '/dashboard/capa/$id', params: { id: String(capa.id) } })

  return (
    <PageContainer>
      {header}
      <ListFrame>
        <ListToolbar>
          <ListSearch
            inputRef={searchInput}
            value={searchBox.value}
            onValueChange={searchBox.onChange}
            placeholder={t`Buscar por número ou título…`}
          />
          <SavedViewTabs
            value={statusFilter}
            onValueChange={(value) => {
              void setStatusFilter(value)
              void setPage(1)
            }}
            views={statusTabs().map((tab) => ({
              value: tab.value,
              label: tab.label,
              count: tabCount(tab.value),
            }))}
            label={t`Filtrar por status`}
            personal={savedViews}
          />
          <ListToolbarEnd className="gap-1.5">
            <FilterMenuButton
              activeCount={
                filterValues.due.length +
                filterValues.severity.length +
                filterValues.category.length
              }
              properties={filterProperties}
              values={filterValues}
              onChange={changeFilter}
              open={filterMenuOpen}
              onOpenChange={setFilterMenuOpen}
              shortcut={listShortcutHint('filter')}
            />
            <ListDisplayOptions
              groupings={[{ value: 'status', label: t`Status` }]}
              group={display.group}
              onGroupChange={display.setGroup}
              properties={[
                { id: 'capaNumber', label: t`CAPA`, locked: true },
                { id: 'title', label: t`Título` },
                { id: 'severity', label: t`Severidade` },
                { id: 'responsibleName', label: t`Responsável` },
                { id: 'dueDate', label: t`Prazo` },
                { id: 'ageDays', label: t`Idade` },
                { id: 'status', label: t`Status`, locked: true },
              ]}
              hidden={display.hidden}
              onHiddenChange={display.setHidden}
              modified={display.modified}
              onReset={display.reset}
            />
          </ListToolbarEnd>
        </ListToolbar>
        <FilterBar
          properties={filterProperties}
          values={filterValues}
          onChange={changeFilter}
          onClearAll={() => {
            void setSeverityFilter('')
            void setCategoryFilter('')
            void setOverdueFilter(false)
            void setPage(1)
          }}
        />

        {error ? (
          <ListErrorState
            title={t`Não foi possível carregar as ações corretivas`}
            error={error}
            onRetry={() => void refetch()}
          />
        ) : !isLoading && clamped.isEmpty ? (
          <TableState>
            {filtered ? (
              <EmptyState
                size="sm"
                icon={CorrectiveActionIcon}
                title={t`Nenhuma ação corretiva com estes filtros`}
                description={t`Nenhuma ação corretiva combina com a busca e os filtros aplicados.`}
                actions={
                  <Button variant="outline" onClick={clearFilters}>
                    {t`Limpar filtros`}
                  </Button>
                }
              />
            ) : (
              <EmptyState
                size="sm"
                icon={CorrectiveActionIcon}
                title={t`Nenhuma ação corretiva ainda`}
                description={t`Abra uma CAPA para tratar a causa de um problema e verificar a eficácia do que foi feito.`}
                actions={
                  <Button
                    variant="outline"
                    render={<Link to="/dashboard/capa/new" />}
                  >
                    {t`Nova CAPA`}
                  </Button>
                }
              />
            )}
          </TableState>
        ) : (
          <>
            <div className="hidden md:block">
              <DataTable
                columns={capaColumns}
                density="rich"
                data={rows}
                groups={groups}
                collapsedGroups={display.collapsed}
                onToggleGroup={display.toggleGroup}
                columnVisibility={display.columnVisibility}
                selection={selection.tableSelection(
                  (capa) => t`Selecionar ${capa.capaNumber}`,
                )}
                isLoading={isLoading}
                onRowClick={openCapa}
                itemName={t`ações corretivas`}
              />
            </div>
            <div className="md:hidden">
              {isLoading ? (
                <StackedRowsSkeleton label={t`Carregando ações corretivas`} />
              ) : (
                <StackedRows label={t`Ações corretivas`}>
                  {visibleRows.map((capa) => (
                    <StackedRow
                      key={capa.id}
                      link={(props) => (
                        <Link
                          to="/dashboard/capa/$id"
                          params={{ id: String(capa.id) }}
                          {...props}
                        />
                      )}
                      icon={CorrectiveActionIcon}
                      title={
                        <span className="font-mono">{capa.capaNumber}</span>
                      }
                      subtitle={capa.title}
                      badge={<CapaStatusBadge status={capa.status} />}
                      facts={capaFacts(capa)}
                    />
                  ))}
                </StackedRows>
              )}
            </div>
            {data ? (
              <ListFooter>
                <ListPagination
                  page={page}
                  pageSize={CAPA_LIST_LIMIT}
                  total={data.pagination.total}
                  onPageChange={setPage}
                  itemLabel={t`ações corretivas`}
                  label={t`Paginação de ações corretivas`}
                />
              </ListFooter>
            ) : null}
          </>
        )}
      </ListFrame>
      {urlSync}
      <BulkActionBar
        count={selection.count}
        label={plural(selection.count, {
          0: 'Nenhuma selecionada',
          one: '# selecionada',
          other: '# selecionadas',
        })}
        onClear={selection.clear}
      >
        <CopySelectionAction
          values={selection.selectedRows.map((capa) => capa.capaNumber)}
          label={t`Copiar números`}
          copied={(count) =>
            plural(count, {
              0: 'Nenhum número copiado',
              one: '# número copiado',
              other: '# números copiados',
            })
          }
        />
      </BulkActionBar>
    </PageContainer>
  )
}
