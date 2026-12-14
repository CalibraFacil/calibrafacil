import { type ColumnDef } from '@tanstack/react-table'
import { Link } from '@tanstack/react-router'
import { t } from '@lingui/core/macro'

import { Badge } from '@calibra-facil/ui/badge'
import { StatusBadge } from '@calibra-facil/ui/status-badge'
import { PT_OVERALL_STATUS } from '@calibra-facil/schemas/machines'
import {
  ptActivityTypeLabel,
  type PtRound,
} from '@/features/proficiency-tests/types'
import { formatCalendarDate } from '@calibra-facil/shared/format'
import { EmptyValue, TwoLineCell } from '@calibra-facil/ui/table-cells'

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
    header: () => t`Rodada`,
    cell: ({ row }) => (
      <Link
        to="/dashboard/proficiency-tests/$id"
        params={{ id: String(row.original.id) }}
        // The row is the tab stop (Enter opens it); the link stays for
        // Cmd/Ctrl-click and a new tab.
        tabIndex={-1}
        className="font-medium font-mono hover:underline"
      >
        {row.original.ptRound}
      </Link>
    ),
  },
  {
    accessorKey: 'provider',
    header: () => t`Provedor e escopo`,
    cell: ({ row }) => (
      <TwoLineCell
        truncate="lg"
        primary={row.original.provider}
        secondary={row.original.scopePart}
      />
    ),
  },
  {
    accessorKey: 'activityType',
    header: () => t`Atividade`,
    cell: ({ row }) => (
      <Badge variant="outline">
        {row.original.activityType === 'proficiency_test'
          ? t`EP`
          : ptActivityTypeLabel(row.original.activityType)}
      </Badge>
    ),
  },
  {
    accessorKey: 'participationDate',
    header: () => t`Participação`,
    cell: ({ row }) =>
      formatCalendarDate(row.original.participationDate, 'date'),
  },
  {
    accessorKey: 'overallStatus',
    header: () => t`Resultado`,
    cell: ({ row }) => <PtResultBadge status={row.original.overallStatus} />,
  },
  {
    accessorKey: 'capaId',
    header: () => t`CAPA`,
    cell: ({ row }) => {
      const capaId = row.original.capaId
      return capaId ? (
        <Link
          to="/dashboard/capa/$id"
          params={{ id: String(capaId) }}
          tabIndex={-1}
          className="font-medium font-mono hover:underline"
        >
          {t`CAPA #${capaId}`}
        </Link>
      ) : (
        <EmptyValue />
      )
    },
  },
]
