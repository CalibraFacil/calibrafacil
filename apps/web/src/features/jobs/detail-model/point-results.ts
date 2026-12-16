import { t } from '@lingui/core/macro'
import {
  formatCoverageFactorValue,
  formatExpandedUncertainty,
  formatNominalPoint,
  formatOnReportGrid,
  formatReading,
  reportGrid,
  resolutionDecimalPlaces,
  type ReportGrid,
} from '@calibra-facil/shared/measurement-report'
import { parseNumericValue } from '@calibra-facil/shared/units'

import { alignDecimalColumn } from '@/components/record/decimal-align'
import { formatPointLabel, formatReviewValue } from './display'
import type {
  AdjustmentSummaryRow,
  ReviewFormula,
  ReviewMethodColumn,
  ReviewMethodField,
} from './types'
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
  formulas: ReadonlyArray<ReviewFormula>
  displayData: Record<string, unknown> | null | undefined
  displayResults: Record<string, unknown> | null | undefined
  displayUnitFor: (unit?: string | null) => string | undefined
  adjustmentRows: ReadonlyArray<AdjustmentSummaryRow>
  pointDecisions: ReadonlyArray<JobPointDecision>
  assetResolution?: number | null
}

const ERROR_KEYS = ['erro_indicacao_apos', 'erro', 'erro_indicacao'] as const

const UNCERTAINTY_KEYS = [
  { u: 'incerteza_expandida_apos', k: 'fator_k_apos' },
  { u: 'u_expandida', k: 'fator_k' },
  { u: 'incerteza_expandida_antes', k: 'fator_k_antes' },
] as const

const NOMINAL_KEYS = new Set([
  'ponto',
  'nominal',
  'carga_nominal',
  'valor_nominal',
])

function rowsOf(value: unknown): Record<string, unknown>[] {
  if (!Array.isArray(value)) return []
  return value.flatMap((row) =>
    row && typeof row === 'object' && !Array.isArray(row)
      ? [Object.fromEntries(Object.entries(row))]
      : [],
  )
}

function listOf(value: unknown): unknown[] {
  return Array.isArray(value) ? value : []
}

function formatCoverage(value: unknown): string {
  return formatCoverageFactorValue(parseNumericValue(value)) ?? '-'
}

function formatUncertainty(value: unknown): string {
  return (
    formatExpandedUncertainty(parseNumericValue(value)) ??
    formatReviewValue(value)
  )
}

function onGrid(value: unknown, grid: ReportGrid | null): string {
  const parsed = parseNumericValue(value)
  if (grid === null || parsed === null) return formatReviewValue(value)
  return formatOnReportGrid(parsed, grid) ?? formatReviewValue(value)
}

function reading(
  value: unknown,
  resolution: number | null,
  grid: ReportGrid | null,
): string {
  const parsed = parseNumericValue(value)
  if (parsed === null || (resolution === null && grid === null)) {
    return formatReviewValue(value)
  }
  return formatReading(parsed, { resolution, grid }) ?? formatReviewValue(value)
}

function signed(formatted: string, value: unknown): string {
  const parsed = parseNumericValue(value)
  if (parsed == null || parsed <= 0 || /^[0,.]+$/.test(formatted)) {
    return formatted
  }
  return `+${formatted}`
}

function findColumn(
  columns: ReadonlyArray<ReviewMethodColumn>,
  exact: ReadonlyArray<string>,
  contains: string,
): ReviewMethodColumn | undefined {
  return (
    columns.find((column) => exact.includes(column.key)) ??
    columns.find(
      (column) =>
        column.type === 'number' &&
        column.key.includes(contains) &&
        !/^(k|u)_|incerteza|fator/.test(column.key),
    )
  )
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

  const results = input.displayResults ?? {}
  const uncertainty = UNCERTAINTY_KEYS.find(
    ({ u }) => listOf(results[u]).length > 0,
  )
  const errorKey = ERROR_KEYS.find((key) => listOf(results[key]).length > 0)
  const count = listOf(
    uncertainty ? results[uncertainty.u] : errorKey ? results[errorKey] : null,
  ).length
  if (count === 0) return null

  const table = input.dataFields.find(
    (field) =>
      field.type === 'table' &&
      rowsOf(input.displayData?.[field.key]).length === count,
  )
  if (!table) return null
  const rows = rowsOf(input.displayData?.[table.key])
  const columns = table.columns ?? []
  const nominal = columns.find((column) => NOMINAL_KEYS.has(column.key))
  const reference = findColumn(
    columns,
    ['m_ref', 'valor_referencia', 'referencia', 'valor_padrao'],
    'ref',
  )
  const indication = findColumn(
    columns,
    ['indicacao', 'valor_indicado', 'leitura', 'media_leituras'],
    'indic',
  )
  const resolutionColumn = columns.find(
    (column) => column.quantityKind === 'resolution',
  )
  const resolutionOf = (row: Record<string, unknown>) => {
    if (!resolutionColumn) return null
    const value = parseNumericValue(row[resolutionColumn.key])
    return resolutionDecimalPlaces(value) === null ? null : value
  }
  const formulaUnit = (key: string | undefined) =>
    key
      ? input.displayUnitFor(
          input.formulas.find((formula) => formula.outputKey === key)?.unit,
        )
      : undefined
  const pointUnit =
    input.displayUnitFor((reference ?? indication ?? nominal)?.unit) ??
    undefined

  const outColumns: PointResultColumn[] = [
    { key: 'point', label: t`Ponto`, numeric: false },
  ]
  if (reference) {
    outColumns.push({
      key: 'reference',
      label: reference.key === 'm_ref' ? t`Massa de referência` : t`Referência`,
      unit: input.displayUnitFor(reference.unit),
      numeric: true,
    })
  }
  if (indication) {
    outColumns.push({
      key: 'indication',
      label: t`Indicação`,
      unit: input.displayUnitFor(indication.unit),
      numeric: true,
    })
  }
  if (errorKey) {
    outColumns.push({
      key: 'error',
      label: t`Erro E`,
      unit: formulaUnit(errorKey),
      numeric: true,
    })
  }
  if (uncertainty) {
    outColumns.push({
      key: 'uncertainty',
      label: t`Incerteza U`,
      unit: formulaUnit(uncertainty.u),
      numeric: true,
    })
    if (listOf(results[uncertainty.k]).length === count) {
      outColumns.push({ key: 'k', label: 'k', numeric: true })
    }
  }

  return {
    columns: outColumns,
    rows: rows.map((row, index) => {
      const pointValue = nominal
        ? row[nominal.key]
        : reference
          ? row[reference.key]
          : null
      const uncertaintyValue = uncertainty
        ? listOf(results[uncertainty.u])[index]
        : undefined
      const grid = reportGrid(parseNumericValue(uncertaintyValue))
      const pointText = formatNominalPoint(parseNumericValue(pointValue), {
        resolution: resolutionOf(row) ?? input.assetResolution,
        grid,
      })
      const pointLabel =
        pointText === null
          ? `${index + 1}`
          : `${pointText}${pointUnit ? ` ${pointUnit}` : ''}`
      const cells: Record<string, string> = { point: pointLabel }
      if (reference) cells.reference = onGrid(row[reference.key], grid)
      if (indication) {
        cells.indication = reading(row[indication.key], resolutionOf(row), grid)
      }
      if (errorKey) {
        const error = listOf(results[errorKey])[index]
        cells.error = signed(onGrid(error, grid), error)
      }
      if (uncertainty) {
        cells.uncertainty = formatUncertainty(uncertaintyValue)
        cells.k = formatCoverage(listOf(results[uncertainty.k])[index])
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
