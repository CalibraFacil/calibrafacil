import { plural, t } from '@lingui/core/macro'
import { type ColumnDef } from '@tanstack/react-table'
import { ASSET_STATUS } from '@calibra-facil/schemas/machines'
import { StatusBadge } from '@calibra-facil/ui/status-badge'
import { STATUS_TONE } from '@calibra-facil/ui/status-tone'
import {
  EmptyValue,
  TruncatedText,
  TwoLineCell,
} from '@calibra-facil/ui/table-cells'
import { cn } from '@calibra-facil/ui/utils'
import { SyncStateBadge } from '@/components/sync-state-badge'
import { columnFit, FLEX_FILL } from '@/components/list/column-fit'
import { AssetFamilyTile } from '@/features/assets/components/asset-family-tile'
import {
  buildAssetCalibrationStatus,
  formatDate,
} from '@/features/assets/detail-model'
import type { AssetListItem } from '@/features/assets/types'
import { STATUS_HELP } from '@/lib/status-help'

export type Asset = AssetListItem

// The next calibration is a calendar date (a Postgres date): show its day.
export interface AssetsTableMeta {
  onCustomerClick?: (customerId: number) => void
}

function getAssetsTableMeta(meta: unknown): AssetsTableMeta | null {
  if (!meta || typeof meta !== 'object' || Array.isArray(meta)) return null

  const onCustomerClick = Object.fromEntries(
    Object.entries(meta),
  ).onCustomerClick
  if (typeof onCustomerClick !== 'function') return null

  return { onCustomerClick }
}

export function AssetStatusBadge({ status }: { status: string }) {
  const known = ASSET_STATUS.parse(status) ?? 'ACTIVE'
  return (
    <StatusBadge
      tone={ASSET_STATUS.tone(known)}
      description={STATUS_HELP.asset[known]}
    >
      {ASSET_STATUS.label(known)}
    </StatusBadge>
  )
}

/** "vencida há 3 dias" / "vence em 12 dias" for an overdue or due-soon asset; null otherwise. */
export function assetDueLabel(asset: {
  status: string
  nextCalibrationDate?: string | Date | null
}): {
  text: string
  tone: 'critical' | 'warning'
} | null {
  const calibration = buildAssetCalibrationStatus(asset)
  const days = calibration.daysUntilNext
  if (days === null) return null
  const daysOverdue = Math.abs(days)
  if (calibration.level === 'overdue') {
    return {
      text: t`vencida há ${plural(daysOverdue, { 0: '0 dias', one: '# dia', other: '# dias' })}`,
      tone: 'critical',
    }
  }
  if (calibration.level === 'due_soon') {
    return {
      text:
        days === 0
          ? t`vence hoje`
          : t`vence em ${plural(days, { 0: '0 dias', one: '# dia', other: '# dias' })}`,
      tone: 'warning',
    }
  }
  return null
}

/**
 * One signal per row: a status that is not "Ativo" wins the badge, otherwise
 * an overdue or due-soon calibration does, otherwise a quiet "Ativo".
 */
export function AssetSituation({
  asset,
}: {
  asset: { status: string; nextCalibrationDate?: string | Date | null }
}) {
  if (asset.status !== 'ACTIVE')
    return <AssetStatusBadge status={asset.status} />
  const due = assetDueLabel(asset)
  if (due) return <StatusBadge tone={due.tone}>{due.text}</StatusBadge>
  return <span className="text-muted-foreground text-sm">{t`Ativo`}</span>
}

/** The next calibration date with its due/overdue signal underneath. */
export function NextCalibrationCell({
  asset,
  showDue = true,
}: {
  asset: { status: string; nextCalibrationDate?: string | Date | null }
  /** False where the due signal already has its own place (the list's status column). */
  showDue?: boolean
}) {
  if (!asset.nextCalibrationDate) return <EmptyValue />
  const due = showDue ? assetDueLabel(asset) : null
  return (
    <TwoLineCell
      primary={formatDate(asset.nextCalibrationDate)}
      secondary={
        due ? (
          // Inline (not inline-flex), so the line keeps the cell's 16 px.
          <span className={cn('font-medium', STATUS_TONE[due.tone].text)}>
            <span
              aria-hidden
              className={cn(
                'me-1.5 inline-block size-1.5 rounded-full align-middle',
                STATUS_TONE[due.tone].dot,
              )}
            />
            {due.text}
          </span>
        ) : null
      }
    />
  )
}

export const assetsColumns: ColumnDef<Asset>[] = [
  {
    accessorKey: 'name',
    header: () => t`Instrumento`,
    meta: columnFit({ flex: 'half' }),
    cell: ({ row }) => (
      <div className={cn(FLEX_FILL, 'flex items-center gap-3')}>
        <AssetFamilyTile
          slug={row.original.assetTypeSlug}
          name={row.original.assetTypeName}
        />
        <TwoLineCell
          primary={
            <span className="flex min-w-0 items-center gap-2">
              <TruncatedText className="max-w-none font-medium">
                {row.original.name}
              </TruncatedText>
              <SyncStateBadge syncState={row.original.syncState} />
            </span>
          }
          secondary={
            <span className="flex min-w-0 items-center gap-1.5">
              <span className="shrink-0 font-mono">{row.original.tag}</span>
              <span aria-hidden>·</span>
              <span className="truncate">{row.original.assetTypeName}</span>
            </span>
          }
          className="flex-1"
        />
      </div>
    ),
  },
  {
    accessorKey: 'serialNumber',
    header: () => t`Nº de série`,
    meta: columnFit({ showFrom: '1440' }),
    cell: ({ row }) => (
      <TwoLineCell
        primary={<span className="font-mono">{row.original.serialNumber}</span>}
        secondary={
          row.original.manufacturer ? (
            <span className="block max-w-48 truncate">
              {row.original.manufacturer}
              {row.original.model ? ` · ${row.original.model}` : ''}
            </span>
          ) : null
        }
      />
    ),
  },
  {
    accessorKey: 'customerName',
    header: () => t`Cliente`,
    meta: columnFit({ flex: 'half' }),
    cell: ({ row, table }) => {
      const meta = getAssetsTableMeta(table.options.meta)
      return (
        <button
          type="button"
          title={t`Filtrar por este cliente`}
          // The row is the list's tab stop; the toolbar's customer filter is
          // the keyboard way to the same filter.
          tabIndex={-1}
          className={cn(
            FLEX_FILL,
            'truncate rounded-sm text-start outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring',
          )}
          onClick={(e) => {
            e.stopPropagation()
            meta?.onCustomerClick?.(row.original.customerId)
          }}
        >
          {row.original.customerName}
        </button>
      )
    },
  },
  {
    accessorKey: 'status',
    header: () => t`Situação`,
    cell: ({ row }) => <AssetSituation asset={row.original} />,
  },
  {
    accessorKey: 'nextCalibrationDate',
    header: () => t`Próx. calibração`,
    cell: ({ row }) => (
      <NextCalibrationCell asset={row.original} showDue={false} />
    ),
  },
]
