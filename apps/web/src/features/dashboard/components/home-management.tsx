import { useState } from 'react'
import { Link } from '@tanstack/react-router'
import { Area, AreaChart, CartesianGrid, XAxis } from 'recharts'
import { plural, t } from '@lingui/core/macro'
import { Trans } from '@lingui/react/macro'
import { formatCalendarDate } from '@calibra-facil/shared/format'
import { Card } from '@calibra-facil/ui/card'
import {
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig,
} from '@calibra-facil/ui/chart'
import { EmptyState } from '@calibra-facil/ui/empty'
import { SegmentedControl } from '@calibra-facil/ui/segmented-control'
import { Skeleton } from '@calibra-facil/ui/skeleton'
import { STATUS_TONE } from '@calibra-facil/ui/status-tone'
import { cn } from '@calibra-facil/ui/utils'

import {
  buildTrendSeries,
  sumTrend,
  type PipelineStage,
  type TrendWindow,
} from '@/features/dashboard/dashboard-model'
import type { DashboardStats } from '@/features/dashboard/queries'

function trendWindows(): ReadonlyArray<{ value: '30' | '90'; label: string }> {
  return [
    { value: '30', label: t`30 dias` },
    { value: '90', label: t`90 dias` },
  ]
}

function trendChartConfig(): ChartConfig {
  return {
    approved: { label: t`Aprovadas`, color: 'var(--primary)' },
    rejected: { label: t`Devolvidas`, color: 'var(--destructive)' },
  }
}

/**
 * The stage holding most open calibrations: the one line "Gargalo do
 * pipeline" of the Gestão lens. The API has no time-in-stage, so this is the
 * busiest stage, and the copy says so.
 */
function busiestStage(stages: readonly PipelineStage[]) {
  return stages.reduce<PipelineStage | null>(
    (best, stage) =>
      stage.count > 0 && (!best || stage.count > best.count) ? stage : best,
    null,
  )
}

export function PipelineCard({
  stages,
  issuing,
  open,
  loading,
}: {
  stages: PipelineStage[]
  /** The states after the approval: listed, outside the open base. */
  issuing: PipelineStage[]
  /** Unknown while the returned count loads. */
  open: number | undefined
  loading: boolean
}) {
  const busiest = open === undefined ? null : busiestStage(stages)
  // Until the returned count is known the stage counts would be short.
  const counting = loading || open === undefined
  const busiestLabel = busiest?.label
  const busiestTotal = busiest?.count ?? 0
  const busiestCount = busiest
    ? plural(busiestTotal, {
        0: '0 calibrações',
        one: '# calibração',
        other: '# calibrações',
      })
    : ''
  return (
    <section aria-labelledby="home-pipeline" className="flex flex-col gap-2">
      <div className="flex min-h-8 items-center gap-2">
        <h2 id="home-pipeline" className="text-sm font-semibold">
          {t`Em aberto`}
        </h2>
        {loading ? null : (
          <span className="text-sm text-muted-foreground tabular-nums">
            {open ?? '—'}
          </span>
        )}
      </div>
      <Card size="sm" className="gap-3 p-4">
        <div
          className="flex h-2 w-full gap-0.5 overflow-hidden rounded-full bg-muted"
          aria-hidden="true"
        >
          {!loading && open !== undefined && open > 0
            ? stages
                .filter((stage) => stage.count > 0)
                .map((stage) => (
                  <span
                    key={stage.status}
                    className={cn('h-full', STATUS_TONE[stage.tone].dot)}
                    style={{ flexBasis: `${stage.share * 100}%` }}
                  />
                ))
            : null}
        </div>
        <ul className="-mx-2 grid gap-0.5 sm:grid-cols-2 lg:grid-cols-3">
          {stages.map((stage) => (
            <PipelineStageItem
              key={stage.status}
              stage={stage}
              loading={counting}
            />
          ))}
        </ul>
        <div className="flex flex-col gap-0.5">
          <p className="text-xs text-muted-foreground">
            {t`Emissão do certificado (fora da conta em aberto)`}
          </p>
          <ul className="-mx-2 grid gap-0.5 sm:grid-cols-2 lg:grid-cols-3">
            {issuing.map((stage) => (
              <PipelineStageItem
                key={stage.status}
                stage={stage}
                loading={loading}
              />
            ))}
          </ul>
        </div>
        {!loading && busiest ? (
          <p className="text-xs text-muted-foreground">
            <Trans>
              Etapa com mais calibrações agora:{' '}
              <span className="font-medium text-foreground">
                {busiestLabel}
              </span>{' '}
              ({busiestCount})
            </Trans>
          </p>
        ) : null}
      </Card>
    </section>
  )
}

function PipelineStageItem({
  stage,
  loading,
}: {
  stage: PipelineStage
  loading: boolean
}) {
  return (
    <li>
      <Link
        to="/dashboard/jobs"
        search={{ status: stage.status }}
        className="flex items-center gap-2.5 rounded-lg px-2 py-1.5 text-sm outline-none transition-colors hover:bg-accent/50 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
      >
        <span
          aria-hidden
          className={cn(
            'size-2 shrink-0 rounded-full',
            STATUS_TONE[stage.tone].dot,
          )}
        />
        <span
          className={cn(
            'min-w-0 flex-1 truncate',
            stage.tone === 'critical' &&
              stage.count > 0 &&
              STATUS_TONE.critical.text,
          )}
        >
          {stage.label}
        </span>
        {loading ? (
          <Skeleton className="h-4 w-6" />
        ) : (
          <span
            className={cn(
              'text-sm font-medium tabular-nums',
              stage.count === 0 && 'text-muted-foreground',
            )}
          >
            {stage.count}
          </span>
        )}
      </Link>
    </li>
  )
}

export function ThroughputCard({
  data,
  loading,
}: {
  data: DashboardStats | undefined
  loading: boolean
}) {
  const [range, setRange] = useState<'30' | '90'>('30')
  const days: TrendWindow = range === '90' ? 90 : 30
  const series = buildTrendSeries(data?.calibrationTrend, days)
  const totals = sumTrend(series)
  const approvedCount = totals.approved
  const rejectedCount = totals.rejected

  return (
    <section aria-labelledby="home-throughput" className="flex flex-col gap-2">
      <div className="flex min-h-8 flex-wrap items-center gap-x-3 gap-y-2">
        <h2 id="home-throughput" className="text-sm font-semibold">
          {t`Decisões de revisão`}
        </h2>
        {loading ? null : (
          <span className="text-xs text-muted-foreground tabular-nums">
            {plural(approvedCount, {
              0: '0 aprovadas',
              one: '# aprovada',
              other: '# aprovadas',
            })}{' '}
            ·{' '}
            {plural(rejectedCount, {
              0: '0 devolvidas',
              one: '# devolvida',
              other: '# devolvidas',
            })}
          </span>
        )}
        <SegmentedControl
          name="dashboard-trend-window"
          size="sm"
          className="ms-auto"
          value={range}
          onValueChange={setRange}
          options={trendWindows()}
        />
      </div>
      <Card size="sm" className="p-4">
        {loading ? (
          <Skeleton className="h-44 rounded-xl" />
        ) : totals.approved + totals.rejected === 0 ? (
          <EmptyState
            size="sm"
            title={t`Nenhuma decisão no período`}
            description={t`O ritmo aparece aqui conforme calibrações forem aprovadas ou devolvidas na revisão técnica.`}
          />
        ) : (
          <ChartContainer
            config={trendChartConfig()}
            className="aspect-auto h-44 w-full"
          >
            <AreaChart
              data={series}
              margin={{ top: 4, right: 4, left: 4, bottom: 0 }}
            >
              <CartesianGrid vertical={false} strokeDasharray="3 3" />
              <XAxis
                dataKey="date"
                tickLine={false}
                axisLine={false}
                tickMargin={8}
                minTickGap={32}
                tickFormatter={(value: string) =>
                  formatCalendarDate(value, 'day-month')
                }
              />
              <ChartTooltip
                cursor={false}
                content={
                  <ChartTooltipContent
                    indicator="line"
                    labelFormatter={(value) =>
                      formatCalendarDate(String(value), 'weekday-day-month')
                    }
                  />
                }
              />
              <Area
                dataKey="rejected"
                type="monotone"
                stroke="var(--color-rejected)"
                strokeWidth={1.5}
                fillOpacity={0.08}
                fill="var(--color-rejected)"
                isAnimationActive={false}
              />
              <Area
                dataKey="approved"
                type="monotone"
                stroke="var(--color-approved)"
                strokeWidth={1.5}
                fillOpacity={0.12}
                fill="var(--color-approved)"
                isAnimationActive={false}
              />
            </AreaChart>
          </ChartContainer>
        )}
      </Card>
    </section>
  )
}
