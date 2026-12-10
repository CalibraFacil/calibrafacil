import { useId, useMemo } from 'react'
import { Bar, BarChart, CartesianGrid, XAxis, YAxis } from 'recharts'
import { formatCalendarDate, formatNumber } from '@calibra-facil/shared/format'

import {
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig,
} from '@calibra-facil/ui/chart'
import { Panel } from '@calibra-facil/ui/instrument-panel'
import { Skeleton } from '@calibra-facil/ui/skeleton'
import {
  fillTrendDays,
  pluralize,
  type TrendPoint,
} from '@/features/reports/model'

// The rejected series is hatched, so the two read apart without red and green.
const HATCH =
  'bg-[repeating-linear-gradient(135deg,var(--destructive)_0_2px,transparent_2px_4px)] ring-1 ring-destructive'

// The status tokens, so the two series read in light and dark alike.
const chartConfig = {
  approved: { label: 'Aprovadas', color: 'var(--success)' },
  rejected: { label: 'Rejeitadas', color: 'var(--destructive)' },
} satisfies ChartConfig

/**
 * Calibrations approved and rejected per day for the page's period. Stacked
 * columns (one count per day, two parts); the series are named in the header
 * with their totals instead of a separate legend.
 */
export function CalibrationTrendChart({
  data,
  isLoading,
  periodLabel,
}: {
  data: TrendPoint[]
  isLoading: boolean
  periodLabel: string
}) {
  const days = useMemo(() => fillTrendDays(data), [data])
  const hatchId = `hatch-${useId().replace(/[^a-zA-Z0-9]/g, '')}`
  const approved = data.reduce((sum, point) => sum + point.approved, 0)
  const rejected = data.reduce((sum, point) => sum + point.rejected, 0)

  return (
    <Panel className="flex flex-col gap-4 p-4 sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-2">
        <div className="flex flex-col gap-0.5">
          <h2 className="font-semibold text-sm">Resultado das calibrações</h2>
          <p className="text-muted-foreground text-xs">
            Aprovações e rejeições por dia · {periodLabel.toLowerCase()}
          </p>
        </div>
        {isLoading ? null : (
          <dl className="flex items-center gap-5 text-sm">
            <div className="flex items-center gap-1.5">
              <span aria-hidden className="size-2.5 rounded-sm bg-success" />
              <dt className="text-muted-foreground">Aprovadas</dt>
              <dd className="font-medium tabular-nums">
                {formatNumber(approved)}
              </dd>
            </div>
            <div className="flex items-center gap-1.5">
              <span aria-hidden className={`size-2.5 rounded-sm ${HATCH}`} />
              <dt className="text-muted-foreground">Rejeitadas</dt>
              <dd className="font-medium tabular-nums">
                {formatNumber(rejected)}
              </dd>
            </div>
          </dl>
        )}
      </div>
      {isLoading ? (
        <Skeleton className="h-56 w-full" />
      ) : data.length === 0 ? (
        <div className="flex h-56 items-center justify-center text-muted-foreground text-sm">
          Nenhuma calibração decidida neste período.
        </div>
      ) : (
        <ChartContainer
          config={chartConfig}
          className="h-56 w-full"
          role="img"
          aria-label={`Gráfico de colunas: ${pluralize(approved, 'calibração aprovada', 'calibrações aprovadas')} e ${formatNumber(rejected)} ${rejected === 1 ? 'rejeitada' : 'rejeitadas'}, por dia, ${periodLabel.toLowerCase()}.`}
        >
          <BarChart
            data={days}
            margin={{ left: 0, right: 4, top: 8, bottom: 0 }}
          >
            <defs>
              <pattern
                id={hatchId}
                width="4"
                height="4"
                patternUnits="userSpaceOnUse"
                patternTransform="rotate(45)"
              >
                <rect width="4" height="4" fill="var(--card)" />
                <rect width="2" height="4" fill="var(--destructive)" />
              </pattern>
            </defs>
            <CartesianGrid vertical={false} stroke="var(--border)" />
            <XAxis
              dataKey="date"
              tickLine={false}
              axisLine={false}
              tickMargin={8}
              minTickGap={28}
              tickFormatter={(value) => formatCalendarDate(value, 'day-month')}
            />
            <YAxis
              allowDecimals={false}
              tickLine={false}
              axisLine={false}
              tickMargin={6}
              width={28}
            />
            <ChartTooltip
              cursor={{ fill: 'var(--muted)', opacity: 0.6 }}
              content={
                <ChartTooltipContent
                  indicator="dot"
                  labelFormatter={(value) =>
                    formatCalendarDate(value, 'date-long')
                  }
                />
              }
            />
            <Bar
              dataKey="approved"
              stackId="day"
              fill="var(--color-approved)"
              maxBarSize={22}
              stroke="var(--card)"
              strokeWidth={1}
            />
            <Bar
              dataKey="rejected"
              stackId="day"
              fill={`url(#${hatchId})`}
              stroke="var(--destructive)"
              strokeWidth={1}
              maxBarSize={22}
            />
          </BarChart>
        </ChartContainer>
      )}
    </Panel>
  )
}
