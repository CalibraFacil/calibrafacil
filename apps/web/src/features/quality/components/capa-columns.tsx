import { t } from '@lingui/core/macro'
import { type ColumnDef } from '@tanstack/react-table'
import { Link } from '@tanstack/react-router'
import { ClockIcon } from 'lucide-react'

import { StatusBadge } from '@calibra-facil/ui/status-badge'
import {
  EmptyValue,
  TruncatedText,
  TwoLineCell,
} from '@calibra-facil/ui/table-cells'
import { columnFit, FLEX_FILL } from '@/components/list/column-fit'
import { CapaStatusBadge } from '@/features/quality/components/capa-status-badge'
import {
  CAPA_CATEGORY_LABELS,
  CAPA_SEVERITY_LABELS,
  CAPA_SEVERITY_TONES,
  CAPA_SOURCE_LABELS,
  formatCapaAge,
  labelOf,
} from '@/features/quality/labels'
import type { CapaRow } from '@/features/quality/types'
import { formatCalendarDate } from '@calibra-facil/shared/format'

export function CapaSeverityBadge({ severity }: { severity: string }) {
  return (
    <StatusBadge tone={CAPA_SEVERITY_TONES[severity] ?? 'neutral'}>
      {labelOf(CAPA_SEVERITY_LABELS, severity)}
    </StatusBadge>
  )
}

/** The target date of a CAPA; a late one carries an icon and the word, not only the colour. */
function CapaDueDate({
  dueDate,
  isOverdue,
}: {
  dueDate: string | null
  isOverdue: boolean | null
}) {
  if (!dueDate) return <EmptyValue />
  const formatted = formatCalendarDate(dueDate, 'date')
  if (!isOverdue) {
    return <span className="tabular-nums">{formatted}</span>
  }
  return (
    <span
      title={t`Prazo vencido`}
      className="inline-flex items-center gap-1 font-medium text-destructive-foreground tabular-nums"
    >
      <ClockIcon aria-hidden className="size-3.5" />
      {formatted}
      <span className="font-normal text-xs">{t`atrasada`}</span>
    </span>
  )
}

export const capaColumns: ColumnDef<CapaRow>[] = [
  {
    accessorKey: 'capaNumber',
    header: () => t`CAPA`,
    cell: ({ row }) => (
      <Link
        to="/dashboard/capa/$id"
        params={{ id: String(row.original.id) }}
        // The row is the tab stop (Enter opens it); the link stays for
        // Cmd/Ctrl-click and a new tab.
        tabIndex={-1}
        className="font-medium font-mono hover:underline"
      >
        {row.original.capaNumber}
      </Link>
    ),
  },
  {
    accessorKey: 'title',
    header: () => t`Título`,
    meta: columnFit({ flex: 'full' }),
    cell: ({ row }) => (
      <TwoLineCell
        primary={
          <TruncatedText className={FLEX_FILL}>
            {row.original.title}
          </TruncatedText>
        }
        secondary={
          <TruncatedText className={FLEX_FILL}>
            {[
              labelOf(CAPA_CATEGORY_LABELS, row.original.category),
              labelOf(CAPA_SOURCE_LABELS, row.original.source),
            ]
              .filter(Boolean)
              .join(' · ')}
          </TruncatedText>
        }
      />
    ),
  },
  {
    accessorKey: 'severity',
    header: () => t`Severidade`,
    meta: columnFit({ showFrom: 'xl' }),
    cell: ({ row }) => <CapaSeverityBadge severity={row.original.severity} />,
  },
  {
    accessorKey: 'responsibleName',
    header: () => t`Responsável`,
    meta: { truncate: 'sm', ...columnFit({ showFrom: '1440' }) },
    cell: ({ row }) => row.original.responsibleName ?? <EmptyValue />,
  },
  {
    accessorKey: 'dueDate',
    header: () => t`Prazo`,
    cell: ({ row }) => (
      <CapaDueDate
        dueDate={row.original.dueDate}
        isOverdue={row.original.isOverdue}
      />
    ),
  },
  {
    accessorKey: 'ageDays',
    header: () => t`Idade`,
    meta: { numeric: true, ...columnFit({ showFrom: 'xl' }) },
    cell: ({ row }) => formatCapaAge(row.original),
  },
  {
    accessorKey: 'status',
    header: () => t`Status`,
    cell: ({ row }) => <CapaStatusBadge status={row.original.status} />,
  },
]
