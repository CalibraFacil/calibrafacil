import { type ColumnDef } from '@tanstack/react-table'
import { Link } from '@tanstack/react-router'
import { HugeiconsIcon } from '@hugeicons/react'
import { Clock01Icon } from '@hugeicons/core-free-icons'

import { NON_CONFORMANCE_STATUS } from '@calibra-facil/schemas/machines'
import { Badge } from '@calibra-facil/ui/badge'
import { StatusBadge } from '@calibra-facil/ui/status-badge'
import type { NonConformanceRow } from '@/features/quality/types'
import {
  formatAgeDays,
  labelOf,
  NC_DISPOSITION_LABELS,
  NC_TYPE_LABELS,
} from '@/features/quality/labels'
import { formatInstant } from '@calibra-facil/shared/format'

/**
 * An NC still without a disposition for longer than this (days since it was
 * detected) reads as ageing (§8.7 follow-up). It is the API's own definition of
 * `ageBrackets.moreThan30Days`, so the header count and the flagged rows agree.
 */
export const NC_AGEING_DAYS = 30

/**
 * What `open` means for the lab: no disposition decided yet. The list's tab, the
 * header count and the sidebar badge say the same, so the row badge does too.
 */
export const NC_OPEN_LABEL = 'Sem disposição'

export function NcTypeBadge({ type }: { type: string }) {
  return (
    <Badge variant={type === 'out_of_tolerance' ? 'error' : 'outline'}>
      {labelOf(NC_TYPE_LABELS, type)}
    </Badge>
  )
}

export function NcStatusBadge({
  nc,
}: {
  nc: Pick<NonConformanceRow, 'status'>
}) {
  return (
    <StatusBadge tone={NON_CONFORMANCE_STATUS.tone(nc.status)}>
      {nc.status === 'open'
        ? NC_OPEN_LABEL
        : NON_CONFORMANCE_STATUS.label(nc.status)}
    </StatusBadge>
  )
}

export function isAgeingNc(nc: Pick<NonConformanceRow, 'ageDays' | 'status'>) {
  return nc.ageDays > NC_AGEING_DAYS && nc.status === 'open'
}

export const ncColumns: ColumnDef<NonConformanceRow>[] = [
  {
    accessorKey: 'ncNumber',
    header: 'NC',
    cell: ({ row }) => (
      <Link
        to="/dashboard/nc/$id"
        params={{ id: String(row.original.id) }}
        className="whitespace-nowrap font-medium font-mono hover:underline"
      >
        {row.original.ncNumber}
      </Link>
    ),
  },
  {
    accessorKey: 'description',
    header: 'Descrição',
    cell: ({ row }) => (
      <div className="flex min-w-0 max-w-[18rem] flex-col gap-0.5">
        <span className="truncate" title={row.original.description}>
          {row.original.description}
        </span>
        {row.original.detectedByName ? (
          <span className="truncate text-muted-foreground text-xs">
            Detectada por {row.original.detectedByName}
          </span>
        ) : null}
      </div>
    ),
  },
  {
    accessorKey: 'type',
    header: 'Tipo',
    cell: ({ row }) => <NcTypeBadge type={row.original.type} />,
  },
  {
    accessorKey: 'disposition',
    header: 'Disposição',
    cell: ({ row }) =>
      row.original.disposition ? (
        <span className="whitespace-nowrap">
          {labelOf(NC_DISPOSITION_LABELS, row.original.disposition)}
        </span>
      ) : row.original.status === 'resolved' ? (
        <span className="text-muted-foreground">—</span>
      ) : (
        <span className="whitespace-nowrap text-muted-foreground">
          Aguardando
        </span>
      ),
  },
  {
    accessorKey: 'detectedAt',
    header: 'Detectada em',
    cell: ({ row }) => (
      <span className="whitespace-nowrap tabular-nums">
        {formatInstant(row.original.detectedAt, 'date')}
      </span>
    ),
  },
  {
    accessorKey: 'ageDays',
    header: () => <span className="block text-end">Idade</span>,
    cell: ({ row }) => {
      const ageing = isAgeingNc(row.original)
      return (
        <span
          title={
            ageing
              ? `Detectada há mais de ${NC_AGEING_DAYS} dias, sem disposição`
              : undefined
          }
          className={
            ageing
              ? 'flex items-center justify-end gap-1 whitespace-nowrap font-medium text-destructive-foreground tabular-nums'
              : 'block whitespace-nowrap text-end tabular-nums'
          }
        >
          {ageing ? (
            <HugeiconsIcon
              icon={Clock01Icon}
              aria-hidden
              className="size-3.5"
            />
          ) : null}
          {formatAgeDays(row.original.ageDays)}
        </span>
      )
    },
  },
  {
    accessorKey: 'status',
    header: 'Status',
    cell: ({ row }) => (
      <div className="flex items-center gap-1.5 whitespace-nowrap">
        <NcStatusBadge nc={row.original} />
        {row.original.capaId ? <Badge variant="outline">CAPA</Badge> : null}
      </div>
    ),
  },
]
