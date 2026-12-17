import { t } from '@lingui/core/macro'

import { optionLabel, type SpecFieldDefinition } from './dynamic-specs-form'
import {
  formatWeighingRangeSpec,
  isWeighingRangeSpecArray,
  type WeighingRangeSpec,
} from '@/lib/weighing-range-utils'
import { resolveMassDisplayUnit, type MassUnit } from '@calibra-facil/shared'
import {
  decimalSeparator,
  formatLocale,
  formatNumber,
} from '@calibra-facil/shared/format'
import { capitalizesNouns } from '@calibra-facil/shared/text'

interface SpecificationsDisplayProps {
  definition: SpecFieldDefinition[]
  specifications: Record<string, unknown> | null | undefined
  activeMassUnit?: MassUnit | null
  layout?: 'grid' | 'rows'
}

function ptBrNumber(value: number): string {
  return formatNumber(value, { maxDecimals: 20 })
}

function fieldLabel(field: SpecFieldDefinition): string {
  const translated =
    field.sourceLabel !== undefined && field.label !== field.sourceLabel
  return translated ? field.label : sentenceCase(field.label)
}

function sentenceCase(label: string): string {
  if (capitalizesNouns(formatLocale())) return label
  return label
    .split(' ')
    .map((word, index) =>
      index > 0 && /^\p{Lu}\p{Ll}+$/u.test(word) ? word.toLowerCase() : word,
    )
    .join(' ')
}

function weighingRangeText(range: WeighingRangeSpec): string {
  const separator = decimalSeparator()
  return formatWeighingRangeSpec(range).replace(/\d+\.\d+/g, (number) =>
    number.replace('.', separator),
  )
}

export function SpecificationsDisplay({
  definition,
  specifications,
  activeMassUnit = null,
  layout = 'grid',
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

  const rows = layout === 'rows'
  return (
    <div
      className={
        rows ? 'flex min-w-0 flex-col gap-1.5' : 'grid gap-4 sm:grid-cols-2'
      }
    >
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
        } else if (field.type === 'select' && typeof value === 'string') {
          displayValue = optionLabel(field, value)
        } else {
          displayValue = String(value)
        }

        return (
          <div
            key={field.key}
            className={
              rows
                ? 'flex min-w-0 items-baseline justify-between gap-4'
                : field.type === 'weighing_ranges'
                  ? 'sm:col-span-2'
                  : ''
            }
          >
            <p className="text-muted-foreground text-sm">{fieldLabel(field)}</p>
            <p
              className={
                rows
                  ? 'whitespace-pre-line text-end font-mono text-[0.8125rem] tabular-nums'
                  : 'whitespace-pre-line text-sm tabular-nums'
              }
            >
              {displayValue}
            </p>
          </div>
        )
      })}
    </div>
  )
}
