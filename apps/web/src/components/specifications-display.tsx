import { t } from '@lingui/core/macro'

import type { SpecFieldDefinition } from './dynamic-specs-form'
import {
  formatWeighingRangeSpec,
  isWeighingRangeSpecArray,
  type WeighingRangeSpec,
} from '@/lib/weighing-range-utils'
import { resolveMassDisplayUnit, type MassUnit } from '@calibra-facil/shared'
import { decimalSeparator, formatNumber } from '@calibra-facil/shared/format'

interface SpecificationsDisplayProps {
  /** The field definitions from the asset type */
  definition: SpecFieldDefinition[]
  /** Current specification values */
  specifications: Record<string, unknown> | null | undefined
  activeMassUnit?: MassUnit | null
}

/**
 * A number exactly as stored, in the UI's language ("0,01", "3.200" in pt-BR):
 * every digit kept, never rounded, so a resolution of 0,0001 g still reads
 * 0,0001.
 */
function ptBrNumber(value: number): string {
  return formatNumber(value, { maxDecimals: 20 })
}

/**
 * The asset type's labels come as typed by whoever defined the type
 * ("Capacidade Máxima"); the record reads them in sentence case like every
 * other label ("Capacidade máxima"). Acronyms and units stay as they are.
 */
function sentenceCase(label: string): string {
  return label
    .split(' ')
    .map((word, index) =>
      index > 0 && /^\p{Lu}\p{Ll}+$/u.test(word) ? word.toLowerCase() : word,
    )
    .join(' ')
}

function weighingRangeText(range: WeighingRangeSpec): string {
  // The UI's decimal separator on the numbers of a range label typed or built
  // with a point ("0.5 a 3 kg"); the bounds are already formatted.
  const separator = decimalSeparator()
  return formatWeighingRangeSpec(range).replace(/\d+\.\d+/g, (number) =>
    number.replace('.', separator),
  )
}

/**
 * Read-only display component for asset specifications.
 * Renders specification values with their labels and units based on the asset type definition.
 */
export function SpecificationsDisplay({
  definition,
  specifications,
  activeMassUnit = null,
}: SpecificationsDisplayProps) {
  if (!definition || definition.length === 0 || !specifications) {
    return (
      <p className="text-sm text-muted-foreground">
        {t`Nenhuma especificação registrada.`}
      </p>
    )
  }

  const fieldsWithValues = definition.filter((field) => {
    const value = specifications[field.key]
    return value !== undefined && value !== null && value !== ''
  })

  if (fieldsWithValues.length === 0) {
    return (
      <p className="text-sm text-muted-foreground">
        {t`Nenhuma especificação registrada.`}
      </p>
    )
  }

  return (
    <div className="grid gap-4 sm:grid-cols-2">
      {fieldsWithValues.map((field) => {
        const value = specifications[field.key]
        let displayValue: string

        if (
          field.type === 'weighing_ranges' &&
          isWeighingRangeSpecArray(value)
        ) {
          displayValue = value.map(weighingRangeText).join('\n')
        } else if (field.type === 'number' && typeof value === 'number') {
          const displayUnit = resolveMassDisplayUnit(activeMassUnit, field.unit)
          displayValue = displayUnit
            ? `${ptBrNumber(value)} ${displayUnit}`
            : ptBrNumber(value)
        } else {
          displayValue = String(value)
        }

        return (
          <div
            key={field.key}
            className={field.type === 'weighing_ranges' ? 'sm:col-span-2' : ''}
          >
            <p className="text-muted-foreground text-sm">
              {sentenceCase(field.label)}
            </p>
            <p className="whitespace-pre-line text-sm tabular-nums">
              {displayValue}
            </p>
          </div>
        )
      })}
    </div>
  )
}
