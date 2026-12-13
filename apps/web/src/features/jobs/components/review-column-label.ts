import { formatLocale } from '@calibra-facil/shared/format'

import {
  PHASE_DISPLAY_LABELS,
  reviewColumnDisplayLabel,
  type ReviewMethodColumn,
} from '@/features/jobs/detail-model'

/**
 * The symbol a method label ends with, in parentheses: "Massa convencional
 * dos padrões (m_ref)" → "m_ref", "Incerteza de empuxo do ar (u(δm_B))" →
 * "u(δm_B)". Null when the label has no trailing group (or it is the whole
 * label).
 */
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

/**
 * A readings-table column header in one short line: the label's symbol
 * ("m_ref"), the replicate of a "Grandeza — leitura 1" label ("Leitura 1"),
 * or the label itself in sentence case (the header wraps it). The phase prefix stays
 * ("Antes do ajuste · Leitura 1"). The full name goes in the header's tooltip
 * and its accessible name ({@link reviewColumnDisplayLabel}).
 */
export function reviewColumnShortLabel(column: ReviewMethodColumn): string {
  const symbol = trailingSymbol(column.label)
  const dash = column.label.split(' — ')
  const base =
    symbol ??
    (dash.length === 2 && dash[1]
      ? dash[1].charAt(0).toUpperCase() + dash[1].slice(1)
      : column.label)
  const full = reviewColumnDisplayLabel(column)
  const phase = column.phase
  const label = sentenceCase(base)
  if (full !== column.label && (phase === 'before' || phase === 'after')) {
    return `${PHASE_DISPLAY_LABELS[phase]} · ${label}`
  }
  return label
}

/**
 * A worded label starts upper case ("valor convencional" → "Valor
 * convencional"); a symbol ("u_drift", "m_ref", "U") is left as written.
 */
function sentenceCase(label: string): string {
  if (!label.includes(' ')) return label
  return label.charAt(0).toLocaleUpperCase(formatLocale()) + label.slice(1)
}
