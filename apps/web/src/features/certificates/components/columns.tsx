import { t } from '@lingui/core/macro'
import { type ColumnDef } from '@tanstack/react-table'
import { Link } from '@tanstack/react-router'
import { EllipsisIcon, EyeIcon } from 'lucide-react'
import { useQuery } from '@tanstack/react-query'
import type { JobListItem } from '@calibra-facil/contracts'
import { CERTIFICATE_LIFECYCLE_STATUS } from '@calibra-facil/schemas'
import { formatInstant } from '@calibra-facil/shared/format'
import { Button } from '@calibra-facil/ui/button'
import { Menu, MenuItem, MenuPopup, MenuTrigger } from '@calibra-facil/ui/menu'
import { StatusBadge } from '@calibra-facil/ui/status-badge'
import {
  EmptyValue,
  TruncatedText,
  TwoLineCell,
} from '@calibra-facil/ui/table-cells'

import { columnFit, FLEX_FILL } from '@/components/list/column-fit'
import { ROW_ACTIONS_TRIGGER_CLASS } from '@/components/list/row-actions'
import { jobPeekQueryOptions } from '@/features/jobs/components/job-peek'
import { certificateLifecycleOf } from '@/features/jobs/detail-model/record'
import { jobRouteId } from '@/lib/route-identifiers'
import { STATUS_HELP } from '@/lib/status-help'

export type CertificateRow = JobListItem

/**
 * The certificate's title as the laboratory's numbering names it
 * ("Certificado CAL-2026-0125"). The number itself is the calibration code:
 * the numbering issues one number for both (`jobId`).
 */
export function certificateTitleOf(row: {
  certificateName?: string | null
  jobId: string
}): string {
  const jobId = row.jobId
  return row.certificateName?.trim() || t`Certificado ${jobId}`
}

/**
 * Rows on a register page, most recently approved first. The jobs list
 * answers newest-created first and has no sort parameter, so this orders the
 * loaded page only; pages still follow the list's order.
 */
export function sortByApprovalDesc<T extends { approvedAt: string | null }>(
  rows: ReadonlyArray<T>,
): T[] {
  // oxlint-disable-next-line unicorn/no-array-sort -- toSorted needs es2023; this sorts a copy.
  return [...rows].sort((a, b) => approvalTime(b) - approvalTime(a))
}

function approvalTime(row: { approvedAt: string | null }): number {
  const time = Date.parse(row.approvedAt ?? '')
  return Number.isFinite(time) ? time : Number.NEGATIVE_INFINITY
}

/**
 * "Retirado" on a row whose certificate this session already read (its peek
 * or record): the list itself does not carry the lifecycle ([API]), so the
 * mark reads the detail cache and never fetches.
 */
export function WithdrawnMark({ row }: { row: CertificateRow }) {
  const { data } = useQuery({
    ...jobPeekQueryOptions(jobRouteId(row)),
    enabled: false,
  })
  if (!data || certificateLifecycleOf(data) !== 'WITHDRAWN') return null
  return (
    <StatusBadge
      tone={CERTIFICATE_LIFECYCLE_STATUS.tone('WITHDRAWN')}
      description={STATUS_HELP.certificate['WITHDRAWN']}
    >
      {CERTIFICATE_LIFECYCLE_STATUS.label('WITHDRAWN')}
    </StatusBadge>
  )
}

function CertificateLink({ row }: { row: CertificateRow }) {
  return (
    <Link
      to="/dashboard/certificates/$id"
      params={{ id: jobRouteId(row) }}
      className="font-medium font-mono tabular-nums hover:underline"
      // The row is the list's tab stop (peek); the link stays for
      // Cmd/Ctrl-click and a new tab.
      tabIndex={-1}
    >
      {row.jobId}
    </Link>
  )
}

/** The row menu: the certificate's record, or the calibration behind it. */
function CertificateRowActions({ row }: { row: CertificateRow }) {
  const id = jobRouteId(row)
  const jobId = row.jobId
  return (
    <Menu>
      <MenuTrigger
        render={
          <Button
            variant="ghost"
            size="icon-sm"
            className={ROW_ACTIONS_TRIGGER_CLASS}
            aria-label={t`Ações do certificado ${jobId}`}
          />
        }
      >
        <EllipsisIcon />
      </MenuTrigger>
      <MenuPopup align="end">
        <MenuItem
          render={(props) => (
            <Link {...props} to="/dashboard/certificates/$id" params={{ id }}>
              <EyeIcon />
              {t`Abrir certificado`}
            </Link>
          )}
        />
        <MenuItem
          render={(props) => (
            <Link {...props} to="/dashboard/jobs/$id" params={{ id }}>
              <EyeIcon />
              {t`Abrir calibração`}
            </Link>
          )}
        />
      </MenuPopup>
    </Menu>
  )
}

/**
 * The register's columns (spec §3.5, v1 from the jobs list): the number
 * (also the calibration's code), instrument and customer, method revision
 * (wide screens), approval date. Revision, signer, conformity and release are not in the list
 * rows: they show in the peek and the record.
 */
export const certificateColumns: ColumnDef<CertificateRow>[] = [
  {
    accessorKey: 'jobId',
    header: () => t`Nº do certificado`,
    cell: ({ row }) => (
      <span className="flex items-center gap-2">
        <CertificateLink row={row.original} />
        <WithdrawnMark row={row.original} />
      </span>
    ),
  },
  {
    accessorKey: 'assetName',
    header: () => t`Instrumento e cliente`,
    meta: columnFit({ flex: 'full' }),
    cell: ({ row }) => (
      <TwoLineCell
        primary={
          <span className={FLEX_FILL}>
            <span className="flex min-w-0 items-baseline gap-1.5">
              <TruncatedText className="max-w-none font-medium">
                {row.original.assetName || t`Instrumento sem nome`}
              </TruncatedText>
              {row.original.assetTag ? (
                <span className="shrink-0 font-mono text-muted-foreground text-xs">
                  {row.original.assetTag}
                </span>
              ) : null}
            </span>
          </span>
        }
        secondary={
          <TruncatedText className={FLEX_FILL}>
            {row.original.customerName || t`Cliente não informado`}
          </TruncatedText>
        }
      />
    ),
  },
  {
    accessorKey: 'methodName',
    header: () => t`Método`,
    meta: columnFit({ showFrom: '1440' }),
    cell: ({ row }) => {
      const methodVersion = row.original.methodVersion ?? '—'
      return row.original.methodName ? (
        <TwoLineCell
          truncate="sm"
          primary={row.original.methodName}
          secondary={t`rev. ${methodVersion}`}
        />
      ) : (
        <EmptyValue />
      )
    },
  },
  {
    accessorKey: 'approvedAt',
    header: () => t`Aprovado em`,
    cell: ({ row }) =>
      row.original.approvedAt ? (
        <span className="tabular-nums">
          {formatInstant(row.original.approvedAt, 'date')}
        </span>
      ) : (
        <EmptyValue />
      ),
  },
  {
    id: 'actions',
    meta: { align: 'end' },
    cell: ({ row }) => <CertificateRowActions row={row.original} />,
  },
]
