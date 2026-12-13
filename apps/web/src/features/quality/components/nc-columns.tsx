import { i18n } from '@lingui/core'
import { msg, t } from '@lingui/core/macro'
import { type ColumnDef } from '@tanstack/react-table'
import { Link } from '@tanstack/react-router'
import { ClockIcon } from 'lucide-react'

import { NON_CONFORMANCE_STATUS } from '@calibra-facil/schemas/machines'
import { Badge } from '@calibra-facil/ui/badge'
import { StatusBadge } from '@calibra-facil/ui/status-badge'
import {
  EmptyValue,
  TruncatedText,
  TwoLineCell,
} from '@calibra-facil/ui/table-cells'
import { columnFit, FLEX_FILL } from '@/components/list/column-fit'
import type { NonConformanceRow } from '@/features/quality/types'
import { STATUS_HELP } from '@/lib/status-help'
import {
  formatAgeDays,
  labelOf,
  NC_AGEING_DAYS,
  NC_DISPOSITION_LABELS,
  NC_TYPE_LABELS,
  ncStatusTone,
} from '@/features/quality/labels'
import { formatInstant } from '@calibra-facil/shared/format'

/**
 * What `open` means for the lab: no disposition decided yet. The list's tab, the
 * header count and the sidebar badge say the same, so the row badge does too.
 */
export const NC_OPEN_LABEL = msg`Sem disposição`

function NcTypeBadge({ type }: { type: string }) {
  return (
    <Badge variant={type === 'out_of_tolerance' ? 'error' : 'outline'}>
      {labelOf(NC_TYPE_LABELS, type)}
    </Badge>
  )
}

export function NcStatusBadge({
  nc,
}: {
  nc: Pick<NonConformanceRow, 'status'> &
    Partial<Pick<NonConformanceRow, 'ageDays'>>
}) {
  return (
    <StatusBadge
      tone={ncStatusTone(nc)}
      description={STATUS_HELP.nonConformance[nc.status]}
    >
      {nc.status === 'open'
        ? i18n._(NC_OPEN_LABEL)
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
    header: () => t`NC`,
    cell: ({ row }) => (
      <Link
        to="/dashboard/nc/$id"
        params={{ id: String(row.original.id) }}
        // The row is the tab stop (Enter opens it); the link stays for
        // Cmd/Ctrl-click and a new tab.
        tabIndex={-1}
        className="font-medium font-mono hover:underline"
      >
        {row.original.ncNumber}
      </Link>
    ),
  },
  {
    accessorKey: 'description',
    header: () => t`Descrição`,
    meta: columnFit({ flex: 'full' }),
    cell: ({ row }) => {
      const detectedByName = row.original.detectedByName
      return (
        <TwoLineCell
          primary={
            <TruncatedText className={FLEX_FILL}>
              {row.original.description}
            </TruncatedText>
          }
          secondary={
            detectedByName ? (
              <TruncatedText className={FLEX_FILL}>
                {t`Detectada por ${detectedByName}`}
              </TruncatedText>
            ) : null
          }
        />
      )
    },
  },
  {
    accessorKey: 'type',
    header: () => t`Tipo`,
    meta: columnFit({ showFrom: 'xl' }),
    cell: ({ row }) => <NcTypeBadge type={row.original.type} />,
  },
  {
    accessorKey: 'disposition',
    header: () => t`Disposição`,
    meta: columnFit({ showFrom: '1440' }),
    cell: ({ row }) =>
      row.original.disposition ? (
        labelOf(NC_DISPOSITION_LABELS, row.original.disposition)
      ) : row.original.status === 'resolved' ? (
        <EmptyValue />
      ) : (
        <span className="text-muted-foreground">{t`Aguardando`}</span>
      ),
  },
  {
    accessorKey: 'detectedAt',
    header: () => t`Detectada em`,
    cell: ({ row }) => formatInstant(row.original.detectedAt, 'date'),
  },
  {
    accessorKey: 'ageDays',
    header: () => t`Idade`,
    meta: { numeric: true, ...columnFit({ showFrom: 'xl' }) },
    cell: ({ row }) => {
      const ageing = isAgeingNc(row.original)
      return (
        <span
          title={
            ageing
              ? t`Detectada há mais de ${NC_AGEING_DAYS} dias, sem disposição`
              : undefined
          }
          className={
            ageing
              ? 'inline-flex items-center gap-1 font-medium text-destructive-foreground'
              : undefined
          }
        >
          {ageing ? <ClockIcon aria-hidden className="size-3.5" /> : null}
          {formatAgeDays(row.original.ageDays)}
        </span>
      )
    },
  },
  {
    accessorKey: 'status',
    header: () => t`Status`,
    cell: ({ row }) => (
      <span className="flex items-center gap-1.5">
        <NcStatusBadge nc={row.original} />
        {row.original.capaId ? <Badge variant="outline">CAPA</Badge> : null}
      </span>
    ),
  },
]
