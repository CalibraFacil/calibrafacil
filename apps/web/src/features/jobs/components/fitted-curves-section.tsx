import { t } from '@lingui/core/macro'
import {
  CartesianGrid,
  ComposedChart,
  Line,
  ReferenceLine,
  Scatter,
  ScatterChart,
  XAxis,
  YAxis,
} from 'recharts'

import { formatNumber } from '@calibra-facil/shared/format'
import { ChartContainer, type ChartConfig } from '@calibra-facil/ui/chart'
import {
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@calibra-facil/ui/table'
import { TableFrame } from '@calibra-facil/ui/table-frame'

import {
  fittedCurveValueAt,
  type FittedCurveView,
} from '@/features/jobs/detail-model/fitted-curves'

const CURVE_SAMPLES = 48

function withUnit(label: string, unit: string | null) {
  return unit ? `${label} (${unit})` : label
}

function roundUp(value: number) {
  const step = 10 ** (Math.floor(Math.log10(value)) - 1)
  return Math.ceil(value / step) * step
}

function axisFormat(values: readonly number[]) {
  const span =
    Math.max(...values.map(Math.abs)) || Math.abs(values[0] ?? 0) || 1
  const decimals = Math.min(8, Math.max(0, 2 - Math.floor(Math.log10(span))))
  return (value: number) => formatNumber(value, { decimals })
}

function CurveChart({ curve }: { curve: FittedCurveView }) {
  const xs = curve.points.map((point) => point.x)
  const low = Math.min(...xs)
  const high = Math.max(...xs)
  const samples = Array.from({ length: CURVE_SAMPLES + 1 }, (_, index) => {
    const x = low + ((high - low) * index) / CURVE_SAMPLES
    return { x, fitted: fittedCurveValueAt(curve, x) }
  })
  const ys = [
    ...curve.points.map((point) => point.y),
    ...samples.map((sample) => sample.fitted),
  ]
  const xFormat = axisFormat(xs)
  const yFormat = axisFormat(ys)
  const config: ChartConfig = {
    y: { label: t`Ponto`, color: 'var(--primary)' },
    fitted: { label: t`Curva`, color: 'var(--muted-foreground)' },
  }
  const pointCount = curve.points.length
  return (
    <div
      role="img"
      aria-label={t`${curve.title}: ${pointCount} pontos e a curva ${curve.equation}.`}
    >
      <ChartContainer
        config={config}
        className="aspect-auto h-[260px] w-full justify-stretch"
      >
        <ComposedChart margin={{ top: 12, right: 16, bottom: 4, left: 4 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
          <XAxis
            type="number"
            dataKey="x"
            domain={[low, high]}
            tickLine={false}
            axisLine={false}
            tickMargin={8}
            tickFormatter={(value) => xFormat(Number(value))}
            tick={{ fontSize: 11, fill: 'var(--muted-foreground)' }}
          />
          <YAxis
            type="number"
            tickLine={false}
            axisLine={false}
            width={72}
            tickFormatter={(value) => yFormat(Number(value))}
            tick={{ fontSize: 11, fill: 'var(--muted-foreground)' }}
          />
          <Line
            data={samples}
            dataKey="fitted"
            type="linear"
            dot={false}
            stroke="var(--muted-foreground)"
            strokeWidth={1.5}
            isAnimationActive={false}
          />
          <Scatter
            data={curve.points}
            dataKey="y"
            fill="var(--primary)"
            isAnimationActive={false}
          />
        </ComposedChart>
      </ChartContainer>
    </div>
  )
}

function ResidualChart({ curve }: { curve: FittedCurveView }) {
  const xs = curve.points.map((point) => point.x)
  const residuals = curve.points.map((point) => point.residual)
  const bound = roundUp(Math.max(...residuals.map(Math.abs)) * 1.2 || 1)
  const xFormat = axisFormat(xs)
  const yFormat = axisFormat(residuals)
  const config: ChartConfig = {
    residual: { label: t`Resíduo`, color: 'var(--primary)' },
  }
  return (
    <div
      role="img"
      aria-label={t`Resíduos de ${curve.title}: o ponto menos o valor da curva, em cada ponto.`}
    >
      <ChartContainer
        config={config}
        className="aspect-auto h-[140px] w-full justify-stretch"
      >
        <ScatterChart margin={{ top: 8, right: 16, bottom: 4, left: 4 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
          <XAxis
            type="number"
            dataKey="x"
            domain={[Math.min(...xs), Math.max(...xs)]}
            tickLine={false}
            axisLine={false}
            tickMargin={8}
            tickFormatter={(value) => xFormat(Number(value))}
            tick={{ fontSize: 11, fill: 'var(--muted-foreground)' }}
          />
          <YAxis
            type="number"
            dataKey="residual"
            domain={[-bound, bound]}
            ticks={[-bound, -bound / 2, 0, bound / 2, bound]}
            tickLine={false}
            axisLine={false}
            width={72}
            tickFormatter={(value) => yFormat(Number(value))}
            tick={{ fontSize: 11, fill: 'var(--muted-foreground)' }}
          />
          <ReferenceLine y={0} stroke="var(--muted-foreground)" />
          <Scatter
            data={curve.points}
            fill="var(--primary)"
            isAnimationActive={false}
          />
        </ScatterChart>
      </ChartContainer>
    </div>
  )
}

function uncertaintyText(curve: FittedCurveView): string {
  const nu = curve.degreesOfFreedom ?? ''
  if (curve.uncertainty === 'residuals') {
    return t`A incerteza vem da dispersão dos pontos em torno da curva, com ${nu} graus de liberdade.`
  }
  if (curve.scatter !== null) {
    const s = curve.scatter
    return t`Os pontos se dispersam em torno da curva mais do que as suas incertezas explicam: o desvio-padrão dessa dispersão, s = ${s}, foi combinado com a incerteza de cada ponto, cada ponto pesa o inverso do quadrado do resultado, e a curva foi ajustada de novo, como o certificado diz (${nu} graus de liberdade). Se s for grande diante das incertezas dos pontos, outro grau pode descrever melhor os pontos.`
  }
  return t`Cada ponto pesa o inverso do quadrado da sua incerteza, e o teste qui-quadrado passa: a curva descreve os pontos dentro das suas incertezas (${nu} graus de liberdade).`
}

export function FittedCurve({ curve }: { curve: FittedCurveView }) {
  const share = curve.largestSharedShare
  const unitText = curve.xUnit ? ` ${curve.xUnit}` : ''
  const low = `${curve.range?.low ?? ''}${unitText}`
  const high = `${curve.range?.high ?? ''}${unitText}`
  const k = curve.coverageFactor ?? ''
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-1">
        <p className="font-medium text-sm">{curve.title}</p>
        <p className="font-mono text-sm">{curve.equation}</p>
        <p className="max-w-3xl text-pretty text-muted-foreground text-sm">
          {t`Vale de ${low} a ${high}.`} {uncertaintyText(curve)}
          {share === null
            ? null
            : ` ${t`Até ${share} % da variância de um ponto vem das influências que os pontos partilham. O ajuste pondera os pontos como independentes, e as incertezas da curva somam de volta essa parte como totalmente correlacionada entre os pontos, sem a redução que o ajuste lhe dá.`}`}
        </p>
      </div>
      <CurveChart curve={curve} />
      <ResidualChart curve={curve} />
      <TableFrame label={t`Parâmetros da curva`} headerTint>
        <TableHeader>
          <TableRow>
            <TableHead>{t`Parâmetro`}</TableHead>
            <TableHead className="text-end">
              {t({ message: 'Valor', context: 'value of a fitted parameter' })}
            </TableHead>
            <TableHead className="text-end">{t`Incerteza-padrão`}</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {curve.parameters.map((parameter) => (
            <TableRow key={parameter.symbol}>
              <TableCell className="font-mono">{parameter.symbol}</TableCell>
              <TableCell className="text-end font-mono tabular-nums">
                {parameter.value}
              </TableCell>
              <TableCell className="text-end font-mono tabular-nums">
                {parameter.standardUncertainty}
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </TableFrame>
      <TableFrame label={t`A curva nos pontos de calibração`} headerTint>
        <TableHeader>
          <TableRow>
            <TableHead className="text-end">
              {withUnit(t`x`, curve.xUnit)}
            </TableHead>
            <TableHead className="text-end">
              {withUnit(t`y`, curve.unit)}
            </TableHead>
            <TableHead className="text-end">
              {withUnit(t`Curva`, curve.unit)}
            </TableHead>
            <TableHead className="text-end">
              {withUnit(t`U (k = ${k})`, curve.unit)}
            </TableHead>
            <TableHead className="text-end">
              {withUnit(t`Resíduo`, curve.unit)}
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {curve.points.map((point) => (
            <TableRow key={point.row}>
              <TableCell className="text-end font-mono tabular-nums">
                {point.xText}
              </TableCell>
              <TableCell className="text-end font-mono tabular-nums">
                {point.yText}
              </TableCell>
              <TableCell className="text-end font-mono tabular-nums">
                {point.fittedText}
              </TableCell>
              <TableCell className="text-end font-mono tabular-nums">
                {point.expandedUncertaintyText ?? '—'}
              </TableCell>
              <TableCell className="text-end font-mono tabular-nums">
                {point.residualText}
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </TableFrame>
    </div>
  )
}
