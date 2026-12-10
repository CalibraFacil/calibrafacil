import { type ColumnDef } from '@tanstack/react-table'
import { Link } from '@tanstack/react-router'
import { HugeiconsIcon } from '@hugeicons/react'
import { Clock01Icon } from '@hugeicons/core-free-icons'

import { StatusBadge } from '@calibra-facil/ui/status-badge'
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
export function CapaDueDate({
  dueDate,
  isOverdue,
}: {
  dueDate: string | null
  isOverdue: boolean | null
}) {
  if (!dueDate) return <span className="text-muted-foreground">—</span>
  const formatted = formatCalendarDate(dueDate, 'date')
  if (!isOverdue) {
    return <span className="whitespace-nowrap tabular-nums">{formatted}</span>
  }
  return (
    <span
      title="Prazo vencido"
      className="inline-flex items-center gap-1 whitespace-nowrap font-medium text-destructive-foreground tabular-nums"
    >
      <HugeiconsIcon icon={Clock01Icon} aria-hidden className="size-3.5" />
      {formatted}
      <span className="font-normal text-xs">atrasada</span>
    </span>
  )
}

export const capaColumns: ColumnDef<CapaRow>[] = [
  {
    accessorKey: 'capaNumber',
    header: 'CAPA',
    cell: ({ row }) => (
      <Link
        to="/dashboard/capa/$id"
        params={{ id: String(row.original.id) }}
        className="whitespace-nowrap font-medium font-mono hover:underline"
      >
        {row.original.capaNumber}
      </Link>
    ),
  },
  {
    accessorKey: 'title',
    header: 'Título',
    cell: ({ row }) => (
      <div className="flex min-w-0 max-w-[20rem] flex-col gap-0.5">
        <span className="truncate" title={row.original.title}>
          {row.original.title}
        </span>
        <span className="truncate text-muted-foreground text-xs">
          {[
            labelOf(CAPA_CATEGORY_LABELS, row.original.category),
            labelOf(CAPA_SOURCE_LABELS, row.original.source),
          ]
            .filter(Boolean)
            .join(' · ')}
        </span>
      </div>
    ),
  },
  {
    accessorKey: 'severity',
    header: 'Severidade',
    cell: ({ row }) => <CapaSeverityBadge severity={row.original.severity} />,
  },
  {
    accessorKey: 'responsibleName',
    header: 'Responsável',
    cell: ({ row }) =>
      row.original.responsibleName ?? (
        <span className="text-muted-foreground">—</span>
      ),
  },
  {
    accessorKey: 'dueDate',
    header: 'Prazo',
    cell: ({ row }) => (
      <CapaDueDate
        dueDate={row.original.dueDate}
        isOverdue={row.original.isOverdue}
      />
    ),
  },
  {
    accessorKey: 'ageDays',
    header: () => <span className="block text-end">Idade</span>,
    cell: ({ row }) => (
      <span className="block whitespace-nowrap text-end tabular-nums">
        {formatCapaAge(row.original)}
      </span>
    ),
  },
  {
    accessorKey: 'status',
    header: 'Status',
    cell: ({ row }) => <CapaStatusBadge status={row.original.status} />,
  },
]
