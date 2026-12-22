import {
  canonicalDecimalText,
  formatAsRecorded,
  formatCoverageFactor,
  formatExpandedUncertainty,
  formatSharePercent,
  readReportValue,
  roundMeasurementForReport,
  roundParameterForReport,
  subtractDecimals,
} from '@calibra-facil/shared/decimal'
import {
  curveFitEquation,
  curveFitParameterSymbol,
  recordedFitResults,
} from '@calibra-facil/shared/measurement-report'
import { isRecord } from '@calibra-facil/shared/record'

export type FittedCurvePoint = {
  row: number
  x: number
  y: number
  fitted: number
  residual: number
  xText: string
  yText: string
  fittedText: string
  expandedUncertaintyText: string | null
  residualText: string
}

export type FittedCurveView = {
  key: string
  title: string
  equation: string
  uncertainty: 'stated' | 'residuals'
  xUnit: string | null
  unit: string | null
  parameters: { symbol: string; value: string; standardUncertainty: string }[]
  powers: { power: number; value: number }[]
  center: number
  points: FittedCurvePoint[]
  range: { low: string; high: string } | null
  coverageFactor: string | null
  degreesOfFreedom: string | null
  chiSquared: string | null
  scatter: string | null
  largestSharedShare: string | null
}

type Declaration = {
  key: string
  label: string
  uncertainty: 'stated' | 'residuals'
  center: string | null
  xUnit: string | null
  outputUnit: string | null
}

function text(value: unknown): string | null {
  return typeof value === 'string' && value.length > 0 ? value : null
}

function declarationsOf(curveFits: unknown): Declaration[] {
  if (!Array.isArray(curveFits)) return []
  return curveFits.flatMap((fit: unknown) => {
    if (!isRecord(fit)) return []
    const key = text(fit.key)
    const uncertainty =
      fit.uncertainty === 'stated' || fit.uncertainty === 'residuals'
        ? fit.uncertainty
        : null
    if (key === null || uncertainty === null) return []
    return [
      {
        key,
        label: text(fit.label) ?? key,
        uncertainty,
        center:
          typeof fit.center === 'number'
            ? String(fit.center)
            : text(fit.center),
        xUnit: text(fit.xUnit),
        outputUnit: text(fit.outputUnit),
      },
    ]
  })
}

function exactNumber(value: string | null): number {
  return value === null ? Number.NaN : Number(value)
}

function difference(left: string, right: string): string | null {
  const a = readReportValue(left)
  const b = readReportValue(right)
  return a === null || b === null
    ? null
    : canonicalDecimalText(subtractDecimals(a, b))
}

function scatterText(
  deviation: string | undefined,
  unit: string | null,
): string | null {
  const text = formatExpandedUncertainty(deviation)
  if (text === null) return null
  return unit ? `${text} ${unit}` : text
}

export function buildFittedCurves(
  curveFits: unknown,
  results: Readonly<Record<string, unknown>> | null | undefined,
): FittedCurveView[] {
  const declared = declarationsOf(curveFits)
  return recordedFitResults(results).flatMap((result) => {
    const fit = declared.find((item) => item.key === result.key)
    if (!fit) return []
    const atPoints = result.predictions.filter((item) => item.atPoint)
    const center = readReportValue(fit.center ?? '0')
    const centerText =
      center === null || center.coefficient === 0n
        ? null
        : formatAsRecorded(fit.center)
    let largestShare: number | null = null
    let largestShareText: string | null = null
    const points = result.points.flatMap((point, index) => {
      const prediction = atPoints[index]
      if (!prediction) return []
      const residual = difference(point.y, prediction.value)
      const rounded = roundMeasurementForReport(
        prediction.value,
        prediction.expandedUncertainty,
      )
      const share = exactNumber(point.sharedVariance)
      if (
        Number.isFinite(share) &&
        (largestShare === null || share > largestShare)
      ) {
        largestShare = share
        largestShareText = point.sharedVariance
      }
      return [
        {
          row: point.row,
          x: Number(point.x),
          y: Number(point.y),
          fitted: Number(prediction.value),
          residual: Number(residual ?? Number.NaN),
          xText: formatAsRecorded(point.x) ?? point.x,
          yText: formatAsRecorded(point.y) ?? point.y,
          fittedText: rounded?.value ?? prediction.value,
          expandedUncertaintyText: rounded?.uncertainty ?? null,
          residualText:
            rounded === null || residual === null
              ? (residual ?? '')
              : (roundMeasurementForReport(
                  residual,
                  prediction.expandedUncertainty,
                )?.value ?? residual),
        },
      ]
    })
    return [
      {
        key: result.key,
        title: fit.label,
        equation: curveFitEquation(
          result.parameters.map((parameter) => parameter.power),
          centerText,
        ),
        uncertainty: fit.uncertainty,
        xUnit: fit.xUnit,
        unit: fit.outputUnit,
        parameters: result.parameters.flatMap((parameter) => {
          const rounded = roundParameterForReport(
            parameter.value,
            parameter.standardUncertainty,
          )
          return rounded
            ? [
                {
                  symbol: curveFitParameterSymbol(parameter.power),
                  value: rounded.value,
                  standardUncertainty: rounded.standardUncertainty,
                },
              ]
            : []
        }),
        powers: result.parameters.map((parameter) => ({
          power: parameter.power,
          value: Number(parameter.value),
        })),
        center: Number(fit.center ?? '0'),
        points,
        range: result.range
          ? {
              low: formatAsRecorded(result.range.low) ?? result.range.low,
              high: formatAsRecorded(result.range.high) ?? result.range.high,
            }
          : null,
        coverageFactor: formatCoverageFactor(atPoints[0]?.coverageFactor),
        degreesOfFreedom: result.residualDegreesOfFreedom,
        chiSquared: result.residualSumOfSquares,
        scatter: scatterText(result.refit?.standardDeviation, fit.outputUnit),
        largestSharedShare:
          largestShareText === null
            ? null
            : formatSharePercent(largestShareText),
      },
    ]
  })
}

export function fittedCurveValueAt(
  curve: Pick<FittedCurveView, 'powers' | 'center'>,
  x: number,
): number {
  return curve.powers.reduce(
    (sum, { power, value }) => sum + value * (x - curve.center) ** power,
    0,
  )
}
