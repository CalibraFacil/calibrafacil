import { type ColumnDef } from '@tanstack/react-table'
import { Link } from '@tanstack/react-router'

import { Badge } from '@calibra-facil/ui/badge'
import { StatusBadge } from '@calibra-facil/ui/status-badge'
import { PT_OVERALL_STATUS } from '@calibra-facil/schemas/machines'
import {
  PT_ACTIVITY_TYPE_LABELS,
  type PtRound,
} from '@/features/proficiency-tests/types'
import { formatInstant } from '@calibra-facil/shared/format'

export function PtResultBadge({
  status,
}: {
  status: PtRound['overallStatus']
}) {
  return (
    <StatusBadge tone={PT_OVERALL_STATUS.tone(status)}>
      {PT_OVERALL_STATUS.label(status)}
    </StatusBadge>
  )
}

export const ptColumns: ColumnDef<PtRound>[] = [
  {
    accessorKey: 'ptRound',
    header: 'Rodada',
    cell: ({ row }) => (
      <Link
        to="/dashboard/proficiency-tests/$id"
        params={{ id: String(row.original.id) }}
        className="whitespace-nowrap font-medium font-mono hover:underline"
      >
        {row.original.ptRound}
      </Link>
    ),
  },
  {
    accessorKey: 'provider',
    header: 'Provedor e escopo',
    cell: ({ row }) => (
      <div className="flex min-w-0 max-w-[22rem] flex-col gap-0.5">
        <span className="truncate" title={row.original.provider}>
          {row.original.provider}
        </span>
        <span
          className="truncate text-muted-foreground text-xs"
          title={row.original.scopePart}
        >
          {row.original.scopePart}
        </span>
      </div>
    ),
  },
  {
    accessorKey: 'activityType',
    header: 'Atividade',
    cell: ({ row }) => (
      <Badge variant="outline">
        {row.original.activityType === 'proficiency_test'
          ? 'EP'
          : PT_ACTIVITY_TYPE_LABELS[row.original.activityType]}
      </Badge>
    ),
  },
  {
    accessorKey: 'participationDate',
    header: 'Participação',
    cell: ({ row }) => (
      <span className="whitespace-nowrap tabular-nums">
        {formatInstant(row.original.participationDate, 'date')}
      </span>
    ),
  },
  {
    accessorKey: 'overallStatus',
    header: 'Resultado',
    cell: ({ row }) => <PtResultBadge status={row.original.overallStatus} />,
  },
  {
    accessorKey: 'capaId',
    header: 'CAPA',
    cell: ({ row }) =>
      row.original.capaId ? (
        <Link
          to="/dashboard/capa/$id"
          params={{ id: String(row.original.capaId) }}
          className="whitespace-nowrap font-medium hover:underline"
        >
          CAPA #{row.original.capaId}
        </Link>
      ) : (
        <span className="text-muted-foreground">—</span>
      ),
  },
]
