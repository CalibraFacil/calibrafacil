import type { ReactNode } from 'react'

import { TableFrame } from '@calibra-facil/ui/table-frame'

import { copyWithAsciiMinus } from '@/components/record/decimal-align'

/**
 * Extra class for a numeric reading cell (`<TableCell numeric>` already
 * right-aligns it with tabular figures): Geist Mono, the readings face.
 */
export const NUMERIC_CELL = 'font-mono'

/**
 * A value table on a record page (certified values, channels, recall rows,
 * prices): the shared embedded recipe (`TableFrame`, one rounded hairline
 * card that clips its rows) with one flat header tint. Below `minWidth` it
 * scrolls sideways with the first column pinned and the end edge fading.
 */
export function ValueTable({
  label,
  minWidth = 'min-w-[40rem]',
  scrollY = false,
  className,
  children,
}: {
  /** Accessible name of the table and its scroll region. */
  label: string
  /** Tailwind `min-w-*` class: the width below which the table scrolls. */
  minWidth?: string
  /** Long tables (a certificate of 20+ values) scroll inside, header pinned. */
  scrollY?: boolean
  className?: string
  children: ReactNode
}) {
  return (
    <TableFrame
      label={label}
      headerTint
      stickyHeader={scrollY}
      maxHeight="28rem"
      pinFirstColumn
      className={minWidth}
      frameClassName={className}
      onCopy={copyWithAsciiMinus}
    >
      {children}
    </TableFrame>
  )
}

/**
 * The one value every row shares (a unit, a coverage factor), so it can be
 * written once in the header; `undefined` when the rows differ or have none.
 */
export function sharedValue<T>(
  values: readonly (T | null | undefined)[],
): T | undefined {
  const first = values[0]
  if (first === null || first === undefined || first === '') return undefined
  return values.every((value) => value === first) ? first : undefined
}

/**
 * A column heading with its unit (and, for an expanded uncertainty, its
 * coverage factor) written once: "Valor (g)", "U (g, k = 2)".
 */
export function headingWithUnit(
  label: string,
  unit?: string | null,
  coverageFactor?: string | null,
): string {
  const parts = [unit, coverageFactor ? `k = ${coverageFactor}` : null].filter(
    (part): part is string => typeof part === 'string' && part !== '',
  )
  return parts.length > 0 ? `${label} (${parts.join(', ')})` : label
}
