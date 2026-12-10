import type { JobStatus } from '@calibra-facil/schemas'
import { JOB_STATUS } from '@calibra-facil/schemas'
import { JobStatusBadge } from '@/features/jobs/components/job-status-badge'
import { Link, useNavigate } from '@tanstack/react-router'
import { useState } from 'react'
import { type ColumnDef } from '@tanstack/react-table'
import { HugeiconsIcon } from '@hugeicons/react'
import {
  Alert02Icon,
  Calendar03Icon,
  MoreHorizontalIcon,
  ViewIcon,
} from '@hugeicons/core-free-icons'

import {
  useCustomerAssetsData,
  useCustomerDetailData,
  useCustomerJobsData,
} from '@/features/customers/queries'
import {
  dueCountPhrase,
  summarizeAssetDue,
} from '@/features/customers/due-model'
import { FLEET_DUE_SOON_DAYS } from '@calibra-facil/shared/fleet-due'
import { useClampedPage } from '@calibra-facil/ui/use-clamped-page'
import { useDebouncedSearch } from '@calibra-facil/ui/use-debounced-search'
import type { CustomerJob } from '@/features/customers/types'
import { Button } from '@calibra-facil/ui/button'
import { Alert, AlertDescription, AlertTitle } from '@calibra-facil/ui/alert'
import { Menu, MenuPopup, MenuItem, MenuTrigger } from '@calibra-facil/ui/menu'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
} from '@calibra-facil/ui/select'
import { EmptyState } from '@calibra-facil/ui/empty'
import {
  ListFooter,
  ListFrame,
  ListPagination,
  ListSearch,
  ListToolbar,
} from '@calibra-facil/ui/list-frame'
import { CalibrationIcon } from '@calibra-facil/ui/metrology-icons'
import { DataTable } from '@calibra-facil/ui/data-table'
import { cn } from '@calibra-facil/ui/utils'
import { jobRouteId } from '@/lib/route-identifiers'
import { ClientPanel } from '@/features/customers/components/client-detail-ui'
import { formatInstant, formatNumber } from '@calibra-facil/shared/format'

function formatJobDate(job: CustomerJob): string {
  return formatInstant(
    job.performedAt ?? job.approvedAt ?? job.createdAt,
    'date',
  )
}

const calibrationColumns: ColumnDef<CustomerJob>[] = [
  {
    accessorKey: 'jobId',
    header: 'Calibração',
    cell: ({ row }) => (
      <Link
        to="/dashboard/jobs/$id"
        params={{ id: jobRouteId(row.original) }}
        className="whitespace-nowrap font-medium font-mono hover:underline"
      >
        {row.original.jobId}
      </Link>
    ),
  },
  {
    accessorKey: 'assetName',
    header: 'Ativo',
    cell: ({ row }) => (
      <div>
        <span className="font-medium">{row.original.assetName || '-'}</span>
        {row.original.assetTag && (
          <span className="text-sm text-muted-foreground ml-2">
            ({row.original.assetTag})
          </span>
        )}
      </div>
    ),
  },
  {
    accessorKey: 'serviceName',
    header: 'Serviço',
    cell: ({ row }) => (
      <div>
        {row.original.serviceName || '-'}
        {row.original.methodName && (
          <span className="block text-xs text-muted-foreground">
            {row.original.methodName} v{row.original.methodVersion}
          </span>
        )}
      </div>
    ),
  },
  {
    accessorKey: 'technicianName',
    header: 'Técnico',
    cell: ({ row }) =>
      row.original.technicianName || (
        <span className="text-muted-foreground italic">Não atribuído</span>
      ),
  },
  {
    id: 'date',
    header: 'Data',
    cell: ({ row }) => formatJobDate(row.original),
  },
  {
    accessorKey: 'status',
    header: 'Status',
    cell: ({ row }) => {
      return <JobStatusBadge status={row.original.status} />
    },
  },
  {
    id: 'actions',
    cell: ({ row }) => (
      <Menu>
        <MenuTrigger
          render={
            <Button variant="ghost" size="icon" aria-label="Mais ações" />
          }
        >
          <HugeiconsIcon icon={MoreHorizontalIcon} className="h-4 w-4" />
        </MenuTrigger>
        <MenuPopup align="end">
          <MenuItem
            render={(props) => (
              <Link
                {...props}
                to="/dashboard/jobs/$id"
                params={{ id: jobRouteId(row.original) }}
                className={cn(props.className, 'w-full flex items-center')}
              >
                <HugeiconsIcon icon={ViewIcon} className="mr-2 h-4 w-4" />
                Ver detalhes
              </Link>
            )}
          />
          {row.original.status === 'DRAFT' && (
            <MenuItem
              render={(props) => (
                <Link
                  {...props}
                  to="/dashboard/jobs/$id/execute"
                  params={{ id: jobRouteId(row.original) }}
                  className={cn(props.className, 'w-full flex items-center')}
                >
                  <HugeiconsIcon
                    icon={Calendar03Icon}
                    className="mr-2 h-4 w-4"
                  />
                  Iniciar execução
                </Link>
              )}
            />
          )}
          {(row.original.status === 'IN_PROGRESS' ||
            row.original.status === 'REJECTED') && (
            <MenuItem
              render={(props) => (
                <Link
                  {...props}
                  to="/dashboard/jobs/$id/execute"
                  params={{ id: jobRouteId(row.original) }}
                  className={cn(props.className, 'w-full flex items-center')}
                >
                  <HugeiconsIcon
                    icon={Calendar03Icon}
                    className="mr-2 h-4 w-4"
                  />
                  Continuar execução
                </Link>
              )}
            />
          )}
        </MenuPopup>
      </Menu>
    ),
  },
]

export function ClientCalibrationsTab({ id }: { id: string }) {
  const navigate = useNavigate()
  const [requestedPage, setPage] = useState(1)
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState<JobStatus | ''>('')
  const searchBox = useDebouncedSearch({
    committed: search,
    onCommit: (value) => {
      setSearch(value)
      setPage(1)
    },
  })

  const limit = 20

  const { data: customer } = useCustomerDetailData(id)

  const customerId = customer?.id

  const { data, isPlaceholderData, error, refetch, isFetching } =
    useCustomerJobsData({
      customerId,
      page: requestedPage,
      limit,
      search,
      statusFilter,
    })
  const { data: assetsData } = useCustomerAssetsData({
    customerId,
    page: 1,
    limit: 100,
    search: '',
  })
  const due = summarizeAssetDue(
    assetsData?.data ?? [],
    new Date(),
    assetsData?.pagination?.total,
  )

  const rows = data?.data ?? []
  const total = data?.pagination.total ?? 0
  const { page, urlSync, isLoading } = useClampedPage({
    page: requestedPage,
    pageSize: limit,
    total,
    query: { data, isPlaceholderData },
    rowCount: rows.length,
    onPageChange: setPage,
  })
  const hasFilters = Boolean(search || statusFilter)

  return (
    <ClientPanel
      title="Histórico de calibrações"
      description="Ordens, certificados e execuções vinculadas a este cliente."
    >
      {due.overdue > 0 || due.dueSoon > 0 ? (
        <Alert variant={due.overdue > 0 ? 'error' : 'warning'}>
          <HugeiconsIcon icon={Alert02Icon} />
          <AlertTitle>
            {due.overdue > 0
              ? dueCountPhrase(
                  due.overdue,
                  due,
                  'instrumento com calibração vencida',
                  'instrumentos com calibração vencida',
                )
              : `${dueCountPhrase(due.dueSoon, due, 'instrumento vence', 'instrumentos vencem')} em ${FLEET_DUE_SOON_DAYS} dias`}
          </AlertTitle>
          <AlertDescription>
            {due.overdue > 0 && due.dueSoon > 0
              ? `Além disso, ${due.complete ? '' : 'ao menos '}${formatNumber(due.dueSoon)} vencem em ${FLEET_DUE_SOON_DAYS} dias. `
              : ''}
            Abra uma calibração para recalibrar ou veja os instrumentos do
            cliente.
            <span className="mt-2 flex flex-wrap gap-2">
              <Button
                variant="outline"
                size="sm"
                render={
                  <Link to="/dashboard/clients/$id/assets" params={{ id }} />
                }
              >
                Ver instrumentos
              </Button>
              <Button
                variant="outline"
                size="sm"
                render={<Link to="/dashboard/jobs/new" />}
              >
                Nova calibração
              </Button>
            </span>
          </AlertDescription>
        </Alert>
      ) : null}

      {error ? (
        <Alert variant="error">
          <HugeiconsIcon icon={Alert02Icon} />
          <AlertTitle>Não foi possível carregar as calibrações.</AlertTitle>
          <AlertDescription>
            {error.message}
            <Button
              variant="outline"
              size="sm"
              className="w-fit"
              loading={isFetching}
              onClick={() => void refetch()}
            >
              Tentar novamente
            </Button>
          </AlertDescription>
        </Alert>
      ) : !isLoading && !hasFilters && total === 0 ? (
        <div className="rounded-xl border bg-card">
          <EmptyState
            icon={CalibrationIcon}
            title="Nenhuma calibração ainda"
            description="Este cliente ainda não tem calibrações. Abra a primeira para um dos instrumentos dele."
            actions={
              <Button render={<Link to="/dashboard/jobs/new" />}>
                Nova calibração
              </Button>
            }
          />
        </div>
      ) : (
        <ListFrame>
          <ListToolbar>
            <ListSearch
              value={searchBox.value}
              onValueChange={searchBox.onChange}
              placeholder="Buscar por número da calibração…"
            />
            <Select
              value={statusFilter || 'all'}
              onValueChange={(value) => {
                setStatusFilter(JOB_STATUS.parse(value) ?? '')
                setPage(1)
              }}
            >
              <SelectTrigger
                size="sm"
                aria-label="Filtrar por status"
                className="sm:w-48"
              >
                <span>
                  {statusFilter
                    ? JOB_STATUS.label(statusFilter)
                    : 'Todos os status'}
                </span>
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Todos os status</SelectItem>
                {JOB_STATUS.options.map((option) => (
                  <SelectItem key={option.value} value={option.value}>
                    {option.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </ListToolbar>

          {!isLoading && rows.length === 0 && hasFilters ? (
            <div className="rounded-xl border bg-card">
              <EmptyState
                size="sm"
                icon={CalibrationIcon}
                title="Nenhum resultado"
                description="Nenhuma calibração corresponde à busca ou ao filtro."
                actions={
                  <Button
                    variant="outline"
                    onClick={() => {
                      searchBox.reset()
                      setSearch('')
                      setStatusFilter('')
                      setPage(1)
                    }}
                  >
                    Limpar filtros
                  </Button>
                }
              />
            </div>
          ) : (
            <DataTable
              columns={calibrationColumns}
              data={rows}
              isLoading={isLoading}
              itemName="calibrações"
              onRowClick={(job) =>
                navigate({
                  to: '/dashboard/jobs/$id',
                  params: { id: jobRouteId(job) },
                })
              }
            />
          )}

          {total > 0 ? (
            <ListFooter>
              <ListPagination
                page={page}
                pageSize={limit}
                total={total}
                onPageChange={setPage}
                itemLabel="calibrações"
                label="Paginação de calibrações"
              />
            </ListFooter>
          ) : null}
        </ListFrame>
      )}
      {urlSync}
    </ClientPanel>
  )
}
