import { Link, useNavigate } from '@tanstack/react-router'
import { plural, t } from '@lingui/core/macro'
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
import { DataTable } from '@calibra-facil/ui/data-table'
import { EmptyState } from '@calibra-facil/ui/empty'
import { TableState } from '@calibra-facil/ui/table'
import {
  ListFilterTabs,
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@calibra-facil/ui/select'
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
  const severityLabel = labelOf(CAPA_SEVERITY_LABELS, severityFilter) ?? ''

  // The segment counts are the laboratory's totals: they stay out of the way
  // once a search or another filter narrows the rows they would describe.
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
            value={searchBox.value}
            onValueChange={searchBox.onChange}
            placeholder={t`Buscar por número ou título…`}
          />
          <ListFilterTabs
            value={statusFilter}
            onValueChange={(value) => {
              void setStatusFilter(value)
              void setPage(1)
            }}
            items={statusTabs().map((tab) => ({
              value: tab.value,
              label: tab.label,
              count: tabCount(tab.value),
            }))}
          />
          <ListToolbarEnd className="max-md:ms-0 max-md:w-full max-md:flex-wrap">
            <Button
              variant={overdueFilter ? 'secondary' : 'outline'}
              size="sm"
              aria-pressed={overdueFilter}
              onClick={() => {
                void setOverdueFilter(!overdueFilter)
                void setPage(1)
              }}
            >
              {t`Atrasadas`}
              {summary && !narrowed ? (
                <span className="font-normal text-muted-foreground tabular-nums">
                  {overdueCount}
                </span>
              ) : null}
            </Button>
            <Select
              value={severityFilter}
              onValueChange={(value) => {
                const next = CAPA_SEVERITIES.find((item) => item === value)
                void setSeverityFilter(next ?? '')
                void setPage(1)
              }}
            >
              <SelectTrigger
                size="sm"
                aria-label={t`Filtrar por severidade`}
                className="w-52"
              >
                <SelectValue>
                  {severityFilter
                    ? t`Severidade: ${severityLabel}`
                    : t`Todas as severidades`}
                </SelectValue>
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="">{t`Todas as severidades`}</SelectItem>
                {CAPA_SEVERITIES.map((severity) => (
                  <SelectItem key={severity} value={severity}>
                    {labelOf(CAPA_SEVERITY_LABELS, severity)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Select
              value={categoryFilter}
              onValueChange={(value) => {
                const next = CAPA_CATEGORIES.find((item) => item === value)
                void setCategoryFilter(next ?? '')
                void setPage(1)
              }}
            >
              <SelectTrigger
                size="sm"
                aria-label={t`Filtrar por categoria`}
                className="w-44"
              >
                <SelectValue>
                  {categoryFilter
                    ? labelOf(CAPA_CATEGORY_LABELS, categoryFilter)
                    : t`Todas as categorias`}
                </SelectValue>
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="">{t`Todas as categorias`}</SelectItem>
                {CAPA_CATEGORIES.map((category) => (
                  <SelectItem key={category} value={category}>
                    {labelOf(CAPA_CATEGORY_LABELS, category)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </ListToolbarEnd>
        </ListToolbar>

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
                title={t`Nenhum resultado`}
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
                  {rows.map((capa) => (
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
    </PageContainer>
  )
}
