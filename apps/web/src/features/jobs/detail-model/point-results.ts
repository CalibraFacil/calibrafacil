import { t } from '@lingui/core/macro'
import {
  formatCoverageFactor,
  formatEffectiveDegreesOfFreedom,
  formatExpandedUncertainty,
  formatNominalPoint,
  formatOnReportGrid,
  formatReading,
  reportGrid,
  readReportValue,
  resolutionDecimalPlaces,
  signOfDecimal,
  type ReportGrid,
} from '@calibra-facil/shared/decimal'

import {
  pointColumnKeyOf,
  preferredResultSet,
  resultValueOutput,
  type ReportedOutput,
} from '@calibra-facil/shared/measurement-report'
import { alignDecimalColumn } from '@/components/record/decimal-align'
import { formatPointLabel, formatReviewValue } from './display'
import type { AdjustmentSummaryRow, ReviewMethodField } from './types'
import {
  AS_LEFT_FIRST,
  reportedRowSet,
  type RecordResults,
} from './reported-results'
import type { JobPointDecision } from './verdict'

type PointResultColumn = {
  key: string
  label: string
  unit?: string
  numeric: boolean
}

type PointResultRow = {
  key: string
  cells: Record<string, string>
  decision?: JobPointDecision
}

export type PointResultsTable = {
  columns: PointResultColumn[]
  rows: PointResultRow[]
}

type PointResultsInput = {
  dataFields: ReadonlyArray<ReviewMethodField>
  record: RecordResults
  displayData: Record<string, unknown> | null | undefined
  displayUnitFor: (unit?: string | null) => string | undefined
  adjustmentRows: ReadonlyArray<AdjustmentSummaryRow>
  pointDecisions: ReadonlyArray<JobPointDecision>
  assetResolution?: number | null
}

function rowsOf(value: unknown): Record<string, unknown>[] {
  if (!Array.isArray(value)) return []
  return value.flatMap((row) =>
    row && typeof row === 'object' && !Array.isArray(row)
      ? [Object.fromEntries(Object.entries(row))]
      : [],
  )
}

function formatCoverage(value: unknown): string {
  return formatCoverageFactor(value) ?? '-'
}

function formatUncertainty(value: unknown): string {
  return formatExpandedUncertainty(value) ?? formatReviewValue(value)
}

function onGrid(value: unknown, grid: ReportGrid | null): string {
  if (grid === null) return formatReviewValue(value)
  return formatOnReportGrid(value, grid) ?? formatReviewValue(value)
}

function reading(
  value: unknown,
  resolution: unknown,
  grid: ReportGrid | null,
): string {
  if (resolution == null && grid === null) return formatReviewValue(value)
  return formatReading(value, { resolution, grid }) ?? formatReviewValue(value)
}

function signed(formatted: string, value: unknown): string {
  const exact = readReportValue(value)
  if (
    exact == null ||
    signOfDecimal(exact) <= 0 ||
    /^[0,.]+$/.test(formatted)
  ) {
    return formatted
  }
  return `+${formatted}`
}

export function alignColumnDecimals(
  table: PointResultsTable,
): PointResultsTable {
  const aligned = new Map<string, ReadonlyArray<string>>()
  for (const column of table.columns) {
    if (!column.numeric) continue
    const cells = table.rows.map((row) => row.cells[column.key] ?? '')
    const padded = alignDecimalColumn(cells)
    if (padded !== cells) aligned.set(column.key, padded)
  }
  if (aligned.size === 0) return table
  return {
    columns: table.columns,
    rows: table.rows.map((row, index) => {
      const cells = { ...row.cells }
      for (const [key, column] of aligned) {
        if (cells[key] !== undefined) cells[key] = column[index] ?? cells[key]
      }
      return { ...row, cells }
    }),
  }
}

export function buildPointResults(
  input: PointResultsInput,
): PointResultsTable | null {
  const table = buildPointResultsRaw(input)
  return table ? alignColumnDecimals(table) : null
}

function buildPointResultsRaw(
  input: PointResultsInput,
): PointResultsTable | null {
  const decisions = new Map(
    input.pointDecisions.map((decision) => [decision.key, decision]),
  )
  if (input.adjustmentRows.length > 0) {
    return adjustmentPointResults(input, decisions)
  }

  const record = input.record
  const set =
    reportedRowSet(record) ??
    preferredResultSet(
      record.sets,
      AS_LEFT_FIRST,
      (candidate) =>
        candidate.tableKey !== null && resultValueOutput(candidate) !== null,
    )
  if (!set || set.tableKey === null) return null
  const outputs = set.outputs
  const series = (output: ReportedOutput | null | undefined) =>
    output ? record.valuesOf(output) : []
  const uncertaintyValues = series(outputs.expanded_uncertainty)
  const count = Math.max(
    uncertaintyValues.length,
    series(resultValueOutput(set)).length,
  )
  if (count === 0) return null

  const table = input.dataFields.find((field) => field.key === set.tableKey)
  if (!table) return null
  const rows = rowsOf(input.displayData?.[table.key])
  if (rows.length !== count) return null
  const columns = table.columns ?? []
  const pointKey = pointColumnKeyOf(table)
  const pointColumn = columns.find((column) => column.key === pointKey)
  const indicationColumns = columns.filter(
    (column) => column.quantityKind === 'indication',
  )
  const [singleIndication] =
    indicationColumns.length === 1 ? indicationColumns : []
  const resolutionColumn = columns.find(
    (column) => column.quantityKind === 'resolution',
  )
  const resolutionOf = (row: Record<string, unknown>) => {
    if (!resolutionColumn) return null
    const value = row[resolutionColumn.key]
    return resolutionDecimalPlaces(value) === null ? null : value
  }
  const pointUnit = input.displayUnitFor(pointColumn?.unit) ?? undefined
  const unitOf = (output: ReportedOutput | undefined) =>
    input.displayUnitFor(output?.unit)

  const computed = (output: ReportedOutput | undefined) =>
    output && series(output).length === count ? output : undefined
  const referenceOutput = computed(outputs.reference_value)
  const indicationOutput = computed(outputs.mean_indication)
  const errorOutput = computed(outputs.primary_result)
  const measuredOutput = computed(outputs.measured_value)
  const factorOutput = outputs.coverage_factor
  const dofOutput = outputs.effective_degrees_of_freedom
  const referenceValues = series(referenceOutput)
  const indicationValues = series(indicationOutput)
  const errorValues = series(errorOutput)
  const measuredValues = series(measuredOutput)
  const factorValues = series(factorOutput)
  const dofValues = series(dofOutput)

  const outColumns: PointResultColumn[] = [
    { key: 'point', label: t`Ponto`, numeric: false },
  ]
  if (referenceOutput) {
    outColumns.push({
      key: 'reference',
      label: t`Referência`,
      unit: unitOf(referenceOutput),
      numeric: true,
    })
  }
  if (indicationOutput || singleIndication) {
    outColumns.push({
      key: 'indication',
      label: t`Indicação`,
      unit: indicationOutput
        ? unitOf(indicationOutput)
        : input.displayUnitFor(singleIndication?.unit),
      numeric: true,
    })
  }
  if (measuredOutput) {
    outColumns.push({
      key: 'measured',
      label: t`Valor medido`,
      unit: unitOf(measuredOutput),
      numeric: true,
    })
  }
  if (errorOutput) {
    outColumns.push({
      key: 'error',
      label: t`Erro E`,
      unit: unitOf(errorOutput),
      numeric: true,
    })
  }
  if (outputs.expanded_uncertainty) {
    outColumns.push({
      key: 'uncertainty',
      label: t`Incerteza U`,
      unit: unitOf(outputs.expanded_uncertainty),
      numeric: true,
    })
  }
  if (factorValues.length === count) {
    outColumns.push({ key: 'k', label: 'k', numeric: true })
  }
  if (dofValues.length === count) {
    outColumns.push({ key: 'dof', label: 'ν_eff', numeric: true })
  }

  return {
    columns: outColumns,
    rows: rows.map((row, index) => {
      const uncertaintyValue = uncertaintyValues[index]
      const grid = reportGrid(uncertaintyValue)
      const pointText = pointKey
        ? formatNominalPoint(row[pointKey], {
            resolution: resolutionOf(row) ?? input.assetResolution,
            grid,
          })
        : null
      const pointLabel =
        pointText === null
          ? `${index + 1}`
          : `${pointText}${pointUnit ? ` ${pointUnit}` : ''}`
      const cells: Record<string, string> = { point: pointLabel }
      if (referenceOutput)
        cells.reference = onGrid(referenceValues[index], grid)
      if (indicationOutput) {
        cells.indication = onGrid(indicationValues[index], grid)
      } else if (singleIndication) {
        cells.indication = reading(
          row[singleIndication.key],
          resolutionOf(row),
          grid,
        )
      }
      if (measuredOutput) cells.measured = onGrid(measuredValues[index], grid)
      if (errorOutput) {
        const error = errorValues[index]
        cells.error = signed(onGrid(error, grid), error)
      }
      if (outputs.expanded_uncertainty) {
        cells.uncertainty = formatUncertainty(uncertaintyValue)
      }
      if (factorValues.length === count) {
        cells.k = formatCoverage(factorValues[index])
      }
      if (dofValues.length === count) {
        cells.dof = formatEffectiveDegreesOfFreedom(dofValues[index]) ?? '-'
      }
      return { key: String(index), cells }
    }),
  }
}

function adjustmentPointResults(
  input: PointResultsInput,
  decisions: ReadonlyMap<string, JobPointDecision>,
): PointResultsTable {
  const unit = input.displayUnitFor('g')
  const hasAfter = input.adjustmentRows.some((row) => row.afterError != null)
  const columns: PointResultColumn[] = [
    { key: 'point', label: t`Ponto`, unit, numeric: true },
    { key: 'before', label: t`Erro antes`, unit, numeric: true },
  ]
  if (hasAfter) {
    columns.push({ key: 'after', label: t`Erro após`, unit, numeric: true })
  }
  columns.push({
    key: 'uncertainty',
    label: t`Incerteza U`,
    unit,
    numeric: true,
  })
  if (decisions.size > 0) {
    columns.push({ key: 'decision', label: t`Veredito`, numeric: false })
  }
  return {
    columns,
    rows: input.adjustmentRows.map((row) => {
      const uncertainty = hasAfter
        ? row.afterUncertainty
        : row.beforeUncertainty
      const decision = decisions.get(row.key)
      const beforeError = onGrid(
        row.beforeError,
        reportGrid(row.beforeUncertainty),
      )
      const afterError = onGrid(
        row.afterError,
        reportGrid(row.afterUncertainty),
      )
      return {
        key: row.key,
        cells: {
          point: formatPointLabel(row.point, {
            resolution: input.assetResolution,
            uncertainty,
          }),
          before: signed(beforeError, row.beforeError),
          after: signed(afterError, row.afterError),
          uncertainty: formatUncertainty(uncertainty),
          decision: decision?.label ?? '',
        },
        ...(decision ? { decision } : {}),
      }
    }),
  }
}
