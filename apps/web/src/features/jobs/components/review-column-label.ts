import { formatLocale } from '@calibra-facil/shared/format'

import {
  PHASE_DISPLAY_LABELS,
  reviewColumnDisplayLabel,
  type ReviewMethodColumn,
} from '@/features/jobs/detail-model'

export function trailingSymbol(label: string): string | null {
  const text = label.trimEnd()
  if (!text.endsWith(')')) return null
  let depth = 0
  for (let index = text.length - 1; index >= 0; index -= 1) {
    const char = text[index]
    if (char === ')') depth += 1
    else if (char === '(') {
      depth -= 1
      if (depth === 0) {
        const symbol = text.slice(index + 1, -1).trim()
        const before = text.slice(0, index).trim()
        return symbol && before ? symbol : null
      }
    }
  }
  return null
}

export function reviewColumnShortLabel(
  column: ReviewMethodColumn,
  tableRole: string | null = null,
): string {
  if (tableRole === 'eccentricity' && column.role === 'reading') {
    return reviewColumnDisplayLabel(column, tableRole)
  }
  const symbol = trailingSymbol(column.label)
  const dash = column.label.split(' — ')
  const base =
    symbol ??
    (dash.length === 2 && dash[1]
      ? dash[1].charAt(0).toUpperCase() + dash[1].slice(1)
      : column.label)
  const full = reviewColumnDisplayLabel(column, tableRole)
  const phase = column.phase
  const label = sentenceCase(base)
  if (full !== column.label && (phase === 'before' || phase === 'after')) {
    return `${PHASE_DISPLAY_LABELS[phase]} · ${label}`
  }
  return label
}

function sentenceCase(label: string): string {
  if (!label.includes(' ')) return label
  return label.charAt(0).toLocaleUpperCase(formatLocale()) + label.slice(1)
}
