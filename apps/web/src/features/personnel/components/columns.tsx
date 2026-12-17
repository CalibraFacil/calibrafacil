import { assetTypeLabel } from '@calibra-facil/shared/asset-type-catalog'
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
        params={{ id: row.original.publicId }}
        tabIndex={-1}
        className="font-medium hover:underline"
      >
        {row.original.userName}
      </Link>
    ),
  },
  {
    accessorKey: 'assetTypeName',
    header: () => t`Escopo`,
    meta: columnFit({ flex: 'full' }),
    cell: ({ row }) => {
      const type =
        assetTypeLabel(
          row.original.assetTypeSlug,
          row.original.assetTypeName,
        ) || t`Escopo geral`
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
    meta: { ...columnFit({ showFrom: 'xl' }), empty: () => t`Não qualificada` },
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
    meta: { empty: () => t`Sem validade` },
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
    meta: { cellClassName: '*:align-top' },
    cell: ({ row }) => <CompetenceStatusBadge status={row.original.status} />,
  },
]
