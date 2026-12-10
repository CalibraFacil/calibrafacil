import { type ColumnDef } from '@tanstack/react-table'
import { Link } from '@tanstack/react-router'
import { HugeiconsIcon } from '@hugeicons/react'
import { Clock01Icon } from '@hugeicons/core-free-icons'

import { cn } from '@calibra-facil/ui/utils'
import type { CompetenceRow } from '@/features/personnel/types'
import { CompetenceStatusBadge } from '@/features/personnel/components/status-badges'
import {
  competenceExpiry,
  formatCompetenceDate,
} from '@/features/personnel/detail-model'
import { formatInstant } from '@calibra-facil/shared/format'

/**
 * A competence's validity: the date, and for an active one how close it is. A
 * competence about to lapse carries an icon and the words, not only a colour.
 */
export function CompetenceValidity({
  status,
  expiresAt,
  stacked = false,
}: {
  status: CompetenceRow['status']
  expiresAt: string | null
  stacked?: boolean
}) {
  if (!expiresAt) return <span className="text-muted-foreground">—</span>
  const expiry = competenceExpiry(status, expiresAt)
  const urgent = expiry?.tone === 'warning' || expiry?.tone === 'critical'
  return (
    <span
      className={cn(
        'whitespace-nowrap tabular-nums',
        stacked ? 'flex flex-col' : 'inline-flex items-center gap-1.5',
        expiry?.tone === 'critical' &&
          'font-medium text-destructive-foreground',
        expiry?.tone === 'warning' && 'font-medium text-warning-foreground',
      )}
    >
      <span className="inline-flex items-center gap-1">
        {urgent ? (
          <HugeiconsIcon icon={Clock01Icon} aria-hidden className="size-3.5" />
        ) : null}
        {formatCompetenceDate(expiresAt)}
      </span>
      {urgent && expiry ? (
        <span className="font-normal text-xs">{expiry.label}</span>
      ) : null}
    </span>
  )
}

export const competenceColumns: ColumnDef<CompetenceRow>[] = [
  {
    accessorKey: 'userName',
    header: 'Técnico',
    cell: ({ row }) => (
      <Link
        to="/dashboard/personnel/$id"
        params={{ id: String(row.original.id) }}
        className="font-medium hover:underline"
      >
        {row.original.userName}
      </Link>
    ),
  },
  {
    accessorKey: 'assetTypeName',
    header: 'Escopo',
    cell: ({ row }) => (
      <div className="flex min-w-0 max-w-[22rem] flex-col gap-0.5">
        <span className="truncate">
          {row.original.assetTypeName || 'Escopo geral'}
        </span>
        <span
          className="truncate text-muted-foreground text-xs"
          title={row.original.scopeDescription}
        >
          {row.original.scopeDescription}
        </span>
      </div>
    ),
  },
  {
    accessorKey: 'qualifiedAt',
    header: 'Qualificada em',
    cell: ({ row }) =>
      row.original.qualifiedAt ? (
        <span className="whitespace-nowrap tabular-nums">
          {formatInstant(row.original.qualifiedAt, 'date')}
        </span>
      ) : (
        <span className="text-muted-foreground">—</span>
      ),
  },
  {
    accessorKey: 'expiresAt',
    header: 'Validade',
    cell: ({ row }) => (
      <CompetenceValidity
        status={row.original.status}
        expiresAt={row.original.expiresAt}
      />
    ),
  },
  {
    accessorKey: 'status',
    header: 'Status',
    cell: ({ row }) => <CompetenceStatusBadge status={row.original.status} />,
  },
]
