import { Link, useNavigate } from '@tanstack/react-router'
import { i18n } from '@lingui/core'
import { t } from '@lingui/core/macro'
import {
  parseAsInteger,
  parseAsString,
  parseAsStringLiteral,
  useQueryState,
} from 'nuqs'

import { NON_CONFORMANCE_STATUS } from '@calibra-facil/schemas/machines'
import { formatInstant } from '@calibra-facil/shared/format'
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
import { NonconformityIcon } from '@calibra-facil/ui/metrology-icons'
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
  isAgeingNc,
  NC_OPEN_LABEL,
  NcStatusBadge,
  ncColumns,
} from '@/features/quality/components/nc-columns'
import {
  formatAgeDays,
  NC_AGEING_DAYS,
  labelOf,
  NC_TYPE_LABELS,
} from '@/features/quality/labels'
import {
  useNonConformanceListData,
  useNonConformanceSummaryData,
} from '@/features/quality/queries'
import {
  NON_CONFORMANCE_TYPES,
  type NonConformanceRow,
  type NonConformanceStatus,
} from '@/features/quality/types'

const NC_LIST_LIMIT = 25

// "Sem disposição" is the `open` status: the first disposition moves an NC to
// `under_review`, and only a disposition lets it be resolved. The sidebar badge
// counts the same records (open, no disposition decided).
function statusTabs(): ReadonlyArray<{
  value: NonConformanceStatus | ''
  label: string
}> {
  return [
    { value: '', label: t`Todas` },
    { value: 'open', label: i18n._(NC_OPEN_LABEL) },
    {
      value: 'under_review',
      label: NON_CONFORMANCE_STATUS.label('under_review'),
    },
    { value: 'resolved', label: t`Resolvidas` },
  ]
}

function ncFacts(nc: NonConformanceRow) {
  const detectedOn = formatInstant(nc.detectedAt, 'date')
  const age = formatAgeDays(nc.ageDays)
  return [
    labelOf(NC_TYPE_LABELS, nc.type),
    t`Detectada em ${detectedOn}`,
    isAgeingNc(nc) ? t`Detectada há ${age}` : null,
  ]
}

export function NCListPage() {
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
    parseAsStringLiteral([...NON_CONFORMANCE_STATUS.states, '']).withDefault(
      '',
    ),
  )
  const [typeFilter, setTypeFilter] = useQueryState(
    'type',
    parseAsStringLiteral([...NON_CONFORMANCE_TYPES, '']).withDefault(''),
  )

  // The box follows the keys; the list follows the committed (URL) value.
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

  const { data, isPlaceholderData, error, refetch } = useNonConformanceListData(
    {
      organizationId,
      page: urlPage,
      search: committedSearch,
      statusFilter,
      typeFilter,
      enabled: canLoad,
    },
  )
  const { data: summary } = useNonConformanceSummaryData({
    organizationId,
    enabled: canLoad,
  })

  const rows = data?.data ?? []
  const clamped = useClampedPage({
    page: urlPage,
    pageSize: NC_LIST_LIMIT,
    total: data?.pagination.total ?? 0,
    query: { data, isPlaceholderData },
    rowCount: rows.length,
    onPageChange: setPage,
  })
  const { page, urlSync } = clamped
  const isLoading = !canLoad || clamped.isLoading

  if (cloudOnlyUnavailable) {
    return (
      <CloudOnlyOfflineState
        title={t`Não conformidades indisponíveis offline`}
      />
    )
  }

  const countOf = (status: NonConformanceStatus) =>
    summary?.byStatus.find((item) => item.status === status)?.count ?? 0
  const openCount = countOf('open')
  const reviewCount = countOf('under_review')
  const resolvedCount = countOf('resolved')
  const totalCount = openCount + reviewCount + resolvedCount
  const ageing = summary?.ageBrackets.moreThan30Days ?? 0

  // The segment counts are the laboratory's totals: they stay out of the way
  // once a search or a type narrows the rows they would have to describe.
  const narrowed = Boolean(committedSearch || typeFilter)
  const tabCount = (status: NonConformanceStatus | ''): number | undefined => {
    if (!summary || narrowed) return undefined
    if (status === '') return totalCount
    return countOf(status)
  }

  const filtered = Boolean(committedSearch || statusFilter || typeFilter)
  const clearFilters = () => {
    searchBox.reset()
    void setSearch('')
    void setStatusFilter('')
    void setTypeFilter('')
    void setPage(1)
  }

  const meta: PageMetaItem[] | undefined = summary
    ? [
        openCount > 0
          ? {
              label: t`${openCount} sem disposição`,
              tone: 'critical',
            }
          : { label: t`Nenhuma sem disposição` },
        ...(reviewCount > 0
          ? [
              {
                label: t`${reviewCount} em análise`,
                tone: 'warning' as const,
              },
            ]
          : []),
        ...(ageing > 0
          ? [
              {
                label: t`${ageing} sem disposição há mais de ${NC_AGEING_DAYS} dias`,
                tone: 'warning' as const,
              },
            ]
          : []),
        { label: t`${totalCount} no total` },
      ]
    : undefined

  const header = (
    <PageHeader
      title={t`Não conformidades`}
      media={<IconTile icon={NonconformityIcon} />}
      description={
        meta
          ? undefined
          : t`Trabalho não conforme (ISO/IEC 17025, 7.10): registro, disposição e resolução.`
      }
      meta={meta}
      primaryAction={
        <Button render={<Link to="/dashboard/nc/new" />}>
          {t`Registrar NC`}
        </Button>
      }
    />
  )

  const openNc = (nc: NonConformanceRow) =>
    navigate({ to: '/dashboard/nc/$id', params: { id: String(nc.id) } })

  return (
    <PageContainer>
      {header}
      <ListFrame>
        <ListToolbar>
          <ListSearch
            value={searchBox.value}
            onValueChange={searchBox.onChange}
            placeholder={t`Buscar por número ou descrição…`}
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
          <ListToolbarEnd>
            <Select
              value={typeFilter}
              onValueChange={(value) => {
                const next = NON_CONFORMANCE_TYPES.find(
                  (item) => item === value,
                )
                void setTypeFilter(next ?? '')
                void setPage(1)
              }}
            >
              <SelectTrigger
                size="sm"
                aria-label={t`Filtrar por tipo`}
                className="w-44"
              >
                <SelectValue>
                  {typeFilter
                    ? labelOf(NC_TYPE_LABELS, typeFilter)
                    : t`Todos os tipos`}
                </SelectValue>
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="">{t`Todos os tipos`}</SelectItem>
                {NON_CONFORMANCE_TYPES.map((type) => (
                  <SelectItem key={type} value={type}>
                    {labelOf(NC_TYPE_LABELS, type)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </ListToolbarEnd>
        </ListToolbar>

        {error ? (
          <ListErrorState
            title={t`Não foi possível carregar as não conformidades`}
            error={error}
            onRetry={() => void refetch()}
          />
        ) : !isLoading && clamped.isEmpty ? (
          <TableState>
            {filtered ? (
              <EmptyState
                size="sm"
                icon={NonconformityIcon}
                title={t`Nenhum resultado`}
                description={t`Nenhuma não conformidade combina com a busca e os filtros aplicados.`}
                actions={
                  <Button variant="outline" onClick={clearFilters}>
                    {t`Limpar filtros`}
                  </Button>
                }
              />
            ) : (
              <EmptyState
                size="sm"
                icon={NonconformityIcon}
                title={t`Nenhuma não conformidade ainda`}
                description={t`Registre aqui o trabalho não conforme detectado no laboratório: da disposição à resolução, tudo fica no histórico.`}
                actions={
                  <Button
                    variant="outline"
                    render={<Link to="/dashboard/nc/new" />}
                  >
                    {t`Registrar NC`}
                  </Button>
                }
              />
            )}
          </TableState>
        ) : (
          <>
            <div className="hidden md:block">
              <DataTable
                columns={ncColumns}
                density="rich"
                data={rows}
                isLoading={isLoading}
                onRowClick={openNc}
                itemName={t`não conformidades`}
              />
            </div>
            <div className="md:hidden">
              {isLoading ? (
                <StackedRowsSkeleton label={t`Carregando não conformidades`} />
              ) : (
                <StackedRows label={t`Não conformidades`}>
                  {rows.map((nc) => (
                    <StackedRow
                      key={nc.id}
                      link={(props) => (
                        <Link
                          to="/dashboard/nc/$id"
                          params={{ id: String(nc.id) }}
                          {...props}
                        />
                      )}
                      icon={NonconformityIcon}
                      title={<span className="font-mono">{nc.ncNumber}</span>}
                      subtitle={nc.description}
                      badge={<NcStatusBadge nc={nc} />}
                      facts={ncFacts(nc)}
                    />
                  ))}
                </StackedRows>
              )}
            </div>
            {data ? (
              <ListFooter>
                <ListPagination
                  page={page}
                  pageSize={NC_LIST_LIMIT}
                  total={data.pagination.total}
                  onPageChange={setPage}
                  itemLabel={t`não conformidades`}
                  order={t`detectadas mais recentemente primeiro`}
                  label={t`Paginação de não conformidades`}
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
