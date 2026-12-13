import { type ColumnDef } from '@tanstack/react-table'
import { Link } from '@tanstack/react-router'
import { t } from '@lingui/core/macro'
import { ClockIcon } from 'lucide-react'

import { EmptyValue, TruncatedText } from '@calibra-facil/ui/table-cells'
import { columnFit, FLEX_FILL } from '@/components/list/column-fit'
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
  if (!expiresAt) return <EmptyValue />
  const expiry = competenceExpiry(status, expiresAt)
  const urgent = expiry?.tone === 'warning' || expiry?.tone === 'critical'
  return (
    <span
      className={cn(
        'whitespace-nowrap tabular-nums',
        // Top-aligned: an inline-flex box on the text baseline grows the row.
        stacked
          ? 'flex flex-col'
          : 'inline-flex items-center gap-1.5 align-top',
        expiry?.tone === 'critical' &&
          'font-medium text-destructive-foreground',
        expiry?.tone === 'warning' && 'font-medium text-warning-foreground',
      )}
    >
      <span className="inline-flex items-center gap-1">
        {urgent ? <ClockIcon aria-hidden className="size-3.5" /> : null}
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
    header: () => t`Técnico`,
    meta: { truncate: 'sm' },
    cell: ({ row }) => (
      <Link
        to="/dashboard/personnel/$id"
        params={{ id: String(row.original.id) }}
        // The row is the tab stop (Enter opens it); the link stays for
        // Cmd/Ctrl-click and a new tab.
        tabIndex={-1}
        className="font-medium hover:underline"
      >
        {row.original.userName}
      </Link>
    ),
  },
  {
    // One line (a register): the instrument type, then the scope's words.
    accessorKey: 'assetTypeName',
    header: () => t`Escopo`,
    meta: columnFit({ flex: 'full' }),
    cell: ({ row }) => {
      const type = row.original.assetTypeName || t`Escopo geral`
      const scope = row.original.scopeDescription
      return (
        <TruncatedText
          className={FLEX_FILL}
          text={scope ? `${type} · ${scope}` : type}
        >
          {type}
          {scope ? (
            <span className="text-muted-foreground"> · {scope}</span>
          ) : null}
        </TruncatedText>
      )
    },
  },
  {
    accessorKey: 'qualifiedAt',
    header: () => t`Qualificada em`,
    meta: columnFit({ showFrom: 'xl' }),
    cell: ({ row }) =>
      row.original.qualifiedAt ? (
        formatInstant(row.original.qualifiedAt, 'date')
      ) : (
        <EmptyValue />
      ),
  },
  {
    accessorKey: 'expiresAt',
    header: () => t`Validade`,
    cell: ({ row }) => (
      <CompetenceValidity
        status={row.original.status}
        expiresAt={row.original.expiresAt}
      />
    ),
  },
  {
    accessorKey: 'status',
    header: () => t`Status`,
    // A badge off the text baseline keeps the 40 px row.
    meta: { cellClassName: '*:align-top' },
    cell: ({ row }) => <CompetenceStatusBadge status={row.original.status} />,
  },
]
