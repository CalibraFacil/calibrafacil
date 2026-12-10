import type { ReactNode } from 'react'

import { Table } from '@calibra-facil/ui/table'
import { cn } from '@calibra-facil/ui/utils'

/** Class for a numeric cell or header: right-aligned, tabular, mono. */
export const NUMERIC_CELL = 'text-end font-mono text-[0.8125rem] tabular-nums'

/**
 * A bordered, scrollable data table for record pages (certified
 * values, channels, recall rows). One hairline surround, no nested card: the
 * table scrolls sideways inside it on a phone.
 */
export function ValueTable({
  label,
  minWidth = 'min-w-[40rem]',
  scrollY = false,
  className,
  children,
}: {
  /** Accessible name of the scroll region. */
  label: string
  /** Tailwind `min-w-*` class: the width below which the table scrolls. */
  minWidth?: string
  /** Long tables (a certificate of 20+ values) scroll inside, header pinned. */
  scrollY?: boolean
  className?: string
  children: ReactNode
}) {
  return (
    <div
      data-slot="value-table"
      className={cn(
        'overflow-hidden rounded-lg border bg-background',
        '[&_thead_tr]:border-b [&_thead_tr]:bg-muted/48 [&_th]:h-9 [&_th]:text-xs',
        '[&_tbody_tr:last-child]:border-0',
        scrollY &&
          '[&_[data-slot=table-container]]:max-h-112 [&_[data-slot=table-container]]:overflow-y-auto [&_th]:sticky [&_th]:top-0 [&_th]:z-10 [&_th]:bg-muted',
        className,
      )}
    >
      <Table scrollLabel={label} className={minWidth}>
        {children}
      </Table>
    </div>
  )
}
