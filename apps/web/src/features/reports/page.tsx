import { useIsLabManager } from '@/hooks/use-current-role'
import { useMemo, useState } from 'react'
import { useNavigate } from '@tanstack/react-router'
import type { ColumnDef } from '@tanstack/react-table'
import {
  Building2Icon,
  ChartNoAxesCombinedIcon,
  ChevronRightIcon,
  ShieldUserIcon,
  TriangleAlertIcon,
} from 'lucide-react'
import { plural, t } from '@lingui/core/macro'
import { formatNumber, formatPercentPoints } from '@calibra-facil/shared/format'

import { useActiveOrganization } from '@calibra-facil/auth/client'
import { useDashboardContextState } from '@/contexts/dashboard-context'
import { Alert, AlertDescription, AlertTitle } from '@calibra-facil/ui/alert'
import { Button } from '@calibra-facil/ui/button'
import { EmptyState } from '@calibra-facil/ui/empty'
import { Panel } from '@calibra-facil/ui/instrument-panel'
import {
  Menu,
  MenuCheckboxItem,
  MenuGroup,
  MenuGroupLabel,
  MenuPopup,
  MenuSeparator,
  MenuTrigger,
} from '@calibra-facil/ui/menu'
import { PageContainer } from '@calibra-facil/ui/page-container'
import { PageHeader } from '@calibra-facil/ui/page-header'
import { SegmentedControl } from '@calibra-facil/ui/segmented-control'
import { Skeleton } from '@calibra-facil/ui/skeleton'
import { SignalTile, StatStrip } from '@calibra-facil/ui/stat-strip'
import { StatusBadge } from '@calibra-facil/ui/status-badge'
import { DataTable } from '@calibra-facil/ui/data-table'
import { DataTableColumnHeader } from '@calibra-facil/ui/data-table-column-header'
import { TableState } from '@calibra-facil/ui/table'
import { TruncatedText, TwoLineCell } from '@calibra-facil/ui/table-cells'
import { columnFit, FLEX_FILL } from '@/components/list/column-fit'
import { cn } from '@calibra-facil/ui/utils'
import {
  CloudOnlyOfflineState,
  useDesktopCloudOnlyUnavailable,
} from '@/runtime/sync-status'
import { setStoredDashboardActiveUnitIdForOrganization } from '@/lib/dashboard-scope-storage'
import {
  useComparisonReportData,
  useExecutiveReportData,
  useTrendReportData,
} from '@/features/reports/queries'
import type {
  ComparisonResponse,
  ReportPeriod,
  ReportsQueryInput,
} from '@/features/reports/types'
import {
  formatReportRange,
  getEffectiveSelectedUnitIds,
  getHealthLabel,
  getHealthTone,
  getNextComparisonSort,
  getNextSelectedUnitIds,
  REPORT_PERIOD_LABELS,
  REPORT_PERIOD_OPTIONS,
  sortComparisonRows,
  type ComparisonSortKey,
  type SortDirection,
} from '@/features/reports/model'
import { CalibrationTrendChart } from '@/features/reports/trend-chart'
import {
  StackedRow,
  StackedRows,
  StackedRowsSkeleton,
} from '@/shared/stacked-rows'

type ComparisonRow = ComparisonResponse['rows'][number]

/** A sortable comparison column (numeric unless it is the unit name). */
const sortable = (
  id: ComparisonSortKey,
  title: string,
): ColumnDef<ComparisonRow> => ({
  id,
  accessorFn: (row) => row[id],
  header: ({ column }) => (
    <DataTableColumnHeader column={column} title={title} />
  ),
  meta: id === 'unitName' ? undefined : { numeric: true },
})

function isReportPeriod(value: string): value is ReportPeriod {
  return REPORT_PERIOD_OPTIONS.some((option) => option === value)
}

export function ConsolidatedReportsPage() {
  const navigate = useNavigate()
  const { data: activeOrg } = useActiveOrganization()
  const { activeOrganizationId, isContextSwitching } =
    useDashboardContextState()
  const cloudOnlyUnavailable = useDesktopCloudOnlyUnavailable()
  const [period, setPeriod] = useState<ReportPeriod>('30d')
  const [selectedUnitIds, setSelectedUnitIds] = useState<number[]>([])
  const [sortKey, setSortKey] = useState<ComparisonSortKey>(
    'jobsCreatedInPeriod',
  )
  const [sortDirection, setSortDirection] = useState<SortDirection>('desc')

  const canAccessReports = useIsLabManager()
  const unitIdsParam =
    selectedUnitIds.length > 0 ? selectedUnitIds.join(',') : undefined
  const reportsInput = {
    organizationId: activeOrganizationId,
    period,
    unitIds: unitIdsParam,
  } satisfies ReportsQueryInput
  const reportsEnabled =
    !isContextSwitching && canAccessReports && !cloudOnlyUnavailable

  const executiveQuery = useExecutiveReportData({
    input: reportsInput,
    enabled: reportsEnabled,
  })
  const comparisonQuery = useComparisonReportData({
    input: reportsInput,
    enabled: reportsEnabled,
  })
  const trendQuery = useTrendReportData({
    input: reportsInput,
    enabled: reportsEnabled,
  })

  const availableUnits = executiveQuery.data?.availableUnits ?? []
  const effectiveSelectedUnitIds = getEffectiveSelectedUnitIds(
    selectedUnitIds,
    availableUnits,
  )

  const sortedRows = useMemo(() => {
    return sortComparisonRows({
      rows: comparisonQuery.data?.rows ?? [],
      sortKey,
      sortDirection,
    })
  }, [comparisonQuery.data?.rows, sortDirection, sortKey])

  const isLoading =
    executiveQuery.isPending ||
    comparisonQuery.isPending ||
    trendQuery.isPending

  if (isContextSwitching) {
    return (
      <PageContainer aria-busy="true">
        <PageHeader
          title={t`Relatórios`}
          description={t`Carregando o contexto da organização ativa…`}
        />
        <Skeleton className="h-24 w-full rounded-xl" />
      </PageContainer>
    )
  }

  if (!canAccessReports) {
    return (
      <PageContainer width="narrow">
        <div className="rounded-xl border bg-card">
          <EmptyState
            titleAs="h2"
            icon={ShieldUserIcon}
            title={t`Relatórios consolidados`}
            description={t`Disponíveis apenas para administradores globais da organização.`}
          />
        </div>
      </PageContainer>
    )
  }

  if (cloudOnlyUnavailable) {
    return (
      <PageContainer width="narrow">
        <CloudOnlyOfflineState title={t`Relatórios indisponíveis offline`} />
      </PageContainer>
    )
  }

  const failed = [executiveQuery, comparisonQuery, trendQuery].find(
    (query) => query.error,
  )

  const toggleUnit = (unitId: number) => {
    setSelectedUnitIds((current) =>
      getNextSelectedUnitIds({
        unitId,
        selectedUnitIds: current,
        availableUnits,
      }),
    )
  }

  const handleSort = (key: ComparisonSortKey) => {
    const next = getNextComparisonSort({
      currentSortKey: sortKey,
      currentSortDirection: sortDirection,
      nextSortKey: key,
    })
    setSortKey(next.sortKey)
    setSortDirection(next.sortDirection)
  }

  const handleDrilldown = async (unitId: number) => {
    if (!activeOrg?.id) return

    setStoredDashboardActiveUnitIdForOrganization(activeOrg.id, String(unitId))

    await navigate({ to: '/dashboard' })
  }

  const metrics = executiveQuery.data?.metrics
  const scope = executiveQuery.data?.scopeSummary
  const highlights = executiveQuery.data?.highlights
  const multiUnit = availableUnits.length > 1
  const bestApproval = highlights?.bestApprovalUnit
  const bestApprovedCount = bestApproval?.approvedInPeriod ?? 0
  const volumeJobs = highlights?.highestVolumeUnit?.jobsCreatedInPeriod ?? 0
  const bestRate = formatPercentPoints(bestApproval?.approvalRate ?? 0, {
    maxDecimals: 1,
  })
  const bestApprovals = plural(bestApprovedCount, {
    0: '0 aprovações',
    one: '# aprovação',
    other: '# aprovações',
  })
  const selectedUnitCount = effectiveSelectedUnitIds.length
  const availableUnitCount = availableUnits.length
  const unitsLabel =
    selectedUnitIds.length === 0
      ? t`Todas as unidades`
      : t`${selectedUnitCount} de ${availableUnitCount} unidades`
  const scopeLabel = scope?.label ?? t`Consolidado`
  const approvalShare = formatPercentPoints(metrics?.approvalRate ?? 0, {
    maxDecimals: 1,
  })
  const unitsIncluded = formatNumber(metrics?.unitsIncluded ?? 0)

  return (
    <PageContainer>
      <PageHeader
        title={t`Relatórios`}
        description={
          executiveQuery.data
            ? `${scopeLabel} · ${formatReportRange(executiveQuery.data.range)}`
            : t`Visão executiva multiunidade.`
        }
      />

      <div className="flex flex-wrap items-center gap-3">
        <span
          id="report-period-label"
          className="font-medium text-muted-foreground text-sm"
        >
          {t`Período`}
        </span>
        <SegmentedControl
          name="report-period"
          size="sm"
          aria-labelledby="report-period-label"
          value={period}
          onValueChange={(value) => {
            if (isReportPeriod(value)) setPeriod(value)
          }}
          options={REPORT_PERIOD_OPTIONS.map((value) => ({
            value,
            label: REPORT_PERIOD_LABELS[value],
          }))}
        />
        {multiUnit ? (
          <Menu>
            <MenuTrigger
              render={
                <Button variant="outline" size="sm" className="sm:ms-auto" />
              }
            >
              <Building2Icon />
              {unitsLabel}
            </MenuTrigger>
            <MenuPopup align="end" className="min-w-56">
              <MenuGroup>
                <MenuGroupLabel>{t`Unidades comparadas`}</MenuGroupLabel>
                {availableUnits.map((unit) => (
                  <MenuCheckboxItem
                    key={unit.id}
                    checked={effectiveSelectedUnitIds.includes(unit.id)}
                    onCheckedChange={() => toggleUnit(unit.id)}
                  >
                    {unit.name}
                  </MenuCheckboxItem>
                ))}
              </MenuGroup>
              {selectedUnitIds.length > 0 ? (
                <>
                  <MenuSeparator />
                  <div className="p-1">
                    <Button
                      variant="ghost"
                      size="sm"
                      className="w-full justify-start"
                      onClick={() => setSelectedUnitIds([])}
                    >
                      {t`Comparar todas`}
                    </Button>
                  </div>
                </>
              ) : null}
            </MenuPopup>
          </Menu>
        ) : null}
      </div>

      {failed ? (
        <Alert variant="error">
          <TriangleAlertIcon />
          <AlertTitle>{t`Falha ao carregar relatórios`}</AlertTitle>
          <AlertDescription>
            {failed.error instanceof Error
              ? failed.error.message
              : t`Não foi possível carregar o consolidado multiunidade.`}
            <Button
              variant="outline"
              size="sm"
              className="w-fit"
              onClick={() => {
                void executiveQuery.refetch()
                void comparisonQuery.refetch()
                void trendQuery.refetch()
              }}
            >
              {t`Tentar novamente`}
            </Button>
          </AlertDescription>
        </Alert>
      ) : (
        <>
          {isLoading ? (
            <StatStrip columns={6} aria-busy="true" aria-label={t`Carregando`}>
              {Array.from({ length: 6 }).map((_item, index) => (
                <div key={index} className="flex flex-col gap-2.5 bg-card p-4">
                  <Skeleton className="h-3.5 w-16" />
                  <Skeleton className="h-7 w-12" />
                  <Skeleton className="h-3.5 w-20" />
                </div>
              ))}
            </StatStrip>
          ) : (
            <StatStrip columns={6} aria-label={t`Indicadores do período`}>
              <SignalTile
                label={t`Aprovadas`}
                value={formatNumber(metrics?.approvedInPeriod ?? 0)}
                hint={t`${approvalShare} de aprovação`}
              />
              <SignalTile
                label={t`Rejeitadas`}
                tone={
                  (metrics?.rejectedInPeriod ?? 0) > 0 ? 'critical' : 'neutral'
                }
                value={formatNumber(metrics?.rejectedInPeriod ?? 0)}
                hint={t`no período`}
              />
              <SignalTile
                label={t`Pendentes`}
                value={formatNumber(metrics?.pendingCalibrations ?? 0)}
                hint={t`agora`}
              />
              <SignalTile
                label={t`Atrasadas`}
                tone={(metrics?.overdueJobs ?? 0) > 0 ? 'critical' : 'neutral'}
                value={formatNumber(metrics?.overdueJobs ?? 0)}
                hint={
                  (metrics?.overdueJobs ?? 0) === 1
                    ? t`calibração`
                    : t`calibrações`
                }
              />
              <SignalTile
                label={t`Padrões vencendo`}
                tone={
                  (metrics?.expiringStandards ?? 0) > 0 ? 'warning' : 'neutral'
                }
                value={formatNumber(metrics?.expiringStandards ?? 0)}
                hint={t`em breve`}
              />
              <SignalTile
                label={t`Unidades em risco`}
                tone={
                  (metrics?.atRiskUnitsCount ?? 0) > 0 ? 'critical' : 'neutral'
                }
                value={formatNumber(metrics?.atRiskUnitsCount ?? 0)}
                hint={t`de ${unitsIncluded}`}
              />
            </StatStrip>
          )}

          <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
            <CalibrationTrendChart
              data={trendQuery.data?.data ?? []}
              isLoading={isLoading}
              periodLabel={REPORT_PERIOD_LABELS[period]}
            />
            <Panel className="flex flex-col p-0">
              <h2 className="px-4 pt-4 pb-2 font-semibold text-sm">
                {t`Destaques`}
              </h2>
              {isLoading ? (
                <div className="flex flex-col gap-3 p-4 pt-2">
                  {[0, 1, 2].map((key) => (
                    <Skeleton key={key} className="h-12 w-full" />
                  ))}
                </div>
              ) : (
                <ul className="flex flex-col divide-y">
                  <Highlight
                    label={t`Maior volume`}
                    value={highlights?.highestVolumeUnit?.unitName}
                    empty={t`Sem destaque`}
                    detail={
                      highlights?.highestVolumeUnit
                        ? plural(volumeJobs, {
                            0: '0 calibrações no período',
                            one: '# calibração no período',
                            other: '# calibrações no período',
                          })
                        : t`Nenhuma unidade com volume registrado.`
                    }
                  />
                  <Highlight
                    label={t`Melhor taxa de aprovação`}
                    value={highlights?.bestApprovalUnit?.unitName}
                    empty={t`Sem decisões`}
                    tone="ok"
                    detail={
                      highlights?.bestApprovalUnit
                        ? t`${bestRate} · ${bestApprovals}`
                        : t`Nenhuma unidade com decisões suficientes.`
                    }
                  />
                  <Highlight
                    label={t`Precisa de atenção`}
                    value={highlights?.attentionUnit?.unitName}
                    empty={t`Sem alertas`}
                    tone={
                      highlights?.attentionUnit?.healthStatus === 'critical'
                        ? 'critical'
                        : highlights?.attentionUnit?.healthStatus ===
                            'attention'
                          ? 'warning'
                          : 'neutral'
                    }
                    detail={
                      highlights?.attentionUnit?.healthReason ??
                      t`Nenhuma unidade em atenção neste período.`
                    }
                  />
                </ul>
              )}
            </Panel>
          </div>

          <section aria-labelledby="comparison" className="flex flex-col gap-2">
            <div className="flex flex-col gap-0.5 px-0.5">
              <h2
                id="comparison"
                className="font-medium text-muted-foreground text-sm"
              >
                {t`Comparativo por unidade`}
              </h2>
              <p className="text-muted-foreground text-xs">
                {t`Saúde de cada unidade no período; “Abrir” leva ao painel da unidade.`}
              </p>
            </div>
            <ComparisonTable
              rows={sortedRows}
              sortDirection={sortDirection}
              sortKey={sortKey}
              isLoading={isLoading}
              onSort={handleSort}
              onDrilldown={handleDrilldown}
            />
          </section>
        </>
      )}
    </PageContainer>
  )
}

function Highlight({
  label,
  value,
  empty,
  detail,
  tone = 'neutral',
}: {
  label: string
  value: string | undefined
  empty: string
  detail: string
  tone?: 'ok' | 'warning' | 'critical' | 'neutral'
}) {
  return (
    <li className="flex flex-col gap-0.5 px-4 py-3">
      <span className="text-muted-foreground text-xs">{label}</span>
      <span className="flex items-center gap-2 font-medium text-sm">
        {tone !== 'neutral' && value ? (
          <StatusBadge tone={tone} className="px-1.5">
            {value}
          </StatusBadge>
        ) : (
          (value ?? <span className="text-muted-foreground">{empty}</span>)
        )}
      </span>
      <span className="text-pretty text-muted-foreground text-xs">
        {detail}
      </span>
    </li>
  )
}

function ComparisonTable({
  rows,
  sortKey,
  sortDirection,
  isLoading,
  onSort,
  onDrilldown,
}: {
  rows: ComparisonResponse['rows']
  sortKey: ComparisonSortKey
  sortDirection: 'asc' | 'desc'
  isLoading: boolean
  onSort: (key: ComparisonSortKey) => void
  onDrilldown: (unitId: number) => void
}) {
  if (!isLoading && rows.length === 0) {
    return (
      <TableState>
        <EmptyState
          size="sm"
          icon={ChartNoAxesCombinedIcon}
          title={t`Nenhuma unidade para comparar`}
          description={t`Nenhuma unidade disponível para o comparativo selecionado.`}
        />
      </TableState>
    )
  }

  // Every unit is loaded: the sort orders the whole comparison (the page's
  // own order, `sortComparisonRows`), never one server page.
  const count = (
    id: Exclude<ComparisonSortKey, 'unitName' | 'approvalRate'>,
    title: string,
    tone?: (row: ComparisonRow) => string | false,
    showFrom?: 'xl' | '1440',
  ): ColumnDef<ComparisonRow> => ({
    ...sortable(id, title),
    // Below `showFrom` the column stays in the unit's drill-down panel: the
    // comparison fits 1024-1440 px with the views panel open.
    meta: { numeric: true, ...columnFit({ showFrom }) },
    cell: ({ row }) => (
      <span className={cn(tone?.(row.original))}>
        {formatNumber(row.original[id])}
      </span>
    ),
  })
  const columns: ColumnDef<ComparisonRow>[] = [
    {
      ...sortable(
        'unitName',
        t({ message: 'Unidade', context: 'organization unit' }),
      ),
      cell: ({ row }) => (
        <TwoLineCell
          truncate="sm"
          primary={<span className="font-medium">{row.original.unitName}</span>}
          secondary={<span className="font-mono">{row.original.unitSlug}</span>}
        />
      ),
    },
    {
      // The flexible column: the reason truncates first (tooltip).
      id: 'health',
      header: t`Saúde`,
      enableSorting: false,
      meta: columnFit({ flex: 'full' }),
      cell: ({ row }) => (
        <TwoLineCell
          primary={
            <StatusBadge tone={getHealthTone(row.original.healthStatus)}>
              {getHealthLabel(row.original.healthStatus)}
            </StatusBadge>
          }
          secondary={
            row.original.healthReason ? (
              <TruncatedText className={FLEX_FILL}>
                {row.original.healthReason}
              </TruncatedText>
            ) : null
          }
        />
      ),
    },
    count('jobsCreatedInPeriod', t`Volume`),
    count('approvedInPeriod', t`Aprovadas`, undefined, 'xl'),
    count(
      'rejectedInPeriod',
      t`Rejeitadas`,
      (row) => row.rejectedInPeriod > 0 && 'text-destructive-foreground',
      'xl',
    ),
    count('pendingNow', t`Pendentes`, undefined, '1440'),
    count(
      'overdueNow',
      t`Atrasadas`,
      (row) => row.overdueNow > 0 && 'font-medium text-destructive-foreground',
    ),
    {
      id: 'expiringStandardsSoon',
      header: t`Padrões`,
      enableSorting: false,
      meta: { numeric: true, ...columnFit({ showFrom: '1440' }) },
      cell: ({ row }) => (
        <span
          className={cn(
            row.original.expiringStandardsSoon > 0 && 'text-warning-foreground',
          )}
        >
          {formatNumber(row.original.expiringStandardsSoon)}
        </span>
      ),
    },
    {
      ...sortable('approvalRate', t`Aprovação`),
      cell: ({ row }) =>
        formatPercentPoints(row.original.approvalRate, { maxDecimals: 1 }),
    },
    {
      id: 'actions',
      enableSorting: false,
      meta: { align: 'end' },
      cell: ({ row }) => {
        const unitName = row.original.unitName
        return (
          <Button
            type="button"
            size="sm"
            variant="outline"
            aria-label={t`Abrir painel de ${unitName}`}
            onClick={() => onDrilldown(row.original.unitId)}
          >
            {t`Abrir`}
            <ChevronRightIcon />
          </Button>
        )
      },
    },
  ]

  return (
    <>
      <div className="hidden md:block">
        <DataTable
          columns={columns}
          data={rows}
          isLoading={isLoading}
          loadingRows={3}
          density="rich"
          label={t`Comparativo por unidade`}
          itemName={t`unidades`}
          // Every unit on one page: the footer is the summary only.
          pagination={{
            page: 1,
            limit: Math.max(1, rows.length),
            total: rows.length,
            totalPages: 1,
          }}
          sorting={[{ id: sortKey, desc: sortDirection === 'desc' }]}
          onSortingChange={(updater) => {
            const next =
              typeof updater === 'function'
                ? updater([{ id: sortKey, desc: sortDirection === 'desc' }])
                : updater
            const key = next[0]?.id
            onSort(isComparisonSortKey(key) ? key : sortKey)
          }}
        />
      </div>
      <div className="md:hidden">
        {isLoading ? (
          <StackedRowsSkeleton label={t`Carregando unidades`} />
        ) : (
          <StackedRows label={t`Unidades`}>
            {rows.map((row) => {
              const jobsCreated = formatNumber(row.jobsCreatedInPeriod)
              const overdueNow = row.overdueNow
              const rowApproval = formatPercentPoints(row.approvalRate, {
                maxDecimals: 1,
              })
              return (
                <StackedRow
                  key={row.unitId}
                  link={(props) => (
                    <button
                      type="button"
                      onClick={() => onDrilldown(row.unitId)}
                      {...props}
                      className={`${props.className} w-full text-start`}
                    />
                  )}
                  icon={Building2Icon}
                  title={row.unitName}
                  subtitle={row.healthReason}
                  badge={
                    <StatusBadge tone={getHealthTone(row.healthStatus)}>
                      {getHealthLabel(row.healthStatus)}
                    </StatusBadge>
                  }
                  facts={[
                    t`${jobsCreated} no período`,
                    plural(overdueNow, {
                      0: '0 atrasadas',
                      one: '# atrasada',
                      other: '# atrasadas',
                    }),
                    t`${rowApproval} aprovação`,
                  ]}
                />
              )
            })}
          </StackedRows>
        )}
      </div>
    </>
  )
}

const COMPARISON_SORT_KEYS: ReadonlyArray<ComparisonSortKey> = [
  'unitName',
  'jobsCreatedInPeriod',
  'approvedInPeriod',
  'rejectedInPeriod',
  'pendingNow',
  'overdueNow',
  'approvalRate',
]

function isComparisonSortKey(value: unknown): value is ComparisonSortKey {
  return COMPARISON_SORT_KEYS.some((key) => key === value)
}
