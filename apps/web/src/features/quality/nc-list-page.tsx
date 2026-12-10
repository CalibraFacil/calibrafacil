import { Link, useNavigate } from '@tanstack/react-router'
import {
  parseAsInteger,
  parseAsString,
  parseAsStringLiteral,
  useQueryState,
} from 'nuqs'

import { NON_CONFORMANCE_STATUS } from '@calibra-facil/schemas/machines'
import { formatInstant } from '@calibra-facil/shared/format'
import { Alert, AlertDescription, AlertTitle } from '@calibra-facil/ui/alert'
import { Button } from '@calibra-facil/ui/button'
import { DataTable } from '@calibra-facil/ui/data-table'
import { EmptyState } from '@calibra-facil/ui/empty'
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
  NC_AGEING_DAYS,
  NC_OPEN_LABEL,
  NcStatusBadge,
  ncColumns,
} from '@/features/quality/components/nc-columns'
import {
  formatAgeDays,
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

const NC_LIST_LIMIT = 20

// "Sem disposição" is the `open` status: the first disposition moves an NC to
// `under_review`, and only a disposition lets it be resolved. The sidebar badge
// counts the same records (open, no disposition decided).
const STATUS_TABS: ReadonlyArray<{
  value: NonConformanceStatus | ''
  label: string
}> = [
  { value: '', label: 'Todas' },
  { value: 'open', label: NC_OPEN_LABEL },
  {
    value: 'under_review',
    label: NON_CONFORMANCE_STATUS.label('under_review'),
  },
  { value: 'resolved', label: 'Resolvidas' },
]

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
      <CloudOnlyOfflineState title="Não conformidades indisponíveis offline" />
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
              label: `${openCount} sem disposição`,
              tone: 'critical',
            }
          : { label: 'Nenhuma sem disposição' },
        ...(reviewCount > 0
          ? [{ label: `${reviewCount} em análise`, tone: 'warning' as const }]
          : []),
        ...(ageing > 0
          ? [
              {
                label: `${ageing} sem disposição há mais de ${NC_AGEING_DAYS} dias`,
                tone: 'warning' as const,
              },
            ]
          : []),
        { label: `${totalCount} no total` },
      ]
    : undefined

  const header = (
    <PageHeader
      title="Não conformidades"
      media={<IconTile icon={NonconformityIcon} />}
      description={
        meta
          ? undefined
          : 'Trabalho não conforme (ISO/IEC 17025, 7.10): registro, disposição e resolução.'
      }
      meta={meta}
      primaryAction={
        <Button render={<Link to="/dashboard/nc/new" />}>Registrar NC</Button>
      }
    />
  )

  if (error) {
    return (
      <PageContainer>
        {header}
        <Alert variant="error">
          <AlertTitle>
            Não foi possível carregar as não conformidades
          </AlertTitle>
          <AlertDescription>{error.message}</AlertDescription>
          <div className="mt-2">
            <Button variant="outline" size="sm" onClick={() => void refetch()}>
              Tentar novamente
            </Button>
          </div>
        </Alert>
      </PageContainer>
    )
  }

  const openNc = (nc: NonConformanceRow) =>
    navigate({ to: '/dashboard/nc/$id', params: { id: String(nc.id) } })

  return (
    <PageContainer>
      {header}
      <ListFrame stickyHeader>
        <ListToolbar>
          <ListSearch
            value={searchBox.value}
            onValueChange={searchBox.onChange}
            placeholder="Buscar por número ou descrição…"
          />
          <ListFilterTabs
            value={statusFilter}
            onValueChange={(value) => {
              void setStatusFilter(value)
              void setPage(1)
            }}
            items={STATUS_TABS.map((tab) => ({
              value: tab.value,
              label: tab.label,
              count: tabCount(tab.value),
            }))}
          />
          <ListToolbarEnd>
            <Select
              value={typeFilter}
              onValueChange={(value) => {
                const next = NON_CONFORMANCE_TYPES.find((t) => t === value)
                void setTypeFilter(next ?? '')
                void setPage(1)
              }}
            >
              <SelectTrigger
                size="sm"
                aria-label="Filtrar por tipo"
                className="w-44"
              >
                <SelectValue>
                  {typeFilter
                    ? labelOf(NC_TYPE_LABELS, typeFilter)
                    : 'Todos os tipos'}
                </SelectValue>
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="">Todos os tipos</SelectItem>
                {NON_CONFORMANCE_TYPES.map((type) => (
                  <SelectItem key={type} value={type}>
                    {labelOf(NC_TYPE_LABELS, type)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </ListToolbarEnd>
        </ListToolbar>

        {!isLoading && clamped.isEmpty ? (
          <div className="rounded-xl border bg-card">
            {filtered ? (
              <EmptyState
                size="sm"
                icon={NonconformityIcon}
                title="Nenhum resultado"
                description="Nenhuma não conformidade combina com a busca e os filtros aplicados."
                actions={
                  <Button variant="outline" onClick={clearFilters}>
                    Limpar filtros
                  </Button>
                }
              />
            ) : (
              <EmptyState
                size="sm"
                icon={NonconformityIcon}
                title="Nenhuma não conformidade ainda"
                description="Registre aqui o trabalho não conforme detectado no laboratório: da disposição à resolução, tudo fica no histórico."
                actions={
                  <Button
                    variant="outline"
                    render={<Link to="/dashboard/nc/new" />}
                  >
                    Registrar NC
                  </Button>
                }
              />
            )}
          </div>
        ) : (
          <>
            <div className="hidden md:block">
              <DataTable
                columns={ncColumns}
                data={rows}
                isLoading={isLoading}
                pagination={data?.pagination}
                onPageChange={setPage}
                onRowClick={openNc}
                itemName="não conformidades"
              />
            </div>
            <div className="md:hidden">
              {isLoading ? (
                <StackedRowsSkeleton label="Carregando não conformidades" />
              ) : (
                <StackedRows label="Não conformidades">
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
                      facts={[
                        labelOf(NC_TYPE_LABELS, nc.type),
                        `Detectada em ${formatInstant(nc.detectedAt, 'date')}`,
                        isAgeingNc(nc)
                          ? `Detectada há ${formatAgeDays(nc.ageDays)}`
                          : null,
                      ]}
                    />
                  ))}
                </StackedRows>
              )}
              {data ? (
                <ListFooter>
                  <ListPagination
                    page={page}
                    pageSize={NC_LIST_LIMIT}
                    total={data.pagination.total}
                    onPageChange={setPage}
                    itemLabel="não conformidades"
                    label="Paginação de não conformidades"
                  />
                </ListFooter>
              ) : null}
            </div>
          </>
        )}
      </ListFrame>
      {urlSync}
    </PageContainer>
  )
}
