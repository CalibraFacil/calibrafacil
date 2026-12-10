import type { ReactNode } from 'react'
import {
  CartesianGrid,
  Line,
  LineChart,
  ReferenceArea,
  ReferenceLine,
  XAxis,
  YAxis,
} from 'recharts'

import { formatInstant, formatNumber } from '@calibra-facil/shared/format'
import {
  ChartContainer,
  ChartTooltip,
  type ChartConfig,
} from '@calibra-facil/ui/chart'
import type { SpcChartDetail } from '@/features/spc/types'

export type SignalSeverity = 'trending' | 'out_of_control'

/**
 * The severity of each evaluated reading that a rule flagged, by its position
 * in the chronological series (the order the engine evaluates). A point hit by
 * both kinds of rule counts as out of control.
 */
export function signalSeverityByIndex(
  chart: SpcChartDetail,
): Map<number, SignalSeverity> {
  const bySeverity = new Map<number, SignalSeverity>()
  for (const hit of chart.lastEvaluation?.ruleHits ?? []) {
    for (const index of hit.pointIndices) {
      if (bySeverity.get(index) === 'out_of_control') continue
      bySeverity.set(index, hit.severity)
    }
  }
  return bySeverity
}

type ChartPoint = {
  index: number
  date: string
  value: number
  signal: SignalSeverity | null
}

const chartConfig: ChartConfig = {
  value: { label: 'Leitura', color: 'var(--primary)' },
}

/**
 * Fraction digits that resolve the limits: the standard deviation is the unit
 * the chart reads in, so show one digit finer than it (a σ of 0,00005 needs
 * five decimals; a σ of 0,2 needs two).
 */
function decimalsFor(sigma: number | undefined) {
  if (!sigma || !Number.isFinite(sigma) || sigma <= 0) return 3
  return Math.min(6, Math.max(2, Math.ceil(-Math.log10(sigma)) + 1))
}

/** A reading's dot: a plain circle, a diamond when out of control, a triangle when trending. */
function ReadingDot(props: {
  cx?: number
  cy?: number
  index?: number
  payload?: ChartPoint
}) {
  const { cx, cy, index, payload } = props
  if (cx === undefined || cy === undefined) return null
  const key = `reading-dot-${index ?? 0}`
  const signal = payload?.signal ?? null
  if (signal === 'out_of_control') {
    const r = 7
    return (
      <polygon
        key={key}
        data-signal="out_of_control"
        points={`${cx},${cy - r} ${cx + r},${cy} ${cx},${cy + r} ${cx - r},${cy}`}
        fill="var(--destructive)"
        stroke="var(--background)"
        strokeWidth={1.5}
      />
    )
  }
  if (signal === 'trending') {
    const r = 7
    return (
      <polygon
        key={key}
        data-signal="trending"
        points={`${cx},${cy - r} ${cx + r},${cy + r - 1} ${cx - r},${cy + r - 1}`}
        fill="var(--warning)"
        stroke="var(--background)"
        strokeWidth={1.5}
      />
    )
  }
  return (
    <circle
      key={key}
      cx={cx}
      cy={cy}
      r={3}
      fill="var(--primary)"
      stroke="var(--background)"
      strokeWidth={1}
    />
  )
}

const SIGNAL_TEXT: Record<SignalSeverity, string> = {
  out_of_control: 'Fora de controle',
  trending: 'Tendência',
}

function ReadingTooltip({
  active,
  payload,
  format,
}: {
  active?: boolean
  payload?: ReadonlyArray<{ payload?: ChartPoint }>
  format: (value: number) => string
}) {
  const point = payload?.[0]?.payload
  if (!active || !point) return null
  return (
    <div className="grid min-w-36 gap-1 rounded-lg border bg-popover px-2.5 py-1.5 text-popover-foreground text-xs shadow-lg/5">
      <span className="text-muted-foreground tabular-nums">
        Leitura {point.index + 1} · {formatInstant(point.date, 'date-time')}
      </span>
      <span className="font-medium font-mono text-sm tabular-nums">
        {format(point.value)}
      </span>
      {point.signal ? (
        <span className="font-medium">{SIGNAL_TEXT[point.signal]}</span>
      ) : null}
    </div>
  )
}

/**
 * The control chart: readings in time order against the centre line (LC) and
 * the control limits (LSC / LIC, ±3σ), with the ±2σ zone shaded. The limits
 * are labelled on the line inside a margin built for the labels, so none is
 * clipped. A point a rule flagged is not only red: an out-of-control reading is
 * a diamond and a trending one a triangle, larger than the circles around it,
 * and the legend names each shape.
 */
export function ControlChart({ chart }: { chart: SpcChartDetail }) {
  const limits = chart.lastEvaluation?.limits ?? null
  const signals = signalSeverityByIndex(chart)
  const decimals = decimalsFor(limits?.sigma)
  const format = (value: number) => formatNumber(value, { decimals })

  const data: ChartPoint[] = chart.readings.map((reading, index) => ({
    index,
    date: reading.measuredAt,
    value: reading.value,
    signal: signals.get(index) ?? null,
  }))

  const values = data.map((point) => point.value)
  const rawLo = Math.min(...values, limits ? limits.lcl : Infinity)
  const rawHi = Math.max(...values, limits ? limits.ucl : -Infinity)
  const pad = (rawHi - rawLo || Math.abs(rawHi) || 1) * 0.12
  const domain: [number, number] = [rawLo - pad, rawHi + pad]

  // Where the baseline window ends: the limits come from the readings before it.
  const baselineWindow = chart.params?.baselineWindow
  const baselineEnd =
    baselineWindow != null &&
    baselineWindow > 1 &&
    baselineWindow < data.length &&
    limits
      ? data[baselineWindow - 1]?.date
      : undefined

  const outOfControl = data.filter((p) => p.signal === 'out_of_control').length
  const trending = data.filter((p) => p.signal === 'trending').length
  const summary = `Carta de controle de ${chart.parameter}: ${data.length} ${data.length === 1 ? 'leitura' : 'leituras'}${
    outOfControl + trending > 0
      ? `, ${outOfControl} fora de controle e ${trending} em tendência`
      : ', nenhuma com sinal'
  }.`

  if (data.length === 0) {
    return (
      <div className="flex h-[260px] items-center justify-center rounded-lg border border-dashed text-center text-muted-foreground text-sm">
        Nenhuma leitura registrada ainda.
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-3">
      <div role="img" aria-label={summary}>
        <ChartContainer
          config={chartConfig}
          className="aspect-auto h-[320px] w-full justify-stretch"
        >
          <LineChart
            data={data}
            margin={{ top: 14, right: 46, bottom: 4, left: 4 }}
          >
            <CartesianGrid
              vertical={false}
              strokeDasharray="3 3"
              stroke="var(--border)"
            />
            <XAxis
              dataKey="date"
              tickLine={false}
              axisLine={false}
              tickMargin={8}
              minTickGap={40}
              tickFormatter={(value) => formatInstant(value, 'day-month')}
              tick={{ fontSize: 11, fill: 'var(--muted-foreground)' }}
            />
            <YAxis
              tickLine={false}
              axisLine={false}
              tickMargin={6}
              width={decimals >= 5 ? 74 : decimals >= 3 ? 64 : 52}
              domain={domain}
              tickCount={6}
              tickFormatter={(value) => format(Number(value))}
              tick={{ fontSize: 11, fill: 'var(--muted-foreground)' }}
            />
            <ChartTooltip
              cursor={{ stroke: 'var(--border)' }}
              content={<ReadingTooltip format={format} />}
            />
            {limits ? (
              <ReferenceArea
                y1={limits.centerline - 2 * limits.sigma}
                y2={limits.centerline + 2 * limits.sigma}
                fill="var(--primary)"
                fillOpacity={0.07}
                ifOverflow="hidden"
              />
            ) : null}
            {baselineEnd ? (
              <ReferenceLine
                x={baselineEnd}
                stroke="var(--muted-foreground)"
                strokeDasharray="2 4"
                label={{
                  value: 'Fim da janela base',
                  position: 'insideTopRight',
                  fontSize: 10,
                  fill: 'var(--muted-foreground)',
                }}
              />
            ) : null}
            {limits ? (
              <ReferenceLine
                y={limits.ucl}
                stroke="var(--destructive)"
                strokeDasharray="6 4"
                strokeWidth={1.5}
                label={{
                  value: 'LSC',
                  position: 'right',
                  fontSize: 11,
                  fontWeight: 600,
                  fill: 'var(--destructive-foreground)',
                }}
              />
            ) : null}
            {limits ? (
              <ReferenceLine
                y={limits.centerline}
                stroke="var(--success)"
                strokeWidth={1.5}
                label={{
                  value: 'LC',
                  position: 'right',
                  fontSize: 11,
                  fontWeight: 600,
                  fill: 'var(--success-foreground)',
                }}
              />
            ) : null}
            {limits ? (
              <ReferenceLine
                y={limits.lcl}
                stroke="var(--destructive)"
                strokeDasharray="6 4"
                strokeWidth={1.5}
                label={{
                  value: 'LIC',
                  position: 'right',
                  fontSize: 11,
                  fontWeight: 600,
                  fill: 'var(--destructive-foreground)',
                }}
              />
            ) : null}
            <Line
              type="linear"
              dataKey="value"
              stroke="var(--primary)"
              strokeWidth={1.75}
              dot={ReadingDot}
              activeDot={{ r: 5, stroke: 'var(--background)', strokeWidth: 2 }}
              isAnimationActive={false}
            />
          </LineChart>
        </ChartContainer>
      </div>

      <ul
        aria-label="Legenda da carta"
        className="flex flex-wrap gap-x-5 gap-y-2 text-muted-foreground text-xs"
      >
        <LegendItem
          glyph={
            <svg width="22" height="10" aria-hidden>
              <line
                x1="0"
                y1="5"
                x2="22"
                y2="5"
                stroke="var(--primary)"
                strokeWidth="1.75"
              />
              <circle cx="11" cy="5" r="3" fill="var(--primary)" />
            </svg>
          }
        >
          Leitura
        </LegendItem>
        {limits ? (
          <>
            <LegendItem
              glyph={
                <svg width="22" height="10" aria-hidden>
                  <line
                    x1="0"
                    y1="5"
                    x2="22"
                    y2="5"
                    stroke="var(--destructive)"
                    strokeWidth="1.5"
                    strokeDasharray="5 3"
                  />
                </svg>
              }
            >
              LSC e LIC: limites de controle (±3σ)
            </LegendItem>
            <LegendItem
              glyph={
                <svg width="22" height="10" aria-hidden>
                  <line
                    x1="0"
                    y1="5"
                    x2="22"
                    y2="5"
                    stroke="var(--success)"
                    strokeWidth="1.5"
                  />
                </svg>
              }
            >
              LC: linha central
            </LegendItem>
            <LegendItem
              glyph={
                <svg width="22" height="10" aria-hidden>
                  <rect
                    x="0"
                    y="1"
                    width="22"
                    height="8"
                    rx="1.5"
                    fill="var(--primary)"
                    fillOpacity="0.12"
                  />
                </svg>
              }
            >
              Faixa ±2σ
            </LegendItem>
          </>
        ) : null}
        {outOfControl > 0 ? (
          <LegendItem
            glyph={
              <svg width="14" height="14" aria-hidden>
                <polygon points="7,0 14,7 7,14 0,7" fill="var(--destructive)" />
              </svg>
            }
          >
            Fora de controle ({outOfControl})
          </LegendItem>
        ) : null}
        {trending > 0 ? (
          <LegendItem
            glyph={
              <svg width="14" height="14" aria-hidden>
                <polygon points="7,0 14,13 0,13" fill="var(--warning)" />
              </svg>
            }
          >
            Tendência ({trending})
          </LegendItem>
        ) : null}
      </ul>
    </div>
  )
}

function LegendItem({
  glyph,
  children,
}: {
  glyph: ReactNode
  children: ReactNode
}) {
  return (
    <li className="flex items-center gap-1.5">
      {glyph}
      <span>{children}</span>
    </li>
  )
}
