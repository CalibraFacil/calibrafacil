import { useState } from 'react'
import { Link, useNavigate } from '@tanstack/react-router'
import type { ColumnDef } from '@tanstack/react-table'
import { PlusIcon } from 'lucide-react'

import type { CalibrationRequestListItem } from '@calibra-facil/contracts'
import { CALIBRATION_REQUEST_STATUS } from '@calibra-facil/schemas/machines'
import { formatInstant, formatNumber } from '@calibra-facil/shared/format'
import { Button } from '@calibra-facil/ui/button'
import { DataTable } from '@calibra-facil/ui/data-table'
import { EmptyState } from '@calibra-facil/ui/empty'
import { CalibrationRequestIcon } from '@calibra-facil/ui/metrology-icons'
import { StatusBadge } from '@calibra-facil/ui/status-badge'
import { EmptyValue } from '@calibra-facil/ui/table-cells'

import { usePeekCan } from '@/components/list/peek-access'
import { RecordServiceOrdersTable } from '@/features/assets/components/record-service-orders-table'
import { ClientPanel } from '@/features/customers/components/client-detail-ui'
import {
  CUSTOMER_RECORD_LIMIT,
  useCustomerDetailData,
  useCustomerRequestsData,
  useCustomerServiceOrdersData,
} from '@/features/customers/queries'
import { STATUS_HELP } from '@/lib/status-help'

function pagination(page: number, total: number) {
  return total > CUSTOMER_RECORD_LIMIT
    ? {
        page,
        limit: CUSTOMER_RECORD_LIMIT,
        total,
        totalPages: Math.ceil(total / CUSTOMER_RECORD_LIMIT),
      }
    : undefined
}

const requestColumns: ColumnDef<CalibrationRequestListItem>[] = [
  {
    accessorKey: 'id',
    header: 'Solicitação',
    cell: ({ row }) => (
      <Link
        to="/dashboard/requests/$id"
        params={{ id: String(row.original.id) }}
        tabIndex={-1}
        className="font-medium font-mono tabular-nums hover:underline"
      >
        #{row.original.id}
      </Link>
    ),
  },
  {
    id: 'submittedAt',
    header: 'Enviada em',
    cell: ({ row }) => (
      <span className="tabular-nums">
        {formatInstant(row.original.submittedAt, 'date')}
      </span>
    ),
  },
  {
    accessorKey: 'itemCount',
    header: 'Instrumentos',
    meta: { numeric: true },
    cell: ({ row }) => formatNumber(row.original.itemCount),
  },
  {
    accessorKey: 'status',
    header: 'Situação',
    cell: ({ row }) => (
      <StatusBadge
        tone={CALIBRATION_REQUEST_STATUS.tone(row.original.status)}
        description={STATUS_HELP.calibrationRequest[row.original.status]}
      >
        {CALIBRATION_REQUEST_STATUS.label(row.original.status)}
      </StatusBadge>
    ),
  },
  {
    accessorKey: 'submittedByName',
    header: 'Enviada por',
    meta: { truncate: 'sm' },
    cell: ({ row }) => row.original.submittedByName || <EmptyValue />,
  },
]

/**
 * Pedidos (spec §2.6, new customer tab): what the customer asked for and
 * what came in, as two registers: the requests sent from the portal and the
 * service orders opened at the counter. A request converts into calibrations,
 * not into an OS (spec D6 [API]), so the two are not linked here.
 */
export function ClientOrdersTab({ id }: { id: string }) {
  const navigate = useNavigate()
  const can = usePeekCan()
  const { data: customer } = useCustomerDetailData(id)
  const customerId = customer?.id
  const [requestsPage, setRequestsPage] = useState(1)
  const [ordersPage, setOrdersPage] = useState(1)
  const requests = useCustomerRequestsData({ customerId, page: requestsPage })
  const orders = useCustomerServiceOrdersData({
    customerId,
    page: ordersPage,
  })
  const newOrder =
    customerId !== undefined && can({ service_order: ['create'] }) ? (
      <Button
        variant="outline"
        size="sm"
        render={
          <Link to="/dashboard/service-orders/new" search={{ customerId }} />
        }
      >
        <PlusIcon />
        Nova OS
      </Button>
    ) : null

  return (
    <div className="flex flex-col gap-8">
      <ClientPanel
        title="Solicitações do portal"
        description="Pedidos de calibração enviados pelo cliente, com a situação da análise."
      >
        <DataTable
          columns={requestColumns}
          data={requests.data?.data ?? []}
          isLoading={customerId === undefined || requests.isLoading}
          itemName="solicitações"
          label="Solicitações do cliente"
          loadingRows={3}
          onRowClick={(request) =>
            void navigate({
              to: '/dashboard/requests/$id',
              params: { id: String(request.id) },
            })
          }
          pagination={pagination(
            requestsPage,
            requests.data?.pagination.total ?? 0,
          )}
          onPageChange={setRequestsPage}
          error={
            requests.error ? (
              <EmptyState
                size="sm"
                icon={CalibrationRequestIcon}
                title="Não foi possível carregar as solicitações"
                description={requests.error.message}
              />
            ) : undefined
          }
          empty={
            <EmptyState
              size="sm"
              icon={CalibrationRequestIcon}
              title="Nenhuma solicitação"
              description="As solicitações que o cliente enviar pelo portal aparecem aqui."
            />
          }
        />
      </ClientPanel>

      <ClientPanel
        title="Ordens de serviço"
        description="Instrumentos recebidos no balcão ou em campo, com a situação atual."
        action={newOrder}
      >
        <RecordServiceOrdersTable
          orders={orders.data?.data ?? []}
          isLoading={customerId === undefined || orders.isLoading}
          error={orders.error}
          showInstrument
          label="Ordens de serviço do cliente"
          pagination={pagination(
            ordersPage,
            orders.data?.pagination.total ?? 0,
          )}
          onPageChange={setOrdersPage}
        />
      </ClientPanel>
    </div>
  )
}
