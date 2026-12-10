import { useIsLabManager } from '@/hooks/use-current-role'
import { useMemo, useState } from 'react'
import { useNavigate } from '@tanstack/react-router'
import { HugeiconsIcon } from '@hugeicons/react'
import {
  Alert02Icon,
  ArrowDown01Icon,
  ArrowRight01Icon,
  ArrowUp01Icon,
  Building02Icon,
  ChartBarLineIcon,
  ShieldKeyIcon,
} from '@hugeicons/core-free-icons'
import { formatNumber, formatPercentPoints } from '@calibra-facil/shared/format'

import { useActiveOrganization } from '@calibra-facil/auth/client'
import { useDashboardContextState } from '@/contexts/dashboard-context'
import { Alert, AlertDescription, AlertTitle } from '@calibra-facil/ui/alert'
import { Button } from '@calibra-facil/ui/button'
import { EmptyState } from '@calibra-facil/ui/empty'
import { Frame } from '@calibra-facil/ui/frame'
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
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@calibra-facil/ui/table'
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
  pluralize,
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
          title="Relatórios"
          description="Carregando o contexto da organização ativa…"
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
            icon={ShieldKeyIcon}
            title="Relatórios consolidados"
            description="Disponíveis apenas para administradores globais da organização."
          />
        </div>
      </PageContainer>
    )
  }

  if (cloudOnlyUnavailable) {
    return (
      <PageContainer width="narrow">
        <CloudOnlyOfflineState title="Relatórios indisponíveis offline" />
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
  const unitsLabel =
    selectedUnitIds.length === 0
      ? 'Todas as unidades'
      : `${effectiveSelectedUnitIds.length} de ${availableUnits.length} unidades`

  return (
    <PageContainer>
      <PageHeader
        title="Relatórios"
        description={
          executiveQuery.data
            ? `${scope?.label ?? 'Consolidado'} · ${formatReportRange(executiveQuery.data.range)}`
            : 'Visão executiva multiunidade.'
        }
      />

      <div className="flex flex-wrap items-center gap-3">
        <span
          id="report-period-label"
          className="font-medium text-muted-foreground text-sm"
        >
          Período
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
              <HugeiconsIcon icon={Building02Icon} />
              {unitsLabel}
            </MenuTrigger>
            <MenuPopup align="end" className="min-w-56">
              <MenuGroup>
                <MenuGroupLabel>Unidades comparadas</MenuGroupLabel>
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
                      Comparar todas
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
          <HugeiconsIcon icon={Alert02Icon} />
          <AlertTitle>Falha ao carregar relatórios</AlertTitle>
          <AlertDescription>
            {failed.error instanceof Error
              ? failed.error.message
              : 'Não foi possível carregar o consolidado multiunidade.'}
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
              Tentar novamente
            </Button>
          </AlertDescription>
        </Alert>
      ) : (
        <>
          {isLoading ? (
            <StatStrip columns={6} aria-busy="true" aria-label="Carregando">
              {Array.from({ length: 6 }).map((_item, index) => (
                <div key={index} className="flex flex-col gap-2.5 bg-card p-4">
                  <Skeleton className="h-3.5 w-16" />
                  <Skeleton className="h-7 w-12" />
                  <Skeleton className="h-3.5 w-20" />
                </div>
              ))}
            </StatStrip>
          ) : (
            <StatStrip columns={6} aria-label="Indicadores do período">
              <SignalTile
                label="Aprovadas"
                value={formatNumber(metrics?.approvedInPeriod ?? 0)}
                hint={`${formatPercentPoints(metrics?.approvalRate ?? 0, { maxDecimals: 1 })} de aprovação`}
              />
              <SignalTile
                label="Rejeitadas"
                tone={
                  (metrics?.rejectedInPeriod ?? 0) > 0 ? 'critical' : 'neutral'
                }
                value={formatNumber(metrics?.rejectedInPeriod ?? 0)}
                hint="no período"
              />
              <SignalTile
                label="Pendentes"
                value={formatNumber(metrics?.pendingCalibrations ?? 0)}
                hint="agora"
              />
              <SignalTile
                label="Atrasadas"
                tone={(metrics?.overdueJobs ?? 0) > 0 ? 'critical' : 'neutral'}
                value={formatNumber(metrics?.overdueJobs ?? 0)}
                hint={
                  (metrics?.overdueJobs ?? 0) === 1
                    ? 'calibração'
                    : 'calibrações'
                }
              />
              <SignalTile
                label="Padrões vencendo"
                tone={
                  (metrics?.expiringStandards ?? 0) > 0 ? 'warning' : 'neutral'
                }
                value={formatNumber(metrics?.expiringStandards ?? 0)}
                hint="em breve"
              />
              <SignalTile
                label="Unidades em risco"
                tone={
                  (metrics?.atRiskUnitsCount ?? 0) > 0 ? 'critical' : 'neutral'
                }
                value={formatNumber(metrics?.atRiskUnitsCount ?? 0)}
                hint={`de ${formatNumber(metrics?.unitsIncluded ?? 0)}`}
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
                Destaques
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
                    label="Maior volume"
                    value={highlights?.highestVolumeUnit?.unitName}
                    empty="Sem destaque"
                    detail={
                      highlights?.highestVolumeUnit
                        ? `${pluralize(highlights.highestVolumeUnit.jobsCreatedInPeriod, 'calibração', 'calibrações')} no período`
                        : 'Nenhuma unidade com volume registrado.'
                    }
                  />
                  <Highlight
                    label="Melhor taxa de aprovação"
                    value={highlights?.bestApprovalUnit?.unitName}
                    empty="Sem decisões"
                    tone="ok"
                    detail={
                      highlights?.bestApprovalUnit
                        ? `${formatPercentPoints(highlights.bestApprovalUnit.approvalRate, { maxDecimals: 1 })} · ${pluralize(highlights.bestApprovalUnit.approvedInPeriod, 'aprovação', 'aprovações')}`
                        : 'Nenhuma unidade com decisões suficientes.'
                    }
                  />
                  <Highlight
                    label="Precisa de atenção"
                    value={highlights?.attentionUnit?.unitName}
                    empty="Sem alertas"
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
                      'Nenhuma unidade em atenção neste período.'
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
                Comparativo por unidade
              </h2>
              <p className="text-muted-foreground text-xs">
                Saúde de cada unidade no período; “Abrir” leva ao painel da
                unidade.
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
  if (isLoading) {
    return (
      <>
        <div className="hidden md:block">
          <Skeleton className="h-40 w-full rounded-xl" />
        </div>
        <div className="md:hidden">
          <StackedRowsSkeleton label="Carregando unidades" />
        </div>
      </>
    )
  }

  if (rows.length === 0) {
    return (
      <div className="rounded-xl border bg-card">
        <EmptyState
          size="sm"
          icon={ChartBarLineIcon}
          title="Nenhuma unidade para comparar"
          description="Nenhuma unidade disponível para o comparativo selecionado."
        />
      </div>
    )
  }

  return (
    <>
      <div className="hidden md:block">
        <Frame className="w-full **:data-[slot=table-head]:h-9 **:data-[slot=table-head]:text-xs">
          <Table
            variant="card"
            scrollLabel="Comparativo por unidade"
            className="min-w-[56rem] lg:min-w-0"
          >
            <TableHeader>
              <TableRow>
                <SortableHead
                  label="Unidade"
                  column="unitName"
                  sortKey={sortKey}
                  sortDirection={sortDirection}
                  onSort={onSort}
                />
                <TableHead>Saúde</TableHead>
                <SortableHead
                  label="Volume"
                  column="jobsCreatedInPeriod"
                  sortKey={sortKey}
                  sortDirection={sortDirection}
                  onSort={onSort}
                  align="right"
                />
                <SortableHead
                  label="Aprovadas"
                  column="approvedInPeriod"
                  sortKey={sortKey}
                  sortDirection={sortDirection}
                  onSort={onSort}
                  align="right"
                />
                <SortableHead
                  label="Rejeitadas"
                  column="rejectedInPeriod"
                  sortKey={sortKey}
                  sortDirection={sortDirection}
                  onSort={onSort}
                  align="right"
                />
                <SortableHead
                  label="Pendentes"
                  column="pendingNow"
                  sortKey={sortKey}
                  sortDirection={sortDirection}
                  onSort={onSort}
                  align="right"
                />
                <SortableHead
                  label="Atrasadas"
                  column="overdueNow"
                  sortKey={sortKey}
                  sortDirection={sortDirection}
                  onSort={onSort}
                  align="right"
                />
                <TableHead className="text-end">Padrões</TableHead>
                <SortableHead
                  label="Aprovação"
                  column="approvalRate"
                  sortKey={sortKey}
                  sortDirection={sortDirection}
                  onSort={onSort}
                  align="right"
                />
                <TableHead>
                  <span className="sr-only">Ações</span>
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((row) => (
                <TableRow key={row.unitId}>
                  <TableCell>
                    <div className="flex flex-col">
                      <span className="font-medium">{row.unitName}</span>
                      <span className="font-mono text-muted-foreground text-xs">
                        {row.unitSlug}
                      </span>
                    </div>
                  </TableCell>
                  <TableCell>
                    <div className="flex max-w-60 flex-col items-start gap-1">
                      <StatusBadge tone={getHealthTone(row.healthStatus)}>
                        {getHealthLabel(row.healthStatus)}
                      </StatusBadge>
                      <span className="whitespace-normal text-muted-foreground text-xs">
                        {row.healthReason}
                      </span>
                    </div>
                  </TableCell>
                  <TableCell className="text-end tabular-nums">
                    {formatNumber(row.jobsCreatedInPeriod)}
                  </TableCell>
                  <TableCell className="text-end tabular-nums">
                    {formatNumber(row.approvedInPeriod)}
                  </TableCell>
                  <TableCell
                    className={cn(
                      'text-end tabular-nums',
                      row.rejectedInPeriod > 0 && 'text-destructive-foreground',
                    )}
                  >
                    {formatNumber(row.rejectedInPeriod)}
                  </TableCell>
                  <TableCell className="text-end tabular-nums">
                    {formatNumber(row.pendingNow)}
                  </TableCell>
                  <TableCell
                    className={cn(
                      'text-end tabular-nums',
                      row.overdueNow > 0 &&
                        'font-medium text-destructive-foreground',
                    )}
                  >
                    {formatNumber(row.overdueNow)}
                  </TableCell>
                  <TableCell
                    className={cn(
                      'text-end tabular-nums',
                      row.expiringStandardsSoon > 0 &&
                        'text-warning-foreground',
                    )}
                  >
                    {formatNumber(row.expiringStandardsSoon)}
                  </TableCell>
                  <TableCell className="text-end tabular-nums">
                    {formatPercentPoints(row.approvalRate, { maxDecimals: 1 })}
                  </TableCell>
                  <TableCell className="text-end">
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      aria-label={`Abrir painel de ${row.unitName}`}
                      onClick={() => onDrilldown(row.unitId)}
                    >
                      Abrir
                      <HugeiconsIcon icon={ArrowRight01Icon} />
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Frame>
      </div>
      <div className="md:hidden">
        <StackedRows label="Unidades">
          {rows.map((row) => (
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
              icon={Building02Icon}
              title={row.unitName}
              subtitle={row.healthReason}
              badge={
                <StatusBadge tone={getHealthTone(row.healthStatus)}>
                  {getHealthLabel(row.healthStatus)}
                </StatusBadge>
              }
              facts={[
                `${formatNumber(row.jobsCreatedInPeriod)} no período`,
                pluralize(row.overdueNow, 'atrasada', 'atrasadas'),
                `${formatPercentPoints(row.approvalRate, { maxDecimals: 1 })} aprovação`,
              ]}
            />
          ))}
        </StackedRows>
      </div>
    </>
  )
}

function SortableHead({
  label,
  column,
  sortKey,
  sortDirection,
  onSort,
  align = 'left',
}: {
  label: string
  column: ComparisonSortKey
  sortKey: ComparisonSortKey
  sortDirection: 'asc' | 'desc'
  onSort: (key: ComparisonSortKey) => void
  align?: 'left' | 'right'
}) {
  const isActive = sortKey === column

  return (
    <TableHead
      className={align === 'right' ? 'text-end' : undefined}
      aria-sort={
        isActive
          ? sortDirection === 'asc'
            ? 'ascending'
            : 'descending'
          : undefined
      }
    >
      <button
        type="button"
        className={cn(
          'inline-flex items-center gap-1 rounded-sm text-xs font-medium text-muted-foreground outline-none transition-colors hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring',
          align === 'right' && 'ms-auto',
          isActive && 'text-foreground',
        )}
        onClick={() => onSort(column)}
      >
        <span>{label}</span>
        {isActive ? (
          <HugeiconsIcon
            icon={sortDirection === 'asc' ? ArrowUp01Icon : ArrowDown01Icon}
            className="size-3.5"
          />
        ) : null}
      </button>
    </TableHead>
  )
}
