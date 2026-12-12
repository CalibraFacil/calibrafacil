import { type ColumnDef } from '@tanstack/react-table'
import { Link } from '@tanstack/react-router'

import { SPC_CHART_TYPE_LABELS, type SpcChart } from '@/features/spc/types'
import { SpcStatusBadge } from '@/features/spc/components/spc-status-badge'
import { formatInstant } from '@calibra-facil/shared/format'
import {
  EmptyValue,
  TruncatedText,
  TwoLineCell,
} from '@calibra-facil/ui/table-cells'
import { columnFit, FLEX_FILL } from '@/components/list/column-fit'

export const spcChartColumns: ColumnDef<SpcChart>[] = [
  {
    accessorKey: 'parameter',
    header: 'Parâmetro',
    meta: columnFit({ flex: 'full' }),
    cell: ({ row }) => (
      <TwoLineCell
        primary={
          <TruncatedText className={FLEX_FILL} text={row.original.parameter}>
            <Link
              to="/dashboard/spc/$id"
              params={{ id: String(row.original.id) }}
              // The row is the tab stop (Enter opens it); the link stays for
              // Cmd/Ctrl-click and a new tab.
              tabIndex={-1}
              className="font-medium hover:underline"
            >
              {row.original.parameter}
            </Link>
          </TruncatedText>
        }
        secondary={
          <TruncatedText className={FLEX_FILL}>
            {row.original.standardName ?? `Padrão #${row.original.standardId}`}
          </TruncatedText>
        }
      />
    ),
  },
  {
    accessorKey: 'chartType',
    header: 'Tipo de carta',
    meta: columnFit({ showFrom: 'xl' }),
    cell: ({ row }) => SPC_CHART_TYPE_LABELS[row.original.chartType],
  },
  {
    accessorKey: 'status',
    header: 'Status',
    cell: ({ row }) => <SpcStatusBadge status={row.original.status} />,
  },
  {
    id: 'sampleSize',
    header: 'Leituras',
    meta: { numeric: true, ...columnFit({ showFrom: 'xl' }) },
    cell: ({ row }) => row.original.lastEvaluation?.sampleSize ?? 0,
  },
  {
    accessorKey: 'lastEvaluatedAt',
    header: 'Última avaliação',
    cell: ({ row }) =>
      row.original.lastEvaluatedAt ? (
        formatInstant(row.original.lastEvaluatedAt, 'date-time')
      ) : (
        <EmptyValue />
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
          tabIndex={-1}
          className="font-medium font-mono hover:underline"
        >
          CAPA #{row.original.capaId}
        </Link>
      ) : (
        <EmptyValue />
      ),
  },
]
