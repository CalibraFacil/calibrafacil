import { Link, useNavigate } from '@tanstack/react-router'
import {
  parseAsInteger,
  parseAsString,
  parseAsStringLiteral,
  useQueryState,
} from 'nuqs'
import { Notebook01Icon } from '@hugeicons/core-free-icons'

import {
  PT_OVERALL_STATUS,
  type PtOverallStatus,
} from '@calibra-facil/schemas/machines'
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
import { ProficiencyTestIcon } from '@calibra-facil/ui/metrology-icons'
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
  PtResultBadge,
  ptColumns,
} from '@/features/proficiency-tests/components/pt-columns'
import {
  PT_LIST_LIMIT,
  usePtListData,
  usePtSummaryData,
} from '@/features/proficiency-tests/queries'
import {
  PT_ACTIVITY_TYPES,
  PT_ACTIVITY_TYPE_LABELS,
  type PtRound,
} from '@/features/proficiency-tests/types'

const STATUS_TABS = [
  { value: '', label: 'Todos' },
  ...PT_OVERALL_STATUS.options,
] as const

export function ProficiencyTestListPage() {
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
    parseAsStringLiteral([...PT_OVERALL_STATUS.states, '']).withDefault(''),
  )
  const [activityTypeFilter, setActivityTypeFilter] = useQueryState(
    'activityType',
    parseAsStringLiteral([...PT_ACTIVITY_TYPES, '']).withDefault(''),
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

  const { data, isPlaceholderData, error, refetch } = usePtListData({
    organizationId,
    page: urlPage,
    search: committedSearch,
    statusFilter,
    activityTypeFilter,
    enabled: canLoad,
  })
  const { data: summary } = usePtSummaryData({
    organizationId,
    enabled: canLoad,
  })

  const rows = data?.data ?? []
  const clamped = useClampedPage({
    page: urlPage,
    pageSize: PT_LIST_LIMIT,
    total: data?.pagination.total ?? 0,
    query: { data, isPlaceholderData },
    rowCount: rows.length,
    onPageChange: setPage,
  })
  const { page, urlSync } = clamped
  const isLoading = !canLoad || clamped.isLoading

  if (cloudOnlyUnavailable) {
    return (
      <CloudOnlyOfflineState title="Ensaios de proficiência indisponíveis offline" />
    )
  }

  const totalCount = summary
    ? summary.pending +
      summary.satisfactory +
      summary.questionable +
      summary.unsatisfactory
    : 0
  // The segment counts are the laboratory's totals: they stay out of the way
  // once a search or the activity type narrows the rows they would describe.
  const narrowed = Boolean(committedSearch || activityTypeFilter)
  const tabCount = (status: PtOverallStatus | ''): number | undefined => {
    if (!summary || narrowed) return undefined
    return status === '' ? totalCount : summary[status]
  }

  const filtered = narrowed || Boolean(statusFilter)
  const clearFilters = () => {
    searchBox.reset()
    void setSearch('')
    void setStatusFilter('')
    void setActivityTypeFilter('')
    void setPage(1)
  }

  const meta: PageMetaItem[] | undefined = summary
    ? [
        summary.planOverdue > 0
          ? {
              label: `${summary.planOverdue} ${summary.planOverdue === 1 ? 'item do plano atrasado' : 'itens do plano atrasados'}`,
              tone: 'critical',
            }
          : { label: 'Plano em dia' },
        ...(summary.unsatisfactory > 0
          ? [
              {
                label: `${summary.unsatisfactory} ${summary.unsatisfactory === 1 ? 'resultado insatisfatório' : 'resultados insatisfatórios'}`,
                tone: 'critical' as const,
              },
            ]
          : []),
        ...(summary.pending > 0
          ? [
              {
                label: `${summary.pending} ${summary.pending === 1 ? 'aguarda' : 'aguardam'} relatório final`,
                tone: 'info' as const,
              },
            ]
          : []),
        { label: `${totalCount} no total` },
      ]
    : undefined

  const header = (
    <PageHeader
      title="Ensaios de proficiência"
      media={<IconTile icon={ProficiencyTestIcon} />}
      description={
        meta
          ? undefined
          : 'Participações em ensaios de proficiência e comparações interlaboratoriais (ISO/IEC 17025, 7.7.2).'
      }
      meta={meta}
      actions={[
        {
          label: 'Plano de participação',
          icon: Notebook01Icon,
          render: <Link to="/dashboard/proficiency-tests/plan" />,
        },
      ]}
      primaryAction={
        <Button render={<Link to="/dashboard/proficiency-tests/new" />}>
          Novo ensaio
        </Button>
      }
    />
  )

  if (error) {
    return (
      <PageContainer>
        {header}
        <Alert variant="error">
          <AlertTitle>Não foi possível carregar os ensaios</AlertTitle>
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

  const openRound = (round: PtRound) =>
    navigate({
      to: '/dashboard/proficiency-tests/$id',
      params: { id: String(round.id) },
    })

  return (
    <PageContainer>
      {header}
      <ListFrame stickyHeader>
        <ListToolbar>
          <ListSearch
            value={searchBox.value}
            onValueChange={searchBox.onChange}
            placeholder="Buscar rodada, provedor ou escopo…"
          />
          <ListFilterTabs
            aria-label="Filtrar por resultado"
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
              value={activityTypeFilter}
              onValueChange={(value) => {
                const next = PT_ACTIVITY_TYPES.find((type) => type === value)
                void setActivityTypeFilter(next ?? '')
                void setPage(1)
              }}
            >
              <SelectTrigger
                size="sm"
                aria-label="Filtrar por atividade"
                className="w-56"
              >
                <SelectValue>
                  {activityTypeFilter
                    ? PT_ACTIVITY_TYPE_LABELS[activityTypeFilter]
                    : 'Todas as atividades'}
                </SelectValue>
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="">Todas as atividades</SelectItem>
                {PT_ACTIVITY_TYPES.map((type) => (
                  <SelectItem key={type} value={type}>
                    {PT_ACTIVITY_TYPE_LABELS[type]}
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
                icon={ProficiencyTestIcon}
                title="Nenhum resultado"
                description="Nenhum ensaio combina com a busca e os filtros aplicados."
                actions={
                  <Button variant="outline" onClick={clearFilters}>
                    Limpar filtros
                  </Button>
                }
              />
            ) : (
              <EmptyState
                size="sm"
                icon={ProficiencyTestIcon}
                title="Nenhum ensaio ainda"
                description="Registre a participação do laboratório em um ensaio de proficiência ou comparação interlaboratorial para acompanhar os escores."
                actions={
                  <Button
                    variant="outline"
                    render={<Link to="/dashboard/proficiency-tests/new" />}
                  >
                    Novo ensaio
                  </Button>
                }
              />
            )}
          </div>
        ) : (
          <>
            <div className="hidden md:block">
              <DataTable
                columns={ptColumns}
                data={rows}
                isLoading={isLoading}
                pagination={data?.pagination}
                onPageChange={setPage}
                onRowClick={openRound}
                itemName="ensaios"
              />
            </div>
            <div className="md:hidden">
              {isLoading ? (
                <StackedRowsSkeleton label="Carregando ensaios" />
              ) : (
                <StackedRows label="Ensaios de proficiência">
                  {rows.map((round) => (
                    <StackedRow
                      key={round.id}
                      link={(props) => (
                        <Link
                          to="/dashboard/proficiency-tests/$id"
                          params={{ id: String(round.id) }}
                          {...props}
                        />
                      )}
                      icon={ProficiencyTestIcon}
                      title={<span className="font-mono">{round.ptRound}</span>}
                      subtitle={round.provider}
                      badge={<PtResultBadge status={round.overallStatus} />}
                      facts={[
                        round.scopePart,
                        `Participação em ${formatInstant(round.participationDate, 'date')}`,
                        round.capaId ? `CAPA #${round.capaId}` : null,
                      ]}
                    />
                  ))}
                </StackedRows>
              )}
              {data ? (
                <ListFooter>
                  <ListPagination
                    page={page}
                    pageSize={PT_LIST_LIMIT}
                    total={data.pagination.total}
                    onPageChange={setPage}
                    itemLabel="ensaios"
                    label="Paginação de ensaios"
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
