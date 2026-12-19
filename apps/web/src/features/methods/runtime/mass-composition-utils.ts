import { t } from '@lingui/core/macro'
import {
  convertMassValue,
  isMassUnit,
  normalizeMassUnit,
  type MassUnit,
} from '@calibra-facil/shared/mass-units'
import {
  DECIMAL_ZERO,
  ENGINE_WORKING_PRECISION,
  absoluteDecimal,
  addDecimals,
  addRationals,
  canonicalDecimalText,
  decimalOfRational,
  divideRationals,
  exactDecimal,
  multiplyDecimals,
  rationalOfDecimal,
  toExactDecimal,
  type ExactDecimal,
  type ExactRational,
} from '@calibra-facil/shared/decimal'
import { toRecord } from '@calibra-facil/shared/record'

export { convertMassValue, isMassUnit, normalizeMassUnit, type MassUnit }

export interface MassCompositionTargetColumns {
  certifiedValue?: string
  compositionLabel?: string
  expandedUncertainty?: string
  expandedUncertaintySquares?: string
  standardUncertainty?: string
  maxError?: string
  drift?: string
  buoyancy?: string
}

export interface MassCompositionConfig {
  targetUnit?: MassUnit
  optionSource?: 'certified_values' | 'composition_profiles'
  targetColumns?: MassCompositionTargetColumns
  uncertaintyMode?:
    | 'expanded_rss'
    | 'expanded_arithmetic'
    | 'standard_arithmetic'
  quantityMode?: 'linear_per_item_then_rss' | 'profile_linear'
}

export interface MassCompositionItem {
  standardId: number
  standardIds?: number[]
  standardName: string
  certificateNumber: string
  certifiedValueIndex: number
  nominal: string
  authentication?: string | null
  quantity: number
  value: string
  uncertainty: string
  unit: string
  coverageFactor: number
  maxError?: string | null
  drift?: string | null
  buoyancy?: string | null
  compositionProfile?: boolean
  profileKey?: string | null
  profileClass?: string | null
  profileQuantityAvailable?: number | null
}

export interface MassCompositionValue {
  kind: 'mass_standard_composition'
  targetUnit: MassUnit
  label: string
  items: MassCompositionItem[]
  totals: {
    certifiedValue: string
    expandedUncertainty: string | null
    expandedUncertaintySquares: string | null
    standardUncertainty: string | null
    maxError: string | null
    drift: string | null
    buoyancy: string | null
  }
  warnings: string[]
}

export interface MassCompositionOption extends Omit<
  MassCompositionItem,
  'quantity'
> {
  optionLabel: string
}

export function isMassCompositionValue(
  value: unknown,
): value is MassCompositionValue {
  const record = toRecord(value)
  return (
    typeof value === 'object' &&
    value !== null &&
    record.kind === 'mass_standard_composition' &&
    Array.isArray(record.items)
  )
}

export function formatMassCompositionLabel(
  items: MassCompositionItem[],
): string {
  return items
    .map((item) =>
      item.compositionProfile
        ? `${item.quantity} x ${item.profileKey ?? item.nominal}`
        : `${item.quantity} x ${item.nominal} ${item.standardName}`,
    )
    .join(' + ')
}

function exactInTarget(
  value: unknown,
  unit: string,
  targetUnit: MassUnit,
): ExactDecimal | null {
  const converted = convertMassValue(value, unit, targetUnit)
  return converted === null ? null : toExactDecimal(converted)
}

export function buildMassCompositionValue(
  items: MassCompositionItem[],
  targetUnit: MassUnit = 'g',
  config: Pick<MassCompositionConfig, 'quantityMode' | 'uncertaintyMode'> = {},
): MassCompositionValue {
  const warnings: string[] = []
  let certifiedValue: ExactDecimal = DECIMAL_ZERO
  let uncertaintySquares: ExactDecimal = DECIMAL_ZERO
  let uncertaintySum: ExactDecimal = DECIMAL_ZERO
  let standardSum: ExactRational = { numerator: 0n, denominator: 1n }
  let standardComplete = true
  let hasConversionWarning = false
  const quantityMode = config.quantityMode ?? 'linear_per_item_then_rss'
  const uncertaintyMode = config.uncertaintyMode ?? 'expanded_rss'

  const unsupportedUnits = new Set<string>()

  for (const item of items) {
    const convertedValue = exactInTarget(item.value, item.unit, targetUnit)
    const convertedUncertainty = exactInTarget(
      item.uncertainty,
      item.unit,
      targetUnit,
    )

    if (convertedValue == null || convertedUncertainty == null) {
      unsupportedUnits.add(item.unit)
      hasConversionWarning = true
      continue
    }

    const count = exactDecimal(false, BigInt(item.quantity), 0)
    certifiedValue = addDecimals(
      certifiedValue,
      multiplyDecimals(count, convertedValue),
    )
    const itemExpandedUncertainty = multiplyDecimals(
      count,
      convertedUncertainty,
    )
    uncertaintySquares = addDecimals(
      uncertaintySquares,
      multiplyDecimals(itemExpandedUncertainty, itemExpandedUncertainty),
    )
    uncertaintySum = addDecimals(uncertaintySum, itemExpandedUncertainty)
    const coverageFactor = toExactDecimal(item.coverageFactor)
    if (
      coverageFactor === null ||
      coverageFactor.negative ||
      coverageFactor.coefficient === 0n
    ) {
      standardComplete = false
    } else {
      standardSum = addRationals(
        standardSum,
        divideRationals(
          rationalOfDecimal(itemExpandedUncertainty),
          rationalOfDecimal(coverageFactor),
        ),
      )
    }

    if (
      quantityMode === 'profile_linear' &&
      item.compositionProfile === true &&
      typeof item.profileQuantityAvailable === 'number' &&
      Number.isFinite(item.profileQuantityAvailable) &&
      item.quantity > item.profileQuantityAvailable
    ) {
      const quantity = item.quantity
      const profile = item.profileKey ?? item.nominal
      const available = item.profileQuantityAvailable
      warnings.push(
        t`Quantidade ${quantity} excede a disponibilidade do perfil ${profile} (${available}).`,
      )
    }
  }

  for (const unit of unsupportedUnits) {
    warnings.push(
      t`Unidade ${unit} não suportada para composição de massa. Use mg, g ou kg.`,
    )
  }

  const totalOptional = (
    key: 'maxError' | 'drift' | 'buoyancy',
    label: string,
  ): string | null => {
    if (items.length === 0) return null

    let total: ExactDecimal = DECIMAL_ZERO
    for (const item of items) {
      const raw = item[key]
      if (raw == null) {
        const nominal = item.nominal
        const standardName = item.standardName
        warnings.push(t`${label} indisponível para ${nominal} ${standardName}.`)
        return null
      }

      const converted = exactInTarget(raw, item.unit, targetUnit)
      if (converted == null) {
        unsupportedUnits.add(item.unit)
        return null
      }

      total = addDecimals(
        total,
        multiplyDecimals(
          exactDecimal(false, BigInt(item.quantity), 0),
          absoluteDecimal(converted),
        ),
      )
    }
    return canonicalDecimalText(total)
  }

  const standard = uncertaintyMode === 'standard_arithmetic'
  if (standard && !standardComplete && items.length > 0) {
    warnings.push(
      t`Um peso da composição não tem o fator de abrangência do certificado: a soma das incertezas-padrão não foi calculada.`,
    )
  }
  const arithmetic = uncertaintyMode === 'expanded_arithmetic'
  return {
    kind: 'mass_standard_composition',
    targetUnit,
    label: formatMassCompositionLabel(items),
    items,
    totals: {
      certifiedValue: canonicalDecimalText(certifiedValue),
      expandedUncertainty:
        hasConversionWarning || !arithmetic
          ? null
          : canonicalDecimalText(uncertaintySum),
      expandedUncertaintySquares:
        hasConversionWarning || uncertaintyMode !== 'expanded_rss'
          ? null
          : canonicalDecimalText(uncertaintySquares),
      standardUncertainty:
        hasConversionWarning || !standard || !standardComplete
          ? null
          : canonicalDecimalText(
              decimalOfRational(standardSum, ENGINE_WORKING_PRECISION),
            ),
      maxError: totalOptional('maxError', t`Erro máximo`),
      drift: totalOptional('drift', t`Deriva`),
      buoyancy: totalOptional('buoyancy', t`Empuxo`),
    },
    warnings,
  }
}

export function collectMassCompositionStandardIds(
  data: Record<string, unknown>,
): number[] {
  const ids = new Set<number>()

  const visit = (value: unknown) => {
    if (isMassCompositionValue(value)) {
      for (const item of value.items) {
        const standardIds = Array.isArray(item.standardIds)
          ? item.standardIds
          : []
        if (standardIds.length > 0) {
          for (const id of standardIds) ids.add(id)
        } else {
          ids.add(item.standardId)
        }
      }
      return
    }

    if (Array.isArray(value)) {
      for (const item of value) visit(item)
      return
    }

    if (typeof value === 'object' && value !== null) {
      for (const child of Object.values(toRecord(value))) {
        visit(child)
      }
    }
  }

  visit(data)
  return Array.from(ids)
}
