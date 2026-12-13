import { t } from '@lingui/core/macro'
import { useState } from 'react'
import { Link, useNavigate } from '@tanstack/react-router'
import type { ColumnDef } from '@tanstack/react-table'

import type { JobListItem } from '@calibra-facil/contracts'
import { formatInstant } from '@calibra-facil/shared/format'
import { assetRouteId } from '@calibra-facil/shared/route-identifiers'
import { DataTable } from '@calibra-facil/ui/data-table'
import { EmptyState } from '@calibra-facil/ui/empty'
import {
  ListFrame,
  ListSearch,
  ListToolbar,
} from '@calibra-facil/ui/list-frame'
import { CalibrationCertificateIcon } from '@calibra-facil/ui/metrology-icons'
import {
  EmptyValue,
  TruncatedText,
  TwoLineCell,
} from '@calibra-facil/ui/table-cells'
import { useDebouncedSearch } from '@calibra-facil/ui/use-debounced-search'

import { CertificateDownloadButton } from '@/features/assets/components/asset-calibration-history'
import { ClientPanel } from '@/features/customers/components/client-detail-ui'
import {
  CUSTOMER_RECORD_LIMIT,
  useCustomerCertificatesData,
  useCustomerDetailData,
} from '@/features/customers/queries'
import { jobRouteId } from '@/lib/route-identifiers'

const columns: ColumnDef<JobListItem>[] = [
  {
    accessorKey: 'certificateName',
    header: () => t`Certificado`,
    // The row opens the certificate's own record (the issued document).
    cell: ({ row }) =>
      row.original.certificateName ? (
        <Link
          to="/dashboard/certificates/$id"
          params={{ id: jobRouteId(row.original) }}
          tabIndex={-1}
          className="font-medium hover:underline"
          onClick={(event) => event.stopPropagation()}
        >
          {row.original.certificateName}
        </Link>
      ) : (
        <EmptyValue />
      ),
  },
  {
    accessorKey: 'assetName',
    header: () => t`Instrumento`,
    meta: { truncate: 'md' },
    cell: ({ row }) => (
      <TwoLineCell
        primary={
          row.original.assetTag ? (
            <Link
              to="/dashboard/assets/$id"
              params={{ id: assetRouteId({ tag: row.original.assetTag }) }}
              tabIndex={-1}
              className="hover:underline"
              onClick={(event) => event.stopPropagation()}
            >
              <TruncatedText>{row.original.assetName ?? '—'}</TruncatedText>
            </Link>
          ) : (
            <TruncatedText>{row.original.assetName ?? '—'}</TruncatedText>
          )
        }
        secondary={
          row.original.assetTag ? (
            <span className="font-mono">{row.original.assetTag}</span>
          ) : null
        }
      />
    ),
  },
  {
    accessorKey: 'jobId',
    header: () => t`Calibração`,
    cell: ({ row }) => (
      <Link
        to="/dashboard/jobs/$id"
        params={{ id: jobRouteId(row.original) }}
        tabIndex={-1}
        className="font-mono tabular-nums hover:underline"
        onClick={(event) => event.stopPropagation()}
      >
        {row.original.jobId}
      </Link>
    ),
  },
  {
    id: 'approvedAt',
    header: () => t`Emitido em`,
    cell: ({ row }) => (
      <span className="tabular-nums">
        {formatInstant(row.original.approvedAt, 'date')}
      </span>
    ),
  },
  {
    id: 'download',
    header: () => t`PDF`,
    meta: { align: 'end' },
    cell: ({ row }) => (
      <CertificateDownloadButton job={row.original} label={t`Baixar`} />
    ),
  },
]

/**
 * Certificados (spec §2.6, new customer tab): the customer's issued
 * certificates (its approved calibrations), newest first, searchable by
 * number, each with its PDF. Release, delivery and withdrawal state per row
 * are not in the list ([API], spec D12): the calibration's page shows them.
 */
export function ClientCertificatesTab({ id }: { id: string }) {
  const navigate = useNavigate()
  const { data: customer } = useCustomerDetailData(id)
  const customerId = customer?.id
  const [page, setPage] = useState(1)
  const [search, setSearch] = useState('')
  const searchBox = useDebouncedSearch({
    committed: search,
    onCommit: (value) => {
      setSearch(value)
      setPage(1)
    },
  })
  const { data, isLoading, error } = useCustomerCertificatesData({
    customerId,
    page,
    search,
  })
  const total = data?.pagination.total ?? 0

  return (
    <ClientPanel
      title={t`Certificados emitidos`}
      description={t`Calibrações aprovadas deste cliente, da mais recente para a mais antiga.`}
      action={
        <Link
          to="/dashboard/clients/$id/calibrations"
          params={{ id }}
          className="text-link text-sm hover:underline"
        >
          {t`Todas as calibrações`}
        </Link>
      }
    >
      <ListFrame>
        <ListToolbar>
          <ListSearch
            value={searchBox.value}
            onValueChange={searchBox.onChange}
            placeholder={t`Buscar por número do certificado ou da calibração…`}
          />
        </ListToolbar>
        <DataTable
          columns={columns}
          data={data?.data ?? []}
          isLoading={customerId === undefined || isLoading}
          itemName={t`certificados`}
          label={t`Certificados do cliente`}
          onRowClick={(job) =>
            void navigate({
              to: '/dashboard/certificates/$id',
              params: { id: jobRouteId(job) },
            })
          }
          pagination={
            total > 0
              ? {
                  page,
                  limit: CUSTOMER_RECORD_LIMIT,
                  total,
                  totalPages: Math.ceil(total / CUSTOMER_RECORD_LIMIT),
                }
              : undefined
          }
          onPageChange={setPage}
          error={
            error ? (
              <EmptyState
                size="sm"
                icon={CalibrationCertificateIcon}
                title={t`Não foi possível carregar os certificados`}
                description={error.message}
              />
            ) : undefined
          }
          empty={
            <EmptyState
              size="sm"
              icon={CalibrationCertificateIcon}
              title={
                search ? t`Nenhum resultado` : t`Nenhum certificado emitido`
              }
              description={
                search
                  ? t`Nenhum certificado corresponde à busca.`
                  : t`Os certificados aparecem aqui quando uma calibração deste cliente é aprovada.`
              }
            />
          }
        />
      </ListFrame>
    </ClientPanel>
  )
}
