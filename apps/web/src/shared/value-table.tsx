import type { ReactNode } from 'react'

import { TableFrame } from '@calibra-facil/ui/table-frame'

import { copyWithAsciiMinus } from '@/components/record/decimal-align'

export const NUMERIC_CELL = 'font-mono'

export function ValueTable({
  label,
  minWidth = 'min-w-[40rem]',
  scrollY = false,
  className,
  children,
}: {
  label: string
  minWidth?: string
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

export function sharedValue<T>(
  values: readonly (T | null | undefined)[],
): T | undefined {
  const first = values[0]
  if (first === null || first === undefined || first === '') return undefined
  return values.every((value) => value === first) ? first : undefined
}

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
