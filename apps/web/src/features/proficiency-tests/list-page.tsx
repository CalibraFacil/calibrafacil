import { Link, useNavigate } from '@tanstack/react-router'
import { plural, t } from '@lingui/core/macro'
import {
  parseAsInteger,
  parseAsString,
  parseAsStringLiteral,
  useQueryState,
} from 'nuqs'
import { NotebookIcon } from 'lucide-react'

import {
  PT_OVERALL_STATUS,
  type PtOverallStatus,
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
import { ProficiencyTestIcon } from '@calibra-facil/ui/metrology-icons'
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
  ptActivityTypeLabel,
  type PtRound,
} from '@/features/proficiency-tests/types'

function statusTabs(): ReadonlyArray<{
  value: PtOverallStatus | ''
  label: string
}> {
  return [{ value: '', label: t`Todos` }, ...PT_OVERALL_STATUS.options]
}

function roundFacts(round: PtRound) {
  const participatedOn = formatCalendarDate(round.participationDate, 'date')
  const capaId = round.capaId
  return [
    round.scopePart,
    t`Participação em ${participatedOn}`,
    capaId ? t`CAPA #${capaId}` : null,
  ]
}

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
      <CloudOnlyOfflineState
        title={t`Ensaios de proficiência indisponíveis offline`}
      />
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

  const planOverdue = summary?.planOverdue ?? 0
  const unsatisfactory = summary?.unsatisfactory ?? 0
  const pendingCount = summary?.pending ?? 0

  const meta: PageMetaItem[] | undefined = summary
    ? [
        summary.planOverdue > 0
          ? {
              label: plural(planOverdue, {
                0: '0 itens do plano atrasados',
                one: '# item do plano atrasado',
                other: '# itens do plano atrasados',
              }),
              tone: 'critical',
            }
          : { label: t`Plano em dia` },
        ...(summary.unsatisfactory > 0
          ? [
              {
                label: plural(unsatisfactory, {
                  0: '0 resultados insatisfatórios',
                  one: '# resultado insatisfatório',
                  other: '# resultados insatisfatórios',
                }),
                tone: 'critical' as const,
              },
            ]
          : []),
        ...(summary.pending > 0
          ? [
              {
                label: plural(pendingCount, {
                  0: '0 aguardam relatório final',
                  one: '# aguarda relatório final',
                  other: '# aguardam relatório final',
                }),
                tone: 'info' as const,
              },
            ]
          : []),
        { label: t`${totalCount} no total` },
      ]
    : undefined

  const header = (
    <PageHeader
      title={t`Ensaios de proficiência`}
      media={<IconTile icon={ProficiencyTestIcon} />}
      description={
        meta
          ? undefined
          : t`Participações em ensaios de proficiência e comparações interlaboratoriais (ISO/IEC 17025, 7.7.2).`
      }
      meta={meta}
      actions={[
        {
          label: t`Plano de participação`,
          icon: NotebookIcon,
          render: <Link to="/dashboard/proficiency-tests/plan" />,
        },
      ]}
      primaryAction={
        <Button render={<Link to="/dashboard/proficiency-tests/new" />}>
          {t`Novo ensaio`}
        </Button>
      }
    />
  )

  const openRound = (round: PtRound) =>
    navigate({
      to: '/dashboard/proficiency-tests/$id',
      params: { id: String(round.id) },
    })

  return (
    <PageContainer>
      {header}
      <ListFrame>
        <ListToolbar>
          <ListSearch
            value={searchBox.value}
            onValueChange={searchBox.onChange}
            placeholder={t`Buscar rodada, provedor ou escopo…`}
          />
          <ListFilterTabs
            aria-label={t`Filtrar por resultado`}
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
              value={activityTypeFilter}
              onValueChange={(value) => {
                const next = PT_ACTIVITY_TYPES.find((type) => type === value)
                void setActivityTypeFilter(next ?? '')
                void setPage(1)
              }}
            >
              <SelectTrigger
                size="sm"
                aria-label={t`Filtrar por atividade`}
                className="w-56"
              >
                <SelectValue>
                  {activityTypeFilter
                    ? ptActivityTypeLabel(activityTypeFilter)
                    : t`Todas as atividades`}
                </SelectValue>
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="">{t`Todas as atividades`}</SelectItem>
                {PT_ACTIVITY_TYPES.map((type) => (
                  <SelectItem key={type} value={type}>
                    {ptActivityTypeLabel(type)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </ListToolbarEnd>
        </ListToolbar>

        {error ? (
          <ListErrorState
            title={t`Não foi possível carregar os ensaios`}
            error={error}
            onRetry={() => void refetch()}
          />
        ) : !isLoading && clamped.isEmpty ? (
          <TableState>
            {filtered ? (
              <EmptyState
                size="sm"
                icon={ProficiencyTestIcon}
                title={t`Nenhum resultado`}
                description={t`Nenhum ensaio combina com a busca e os filtros aplicados.`}
                actions={
                  <Button variant="outline" onClick={clearFilters}>
                    {t`Limpar filtros`}
                  </Button>
                }
              />
            ) : (
              <EmptyState
                size="sm"
                icon={ProficiencyTestIcon}
                title={t`Nenhum ensaio ainda`}
                description={t`Registre a participação do laboratório em um ensaio de proficiência ou comparação interlaboratorial para acompanhar os escores.`}
                actions={
                  <Button
                    variant="outline"
                    render={<Link to="/dashboard/proficiency-tests/new" />}
                  >
                    {t`Novo ensaio`}
                  </Button>
                }
              />
            )}
          </TableState>
        ) : (
          <>
            <div className="hidden md:block">
              <DataTable
                columns={ptColumns}
                density="rich"
                data={rows}
                isLoading={isLoading}
                onRowClick={openRound}
                itemName={t`ensaios`}
              />
            </div>
            <div className="md:hidden">
              {isLoading ? (
                <StackedRowsSkeleton label={t`Carregando ensaios`} />
              ) : (
                <StackedRows label={t`Ensaios de proficiência`}>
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
                      facts={roundFacts(round)}
                    />
                  ))}
                </StackedRows>
              )}
            </div>
            {data ? (
              <ListFooter>
                <ListPagination
                  page={page}
                  pageSize={PT_LIST_LIMIT}
                  total={data.pagination.total}
                  onPageChange={setPage}
                  itemLabel={t`ensaios`}
                  label={t`Paginação de ensaios`}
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
