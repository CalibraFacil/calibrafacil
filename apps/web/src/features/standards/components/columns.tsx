import { standardRouteId } from '@calibra-facil/shared/route-identifiers'
import { type ColumnDef } from '@tanstack/react-table'
import {
  REFERENCE_STANDARD_MACHINE,
  REFERENCE_STANDARD_STATUS,
} from '@calibra-facil/schemas/machines'
import { Link } from '@tanstack/react-router'
import { HugeiconsIcon } from '@hugeicons/react'
import {
  AlertCircleIcon,
  Cancel01Icon,
  CheckmarkCircle02Icon,
  Edit02Icon,
  MoreHorizontalIcon,
  RefreshIcon,
  SentIcon,
  ViewIcon,
} from '@hugeicons/core-free-icons'

import { StatusBadge } from '@calibra-facil/ui/status-badge'
import { Button } from '@calibra-facil/ui/button'
import {
  Menu,
  MenuPopup,
  MenuItem,
  MenuSeparator,
  MenuTrigger,
} from '@calibra-facil/ui/menu'
import type {
  StandardListItem,
  StandardStatus,
} from '@/features/standards/types'
import { formatStandardDate } from '@/features/standards/dates'
import { formatCertifiedNumber } from '@/features/standards/uncertainty'
import { pluralize } from '@/features/standards/plural'
import { describeStandardValidity } from '@/features/standards/validity'
import { cn } from '@calibra-facil/ui/utils'

export type ReferenceStandard = StandardListItem

export interface StandardsTableMeta {
  onStatusChange?: (standard: ReferenceStandard, status: StandardStatus) => void
  onDelete?: (standard: ReferenceStandard) => void
}

/** What a standard certifies, in one short phrase ("19 valores", "2 canais"). */
function formatStandardMetrology(standard: ReferenceStandard): string {
  const massCount = standard.metrologyData?.massValues.length ?? 0
  const channelCount = standard.metrologyData?.channels.length ?? 0

  if (massCount > 0 || channelCount > 0) {
    const parts = []
    if (massCount > 0) parts.push(pluralize(massCount, 'valor', 'valores'))
    if (channelCount > 0) {
      parts.push(channelCount === 1 ? '1 canal' : `${channelCount} canais`)
    }
    return parts.join(' + ')
  }

  if (standard.certifiedValues && standard.certifiedValues.length > 0) {
    // Composition profiles are org-shared (the catalog), not per-standard, so
    // they no longer count toward a standard's own certified values.
    const certifiedCount = standard.certifiedValues.filter(
      (value) => value.compositionProfile !== true,
    ).length

    if (certifiedCount > 0) {
      return pluralize(certifiedCount, 'valor', 'valores')
    }
  }
  if (standard.uncertainty != null && standard.uncertaintyUnit) {
    return `U = ${formatCertifiedNumber(standard.uncertainty)} ${standard.uncertaintyUnit}`
  }
  return '—'
}

/**
 * Due date with the validity verdict under it: plain muted text while the
 * certificate is comfortably valid, a tinted pill once it is inside the
 * 30-day window or expired.
 */
export function StandardDueDate({
  standard,
  inline = false,
  className,
}: {
  standard: ReferenceStandard
  /** One wrapping line ("Vence 13/08/2027 · pill") instead of a stack. */
  inline?: boolean
  className?: string
}) {
  const validity = describeStandardValidity(
    standard.daysUntilExpiry,
    standard.isExpired,
  )
  if (inline) {
    return (
      <span
        className={cn('flex flex-wrap items-center gap-x-2 gap-y-1', className)}
      >
        <span className="text-muted-foreground text-xs tabular-nums">
          Próxima {formatStandardDate(standard.nextCalibrationDate)}
        </span>
        {validity.needsAttention ? (
          <StatusBadge tone={validity.tone}>{validity.label}</StatusBadge>
        ) : null}
      </span>
    )
  }
  return (
    <div className={cn('flex flex-col items-start gap-1', className)}>
      <span className="tabular-nums">
        {formatStandardDate(standard.nextCalibrationDate)}
      </span>
      {validity.needsAttention ? (
        <StatusBadge tone={validity.tone}>{validity.label}</StatusBadge>
      ) : (
        <span className="text-muted-foreground text-xs tabular-nums">
          {validity.label}
        </span>
      )}
    </div>
  )
}

export function StandardStatusBadge({ status }: { status: StandardStatus }) {
  return (
    <StatusBadge tone={REFERENCE_STANDARD_STATUS.tone(status)}>
      {REFERENCE_STANDARD_STATUS.label(status)}
    </StatusBadge>
  )
}

/** The "…" menu of a standard (table row and phone row share it). */
export function StandardRowActions({
  standard,
  meta,
}: {
  standard: ReferenceStandard
  meta?: StandardsTableMeta
}) {
  const id = standardRouteId(standard)
  return (
    <Menu>
      <MenuTrigger
        render={
          <Button
            variant="ghost"
            size="icon"
            aria-label={`Mais ações para ${standard.name}`}
          />
        }
      >
        <HugeiconsIcon icon={MoreHorizontalIcon} className="size-4" />
      </MenuTrigger>
      <MenuPopup align="end">
        <MenuItem
          render={(props) => (
            <Link
              {...props}
              to="/dashboard/standards/$id"
              params={{ id }}
              className={cn(props.className, 'flex w-full items-center')}
            >
              <HugeiconsIcon icon={ViewIcon} className="mr-2 size-4" />
              Ver detalhes
            </Link>
          )}
        />
        <MenuItem
          render={(props) => (
            <Link
              {...props}
              to="/dashboard/standards/$id/edit"
              params={{ id }}
              className={cn(props.className, 'flex w-full items-center')}
            >
              <HugeiconsIcon icon={Edit02Icon} className="mr-2 size-4" />
              Editar
            </Link>
          )}
        />
        <MenuItem
          render={(props) => (
            <Link
              {...props}
              to="/dashboard/standards/$id/edit"
              params={{ id }}
              search={{ renew: true }}
              className={cn(props.className, 'flex w-full items-center')}
            >
              <HugeiconsIcon icon={RefreshIcon} className="mr-2 size-4" />
              Renovar certificado
            </Link>
          )}
        />
        <MenuSeparator />
        {standard.status === 'ACTIVE' && (
          <>
            <MenuItem
              onClick={() =>
                meta?.onStatusChange?.(standard, 'SENT_FOR_CALIBRATION')
              }
            >
              <HugeiconsIcon icon={SentIcon} className="mr-2 size-4" />
              Enviar para calibração
            </MenuItem>
            <MenuItem
              onClick={() =>
                meta?.onStatusChange?.(standard, 'OUT_OF_TOLERANCE')
              }
            >
              <HugeiconsIcon icon={AlertCircleIcon} className="mr-2 size-4" />
              Marcar fora de tolerância
            </MenuItem>
          </>
        )}
        {/* Out of tolerance or sent for calibration: back to use only by
            renewing the certificate (the menu item above), never here. */}
        {REFERENCE_STANDARD_MACHINE.canTransition(
          standard.status,
          'set_status',
          'ACTIVE',
        ) &&
          standard.status !== 'INACTIVE' && (
            <MenuItem
              onClick={() => meta?.onStatusChange?.(standard, 'ACTIVE')}
            >
              <HugeiconsIcon
                icon={CheckmarkCircle02Icon}
                className="mr-2 size-4"
              />
              Reativar
            </MenuItem>
          )}
        <MenuSeparator />
        <MenuItem
          onClick={() => meta?.onDelete?.(standard)}
          className="text-destructive-foreground"
        >
          <HugeiconsIcon icon={Cancel01Icon} className="mr-2 size-4" />
          Remover
        </MenuItem>
      </MenuPopup>
    </Menu>
  )
}

export const standardsColumns: ColumnDef<ReferenceStandard>[] = [
  {
    accessorKey: 'name',
    header: 'Padrão',
    cell: ({ row }) => (
      <div className="min-w-0">
        <Link
          to="/dashboard/standards/$id"
          params={{ id: standardRouteId(row.original) }}
          className="font-medium hover:underline"
        >
          {row.original.name}
        </Link>
        {row.original.type && (
          <p className="text-muted-foreground text-xs">{row.original.type}</p>
        )}
      </div>
    ),
  },
  {
    accessorKey: 'serialNumber',
    header: 'Nº de série',
    cell: ({ row }) => (
      <span className="font-mono text-[0.8125rem] whitespace-nowrap">
        {row.original.serialNumber}
      </span>
    ),
  },
  {
    accessorKey: 'certificateNumber',
    header: 'Certificado',
    cell: ({ row }) => (
      <div className="min-w-0">
        <span className="font-mono text-[0.8125rem] whitespace-nowrap">
          {row.original.certificateNumber}
        </span>
        {row.original.calibratedBy && (
          <p className="max-w-56 truncate text-muted-foreground text-xs">
            {row.original.calibratedBy}
          </p>
        )}
      </div>
    ),
  },
  {
    id: 'metrology',
    header: 'Metrologia',
    cell: ({ row }) => (
      <span className="text-sm tabular-nums whitespace-nowrap">
        {formatStandardMetrology(row.original)}
      </span>
    ),
  },
  {
    accessorKey: 'nextCalibrationDate',
    header: 'Próxima calibração',
    cell: ({ row }) => <StandardDueDate standard={row.original} />,
  },
  {
    accessorKey: 'status',
    header: 'Status',
    cell: ({ row }) => <StandardStatusBadge status={row.original.status} />,
  },
  {
    id: 'actions',
    cell: ({ row, table }) => {
      // oxlint-disable-next-line typescript/consistent-type-assertions -- TanStack table meta is supplied by this table instance.
      const meta = table.options.meta as StandardsTableMeta | undefined
      return <StandardRowActions standard={row.original} meta={meta} />
    },
  },
]
