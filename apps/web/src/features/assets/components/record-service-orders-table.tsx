import { Link, useNavigate } from '@tanstack/react-router'
import type { ColumnDef } from '@tanstack/react-table'

import type { ServiceOrdersListResponse } from '@calibra-facil/contracts'
import { formatInstant } from '@calibra-facil/shared/format'
import { DataTable } from '@calibra-facil/ui/data-table'
import { EmptyState } from '@calibra-facil/ui/empty'
import { ServiceOrderIcon } from '@calibra-facil/ui/metrology-icons'
import { EmptyValue, TruncatedText } from '@calibra-facil/ui/table-cells'

import { ServiceOrderStatusBadge } from '@/features/service-orders/components/service-order-status-badge'

export type RecordServiceOrder = ServiceOrdersListResponse['data'][number]

function orderColumns(
  showInstrument: boolean,
): ColumnDef<RecordServiceOrder>[] {
  return [
    {
      accessorKey: 'serviceOrderNumber',
      header: 'OS',
      cell: ({ row }) => (
        <Link
          to="/dashboard/service-orders/$publicId"
          params={{ publicId: row.original.publicId }}
          tabIndex={-1}
          className="font-medium font-mono tabular-nums hover:underline"
        >
          {row.original.serviceOrderNumber}
        </Link>
      ),
    },
    ...(showInstrument
      ? [
          {
            accessorKey: 'assetName',
            header: 'Instrumento',
            meta: { truncate: 'md' },
            cell: ({ row }) => (
              <TruncatedText>{row.original.assetName}</TruncatedText>
            ),
          } satisfies ColumnDef<RecordServiceOrder>,
        ]
      : []),
    {
      id: 'openedAt',
      header: 'Entrada',
      cell: ({ row }) => (
        <span className="tabular-nums">
          {formatInstant(row.original.openedAt, 'date')}
        </span>
      ),
    },
    {
      accessorKey: 'status',
      header: 'Situação',
      cell: ({ row }) => (
        <ServiceOrderStatusBadge status={row.original.status} />
      ),
    },
    {
      accessorKey: 'responsibleTechnicianName',
      header: 'Técnico',
      meta: { truncate: 'xs' },
      cell: ({ row }) =>
        row.original.responsibleTechnicianName || <EmptyValue />,
    },
  ]
}

/**
 * The service orders of a record (an instrument, a customer), newest first.
 * An OS and a calibration of the same instrument are listed side by side, not
 * linked: the job ↔ OS link is not in the contracts ([API], spec D8).
 */
export function RecordServiceOrdersTable({
  orders,
  isLoading,
  error,
  showInstrument = false,
  label,
  pagination,
  onPageChange,
}: {
  orders: RecordServiceOrder[]
  isLoading: boolean
  error: Error | null
  showInstrument?: boolean
  label: string
  /** Page footer, when the orders span more than one page. */
  pagination?: {
    page: number
    limit: number
    total: number
    totalPages: number
  }
  onPageChange?: (page: number) => void
}) {
  const navigate = useNavigate()
  return (
    <DataTable
      columns={orderColumns(showInstrument)}
      data={orders}
      isLoading={isLoading}
      itemName="ordens de serviço"
      label={label}
      loadingRows={3}
      pagination={pagination}
      onPageChange={onPageChange}
      onRowClick={(order) =>
        void navigate({
          to: '/dashboard/service-orders/$publicId',
          params: { publicId: order.publicId },
        })
      }
      error={
        error ? (
          <EmptyState
            size="sm"
            icon={ServiceOrderIcon}
            title="Não foi possível carregar as ordens de serviço"
            description={error.message}
          />
        ) : undefined
      }
      empty={
        <EmptyState
          size="sm"
          icon={ServiceOrderIcon}
          title="Nenhuma ordem de serviço"
          description="As OS abertas no balcão aparecem aqui com a situação atual."
        />
      }
    />
  )
}
