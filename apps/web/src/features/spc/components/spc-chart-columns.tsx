import { type ColumnDef } from '@tanstack/react-table'
import { Link } from '@tanstack/react-router'

import { SPC_CHART_TYPE_LABELS, type SpcChart } from '@/features/spc/types'
import { SpcStatusBadge } from '@/features/spc/components/spc-status-badge'
import { formatInstant } from '@calibra-facil/shared/format'

export const spcChartColumns: ColumnDef<SpcChart>[] = [
  {
    accessorKey: 'parameter',
    header: 'Parâmetro',
    cell: ({ row }) => (
      <div className="flex min-w-0 max-w-[22rem] flex-col gap-0.5">
        <Link
          to="/dashboard/spc/$id"
          params={{ id: String(row.original.id) }}
          className="truncate font-medium hover:underline"
          title={row.original.parameter}
        >
          {row.original.parameter}
        </Link>
        <span className="truncate text-muted-foreground text-xs">
          {row.original.standardName ?? `Padrão #${row.original.standardId}`}
        </span>
      </div>
    ),
  },
  {
    accessorKey: 'chartType',
    header: 'Tipo de carta',
    cell: ({ row }) => (
      <span className="whitespace-nowrap">
        {SPC_CHART_TYPE_LABELS[row.original.chartType]}
      </span>
    ),
  },
  {
    accessorKey: 'status',
    header: 'Status',
    cell: ({ row }) => <SpcStatusBadge status={row.original.status} />,
  },
  {
    id: 'sampleSize',
    header: () => <span className="block text-end">Leituras</span>,
    cell: ({ row }) => (
      <span className="block text-end tabular-nums">
        {row.original.lastEvaluation?.sampleSize ?? 0}
      </span>
    ),
  },
  {
    accessorKey: 'lastEvaluatedAt',
    header: 'Última avaliação',
    cell: ({ row }) =>
      row.original.lastEvaluatedAt ? (
        <span className="whitespace-nowrap tabular-nums">
          {formatInstant(row.original.lastEvaluatedAt, 'date-time')}
        </span>
      ) : (
        <span className="text-muted-foreground">—</span>
      ),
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
