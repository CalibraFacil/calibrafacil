import { plural, t } from '@lingui/core/macro'
import { standardRouteId } from '@calibra-facil/shared/route-identifiers'
import { type ColumnDef } from '@tanstack/react-table'
import {
  REFERENCE_STANDARD_MACHINE,
  REFERENCE_STANDARD_STATUS,
} from '@calibra-facil/schemas/machines'
import { Link } from '@tanstack/react-router'
import {
  CircleAlertIcon,
  CircleCheckIcon,
  EllipsisIcon,
  EyeIcon,
  PencilIcon,
  RefreshCwIcon,
  SendIcon,
  XIcon,
} from 'lucide-react'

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
import { describeStandardValidity } from '@/features/standards/validity'
import { STATUS_TONE } from '@calibra-facil/ui/status-tone'
import {
  EmptyValue,
  TruncatedText,
  TwoLineCell,
} from '@calibra-facil/ui/table-cells'
import { columnFit, FLEX_FILL } from '@/components/list/column-fit'
import { cn } from '@calibra-facil/ui/utils'
import { ROW_ACTIONS_TRIGGER_CLASS } from '@/components/list/row-actions'
import { STATUS_HELP } from '@/lib/status-help'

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
    if (massCount > 0) {
      parts.push(
        plural(massCount, {
          0: '0 valores',
          one: '# valor',
          other: '# valores',
        }),
      )
    }
    if (channelCount > 0) {
      parts.push(
        plural(channelCount, {
          0: '0 canais',
          one: '# canal',
          other: '# canais',
        }),
      )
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
      return plural(certifiedCount, {
        0: '0 valores',
        one: '# valor',
        other: '# valores',
      })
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
    const nextDate = formatStandardDate(standard.nextCalibrationDate)
    return (
      <span
        className={cn('flex flex-wrap items-center gap-x-2 gap-y-1', className)}
      >
        <span className="text-muted-foreground text-xs tabular-nums">
          {t`Próxima ${nextDate}`}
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

/**
 * The list's due cell: the date over the verdict, as a status dot and word
 * (not a pill), so the row stays two lines.
 */
function StandardDueCell({ standard }: { standard: ReferenceStandard }) {
  const validity = describeStandardValidity(
    standard.daysUntilExpiry,
    standard.isExpired,
  )
  return (
    <TwoLineCell
      primary={formatStandardDate(standard.nextCalibrationDate)}
      secondary={
        validity.needsAttention ? (
          // Inline (not inline-flex), so the line keeps the cell's 16 px.
          <span className={cn('font-medium', STATUS_TONE[validity.tone].text)}>
            <span
              aria-hidden
              className={cn(
                'me-1.5 inline-block size-1.5 rounded-full align-middle',
                STATUS_TONE[validity.tone].dot,
              )}
            />
            {validity.label}
          </span>
        ) : (
          validity.label
        )
      }
    />
  )
}

export function StandardStatusBadge({ status }: { status: StandardStatus }) {
  return (
    <StatusBadge
      tone={REFERENCE_STANDARD_STATUS.tone(status)}
      description={STATUS_HELP.referenceStandard[status]}
    >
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
  const standardName = standard.name
  return (
    <Menu>
      <MenuTrigger
        render={
          <Button
            variant="ghost"
            size="icon-sm"
            className={ROW_ACTIONS_TRIGGER_CLASS}
            aria-label={t`Mais ações para ${standardName}`}
          />
        }
      >
        <EllipsisIcon className="size-4" />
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
              <EyeIcon className="mr-2 size-4" />
              {t`Ver detalhes`}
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
              <PencilIcon className="mr-2 size-4" />
              {t`Editar`}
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
              <RefreshCwIcon className="mr-2 size-4" />
              {t`Renovar certificado`}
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
              <SendIcon className="mr-2 size-4" />
              {t`Enviar para calibração`}
            </MenuItem>
            <MenuItem
              onClick={() =>
                meta?.onStatusChange?.(standard, 'OUT_OF_TOLERANCE')
              }
            >
              <CircleAlertIcon className="mr-2 size-4" />
              {t`Marcar fora de tolerância`}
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
              <CircleCheckIcon className="mr-2 size-4" />
              {t`Reativar`}
            </MenuItem>
          )}
        <MenuSeparator />
        <MenuItem
          onClick={() => meta?.onDelete?.(standard)}
          className="text-destructive-foreground"
        >
          <XIcon className="mr-2 size-4" />
          {t`Remover`}
        </MenuItem>
      </MenuPopup>
    </Menu>
  )
}

export const standardsColumns: ColumnDef<ReferenceStandard>[] = [
  {
    accessorKey: 'name',
    header: () => t`Padrão`,
    meta: columnFit({ flex: 'full' }),
    cell: ({ row }) => (
      <TwoLineCell
        primary={
          <TruncatedText className={FLEX_FILL} text={row.original.name}>
            <Link
              to="/dashboard/standards/$id"
              params={{ id: standardRouteId(row.original) }}
              // The row is the list's tab stop (peek); the link stays for
              // Cmd/Ctrl-click and a new tab.
              tabIndex={-1}
              className="font-medium hover:underline"
            >
              {row.original.name}
            </Link>
          </TruncatedText>
        }
        secondary={
          row.original.type ? (
            <TruncatedText className={FLEX_FILL}>
              {row.original.type}
            </TruncatedText>
          ) : null
        }
      />
    ),
  },
  {
    accessorKey: 'serialNumber',
    header: () => t`Nº de série`,
    meta: columnFit({ showFrom: '1440' }),
    cell: ({ row }) => (
      <span className="font-mono">{row.original.serialNumber}</span>
    ),
  },
  {
    accessorKey: 'certificateNumber',
    header: () => t`Certificado`,
    meta: columnFit({ showFrom: 'xl' }),
    cell: ({ row }) => (
      <TwoLineCell
        primary={
          <span className="font-mono">{row.original.certificateNumber}</span>
        }
        secondary={
          row.original.calibratedBy ? (
            <span className="block max-w-48 truncate">
              {row.original.calibratedBy}
            </span>
          ) : null
        }
      />
    ),
  },
  {
    id: 'metrology',
    header: () => t`Metrologia`,
    meta: columnFit({ showFrom: '1440' }),
    cell: ({ row }) => {
      const metrology = formatStandardMetrology(row.original)
      return metrology === '—' ? <EmptyValue /> : metrology
    },
  },
  {
    accessorKey: 'nextCalibrationDate',
    header: () => t`Próxima calibração`,
    cell: ({ row }) => <StandardDueCell standard={row.original} />,
  },
  {
    accessorKey: 'status',
    header: () => t`Status`,
    cell: ({ row }) => <StandardStatusBadge status={row.original.status} />,
  },
  {
    id: 'actions',
    meta: { align: 'end' },
    cell: ({ row, table }) => {
      // oxlint-disable-next-line typescript/consistent-type-assertions -- TanStack table meta is supplied by this table instance.
      const meta = table.options.meta as StandardsTableMeta | undefined
      return <StandardRowActions standard={row.original} meta={meta} />
    },
  },
]
