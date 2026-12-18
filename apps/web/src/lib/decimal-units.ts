import {
  UNIT_REGISTRY,
  canonicalUnitFor,
  normalizeUnitToken,
  unitKind,
  type MethodFormulaLike,
  type MethodInputFieldLike,
} from '@calibra-facil/shared/units'
import { toRecord } from '@calibra-facil/shared/record'

import {
  addExact,
  divideExact,
  exactDecimalOf,
  multiplyExact,
  negateExact,
  parseExactDecimal,
  plainDecimalText,
  type ExactDecimal,
} from './exact-decimal'

export type ConversionMode = 'absolute' | 'delta'

const MAX_EXACT_SIGNIFICANT_DIGITS = 14

const DELTA_QUANTITY_KINDS: ReadonlySet<string> = new Set([
  'correction',
  'error',
  'deviation',
  'tolerance',
  'uncertainty',
  'resolution',
  'drift',
  'span',
])

function conversionModeFor(
  quantityKind: string | null | undefined,
): ConversionMode {
  return quantityKind && DELTA_QUANTITY_KINDS.has(quantityKind)
    ? 'delta'
    : 'absolute'
}

function exactConstant(value: number): ExactDecimal | null {
  const text = String(value)
  const digits = text.replace(/^-/, '').replace(/e.*$/i, '').replace('.', '')
  if (digits.replace(/^0+/, '').length > MAX_EXACT_SIGNIFICANT_DIGITS) {
    return null
  }
  return parseExactDecimal(text)
}

type ExactUnit = { factor: ExactDecimal; offset: ExactDecimal }

function exactUnit(unit: unknown): ExactUnit | null {
  const token = normalizeUnitToken(unit)
  if (!token) return null
  const definition = UNIT_REGISTRY[token].toCanonical
  const factor = exactConstant(definition.factor)
  const offset = exactConstant('offset' in definition ? definition.offset : 0)
  return factor && offset ? { factor, offset } : null
}

export function convertDecimal(
  value: unknown,
  fromUnit: unknown,
  toUnit: unknown,
  mode: ConversionMode,
): string | null {
  const exact = exactDecimalOf(value)
  if (exact === null) return null
  const fromKind = unitKind(fromUnit)
  if (fromKind === null || fromKind !== unitKind(toUnit)) return null
  const from = exactUnit(fromUnit)
  const to = exactUnit(toUnit)
  if (!from || !to) return null
  const scaled = multiplyExact(exact, from.factor)
  const canonical = mode === 'delta' ? scaled : addExact(scaled, from.offset)
  const shifted =
    mode === 'delta' ? canonical : addExact(canonical, negateExact(to.offset))
  const result = divideExact(shifted, to.factor)
  return result === null ? null : plainDecimalText(result)
}

export function hasExactConversion(unit: unknown): boolean {
  return exactUnit(unit) !== null
}

export function exactDisplayUnit(
  baseUnit: string | null | undefined,
  literalUnit: string | null | undefined,
): string | undefined {
  const baseKind = unitKind(baseUnit)
  if (
    baseUnit &&
    baseKind &&
    baseKind === unitKind(literalUnit) &&
    hasExactConversion(baseUnit)
  ) {
    return baseUnit
  }
  return literalUnit ?? undefined
}

type Direction = 'storage' | 'display'

function convertField(
  value: unknown,
  baseUnit: string,
  canonical: string,
  mode: ConversionMode,
  direction: Direction,
): unknown {
  const converted =
    direction === 'storage'
      ? convertDecimal(value, baseUnit, canonical, mode)
      : convertDecimal(value, canonical, baseUnit, mode)
  return converted ?? value
}

function convertMethodData(
  data: Record<string, unknown>,
  fields: readonly MethodInputFieldLike[],
  baseUnit: string | null | undefined,
  direction: Direction,
): Record<string, unknown> {
  const baseKind = unitKind(baseUnit)
  if (!baseUnit || !baseKind || fields.length === 0) return data
  if (!hasExactConversion(baseUnit)) return data
  const canonical = canonicalUnitFor(baseKind)
  const next: Record<string, unknown> = { ...data }

  for (const field of fields) {
    if (field.source === 'asset_spec') continue
    const raw = data[field.key]
    if (raw === undefined) continue

    if (field.type === 'number' && unitKind(field.unit) === baseKind) {
      next[field.key] = convertField(
        raw,
        baseUnit,
        canonical,
        conversionModeFor(field.quantityKind),
        direction,
      )
      continue
    }

    if (field.type !== 'table' || !Array.isArray(raw) || !field.columns) {
      continue
    }
    const columns = field.columns
    next[field.key] = raw.map((row) => {
      if (!row || typeof row !== 'object') return row
      const nextRow = toRecord(row)
      for (const column of columns) {
        if (unitKind(column.unit) !== baseKind) continue
        const cell = nextRow[column.key]
        if (cell === undefined || cell === null || cell === '') continue
        nextRow[column.key] = convertField(
          cell,
          baseUnit,
          canonical,
          conversionModeFor(column.quantityKind),
          direction,
        )
      }
      return nextRow
    })
  }
  return next
}

export function methodDataForStorage(
  data: Record<string, unknown>,
  fields: readonly MethodInputFieldLike[],
  baseUnit: string | null | undefined,
): Record<string, unknown> {
  return convertMethodData(data, fields, baseUnit, 'storage')
}

export function methodDataForDisplay(
  data: Record<string, unknown>,
  fields: readonly MethodInputFieldLike[],
  baseUnit: string | null | undefined,
): Record<string, unknown> {
  return convertMethodData(data, fields, baseUnit, 'display')
}

export function methodResultsForDisplay(
  results: Record<string, unknown>,
  formulas: readonly MethodFormulaLike[],
  baseUnit: string | null | undefined,
): Record<string, unknown> {
  const baseKind = unitKind(baseUnit)
  if (!baseUnit || !baseKind || formulas.length === 0) return results
  if (!hasExactConversion(baseUnit)) return results
  const canonical = canonicalUnitFor(baseKind)
  const units = new Map(formulas.map((formula) => [formula.outputKey, formula]))
  const display = (value: unknown): unknown =>
    Array.isArray(value)
      ? value.map(display)
      : (convertDecimal(value, canonical, baseUnit, 'absolute') ?? value)
  const next: Record<string, unknown> = { ...results }
  for (const [key, value] of Object.entries(results)) {
    const formula = units.get(key)
    if (!formula || unitKind(formula.unit) !== baseKind) continue
    next[key] = display(value)
  }
  return next
}
