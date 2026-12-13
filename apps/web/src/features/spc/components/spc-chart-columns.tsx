import { t } from '@lingui/core/macro'
import { type ColumnDef } from '@tanstack/react-table'
import { Link } from '@tanstack/react-router'

import { spcChartTypeLabel, type SpcChart } from '@/features/spc/types'
import { SpcStatusBadge } from '@/features/spc/components/spc-status-badge'
import { formatInstant } from '@calibra-facil/shared/format'
import {
  EmptyValue,
  TruncatedText,
  TwoLineCell,
} from '@calibra-facil/ui/table-cells'
import { columnFit, FLEX_FILL } from '@/components/list/column-fit'

function standardFallbackName(standardId: number): string {
  return t`Padrão #${standardId}`
}

export const spcChartColumns: ColumnDef<SpcChart>[] = [
  {
    accessorKey: 'parameter',
    header: () => t`Parâmetro`,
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
            {row.original.standardName ??
              standardFallbackName(row.original.standardId)}
          </TruncatedText>
        }
      />
    ),
  },
  {
    accessorKey: 'chartType',
    header: () => t`Tipo de carta`,
    meta: columnFit({ showFrom: 'xl' }),
    cell: ({ row }) => spcChartTypeLabel(row.original.chartType),
  },
  {
    accessorKey: 'status',
    header: () => t`Status`,
    cell: ({ row }) => <SpcStatusBadge status={row.original.status} />,
  },
  {
    id: 'sampleSize',
    header: () => t`Leituras`,
    meta: { numeric: true, ...columnFit({ showFrom: 'xl' }) },
    cell: ({ row }) => row.original.lastEvaluation?.sampleSize ?? 0,
  },
  {
    accessorKey: 'lastEvaluatedAt',
    header: () => t`Última avaliação`,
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
