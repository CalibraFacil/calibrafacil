import { plural, t } from '@lingui/core/macro'
import type { JobStatus } from '@calibra-facil/schemas'
import { JOB_STATUS } from '@calibra-facil/schemas'
import { JobStatusBadge } from '@/features/jobs/components/job-status-badge'
import { Link, useNavigate } from '@tanstack/react-router'
import { useState } from 'react'
import { type ColumnDef } from '@tanstack/react-table'
import {
  EllipsisIcon,
  EyeIcon,
  PlayIcon,
  TriangleAlertIcon,
} from 'lucide-react'

import {
  CUSTOMERS_LIST_LIMIT,
  useCustomerAssetsData,
  useCustomerDetailData,
  useCustomerJobsData,
} from '@/features/customers/queries'
import { summarizeAssetDue } from '@/features/customers/due-model'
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
import { TableState } from '@calibra-facil/ui/table'
import {
  EmptyValue,
  TruncatedText,
  TwoLineCell,
} from '@calibra-facil/ui/table-cells'
import { cn } from '@calibra-facil/ui/utils'
import { columnFit, FLEX_FILL } from '@/components/list/column-fit'
import { ROW_ACTIONS_TRIGGER_CLASS } from '@/components/list/row-actions'
import {
  StackedRow,
  StackedRows,
  StackedRowsSkeleton,
} from '@/shared/stacked-rows'
import { recordRouteId } from '@/lib/route-identifiers'
import { ClientPanel } from '@/features/customers/components/client-detail-ui'
import { formatInstant, formatNumber } from '@calibra-facil/shared/format'

function formatJobDate(job: CustomerJob): string {
  return formatInstant(
    job.performedAt ?? job.approvedAt ?? job.createdAt,
    'date',
  )
}

function executionEntry(status: JobStatus) {
  if (status === 'DRAFT') return t`Iniciar execução`
  if (status === 'IN_PROGRESS' || status === 'REJECTED') {
    return t`Continuar execução`
  }
  return null
}

function CalibrationRowActions({ job }: { job: CustomerJob }) {
  const execution = executionEntry(job.status)
  const jobId = job.jobId
  return (
    <Menu>
      <MenuTrigger
        render={
          <Button
            variant="ghost"
            size="icon-sm"
            className={ROW_ACTIONS_TRIGGER_CLASS}
            aria-label={t`Ações de ${jobId}`}
          />
        }
      >
        <EllipsisIcon />
      </MenuTrigger>
      <MenuPopup align="end">
        <MenuItem
          render={
            <Link
              to="/dashboard/jobs/$id"
              params={{ id: recordRouteId(job) }}
            />
          }
        >
          <EyeIcon />
          {t`Abrir calibração`}
        </MenuItem>
        {execution ? (
          <MenuItem
            render={
              <Link
                to="/dashboard/jobs/$id/execute"
                params={{ id: recordRouteId(job) }}
              />
            }
          >
            <PlayIcon />
            {execution}
          </MenuItem>
        ) : null}
      </MenuPopup>
    </Menu>
  )
}

const calibrationColumns: ColumnDef<CustomerJob>[] = [
  {
    accessorKey: 'jobId',
    header: () => t`Calibração`,
    cell: ({ row }) => (
      <Link
        to="/dashboard/jobs/$id"
        params={{ id: recordRouteId(row.original) }}
        tabIndex={-1}
        className="font-medium font-mono hover:underline"
      >
        {row.original.jobId}
      </Link>
    ),
  },
  {
    accessorKey: 'assetName',
    header: () => t`Instrumento`,
    meta: columnFit({ flex: 'full' }),
    cell: ({ row }) => (
      <TwoLineCell
        primary={
          <TruncatedText className={cn(FLEX_FILL, 'font-medium')}>
            {row.original.assetName || t`Instrumento sem nome`}
          </TruncatedText>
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
    accessorKey: 'serviceName',
    header: () => t`Serviço`,
    meta: { ...columnFit({ showFrom: '1440' }), empty: () => t`Sem serviço` },
    cell: ({ row }) => (
      <TwoLineCell
        truncate="sm"
        primary={row.original.serviceName || <EmptyValue />}
        secondary={
          row.original.methodName
            ? `${row.original.methodName} v${row.original.methodVersion}`
            : null
        }
      />
    ),
  },
  {
    accessorKey: 'technicianName',
    header: () => t`Técnico`,
    meta: { truncate: 'xs', ...columnFit({ showFrom: '2xl' }) },
    cell: ({ row }) =>
      row.original.technicianName || (
        <span className="text-muted-foreground">{t`Não atribuído`}</span>
      ),
  },
  {
    id: 'date',
    header: () => t`Data`,
    cell: ({ row }) => formatJobDate(row.original),
  },
  {
    accessorKey: 'status',
    header: () => t`Status`,
    cell: ({ row }) => <JobStatusBadge status={row.original.status} />,
  },
  {
    id: 'actions',
    meta: { align: 'end' },
    cell: ({ row }) => <CalibrationRowActions job={row.original} />,
  },
]

function CalibrationStackedRow({ job }: { job: CustomerJob }) {
  return (
    <StackedRow
      link={(props) => (
        <Link
          to="/dashboard/jobs/$id"
          params={{ id: recordRouteId(job) }}
          {...props}
        />
      )}
      title={<span className="font-mono tabular-nums">{job.jobId}</span>}
      badge={<JobStatusBadge status={job.status} />}
      subtitle={job.assetName || t`Instrumento sem nome`}
      facts={[
        job.assetTag ? (
          <span key="tag" className="font-mono">
            {job.assetTag}
          </span>
        ) : null,
        job.serviceName,
        formatJobDate(job),
      ]}
    />
  )
}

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

  const limit = CUSTOMERS_LIST_LIMIT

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

  const dueSoonDays = FLEET_DUE_SOON_DAYS
  const dueSoonCount = formatNumber(due.dueSoon)
  const overdueTitle = due.complete
    ? plural(due.overdue, {
        0: '0 instrumentos com calibração vencida',
        one: '# instrumento com calibração vencida',
        other: '# instrumentos com calibração vencida',
      })
    : plural(due.overdue, {
        0: 'ao menos 0 instrumentos com calibração vencida',
        one: 'ao menos # instrumento com calibração vencida',
        other: 'ao menos # instrumentos com calibração vencida',
      })
  const dueSoonTitle = due.complete
    ? plural(due.dueSoon, {
        0: `0 instrumentos vencem em ${dueSoonDays} dias`,
        one: `# instrumento vence em ${dueSoonDays} dias`,
        other: `# instrumentos vencem em ${dueSoonDays} dias`,
      })
    : plural(due.dueSoon, {
        0: `ao menos 0 instrumentos vencem em ${dueSoonDays} dias`,
        one: `ao menos # instrumento vence em ${dueSoonDays} dias`,
        other: `ao menos # instrumentos vencem em ${dueSoonDays} dias`,
      })
  const alsoDueSoon =
    due.overdue > 0 && due.dueSoon > 0
      ? due.complete
        ? t`Além disso, ${dueSoonCount} vencem em ${dueSoonDays} dias.`
        : t`Além disso, ao menos ${dueSoonCount} vencem em ${dueSoonDays} dias.`
      : ''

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
      title={t`Histórico de calibrações`}
      description={t`Ordens, certificados e execuções vinculadas a este cliente.`}
      action={
        <Link
          to="/dashboard/clients/$id/certificates"
          params={{ id }}
          className="text-link text-sm hover:underline"
        >
          {t`Certificados emitidos`}
        </Link>
      }
    >
      {due.overdue > 0 || due.dueSoon > 0 ? (
        <Alert variant={due.overdue > 0 ? 'error' : 'warning'}>
          <TriangleAlertIcon />
          <AlertTitle>
            {due.overdue > 0 ? overdueTitle : dueSoonTitle}
          </AlertTitle>
          <AlertDescription>
            {alsoDueSoon ? `${alsoDueSoon} ` : ''}
            {t`Abra uma calibração para recalibrar ou veja os instrumentos do cliente.`}
            <span className="mt-2 flex flex-wrap gap-2">
              <Button
                variant="outline"
                size="sm"
                render={
                  <Link to="/dashboard/clients/$id/assets" params={{ id }} />
                }
              >
                {t`Ver instrumentos`}
              </Button>
              <Button
                variant="outline"
                size="sm"
                render={
                  <Link
                    to="/dashboard/jobs/new"
                    search={customerId ? { customerId } : {}}
                  />
                }
              >
                {t`Nova calibração`}
              </Button>
            </span>
          </AlertDescription>
        </Alert>
      ) : null}

      {error ? (
        <Alert variant="error">
          <TriangleAlertIcon />
          <AlertTitle>{t`Não foi possível carregar as calibrações.`}</AlertTitle>
          <AlertDescription>
            {error.message}
            <Button
              variant="outline"
              size="sm"
              className="w-fit"
              loading={isFetching}
              onClick={() => void refetch()}
            >
              {t`Tentar novamente`}
            </Button>
          </AlertDescription>
        </Alert>
      ) : !isLoading && !hasFilters && total === 0 ? (
        <TableState>
          <EmptyState
            icon={CalibrationIcon}
            title={t`Nenhuma calibração ainda`}
            description={t`Este cliente ainda não tem calibrações. Abra a primeira para um dos instrumentos dele.`}
            actions={
              <Button
                render={
                  <Link
                    to="/dashboard/jobs/new"
                    search={customerId ? { customerId } : {}}
                  />
                }
              >
                {t`Nova calibração`}
              </Button>
            }
          />
        </TableState>
      ) : (
        <ListFrame>
          <ListToolbar>
            <ListSearch
              value={searchBox.value}
              onValueChange={searchBox.onChange}
              placeholder={t`Buscar por número da calibração…`}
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
                aria-label={t`Filtrar por status`}
                className="sm:w-48"
              >
                <span>
                  {statusFilter
                    ? JOB_STATUS.label(statusFilter)
                    : t`Todos os status`}
                </span>
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">{t`Todos os status`}</SelectItem>
                {JOB_STATUS.options.map((option) => (
                  <SelectItem key={option.value} value={option.value}>
                    {option.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </ListToolbar>

          {!isLoading && rows.length === 0 && hasFilters ? (
            <TableState>
              <EmptyState
                size="sm"
                icon={CalibrationIcon}
                title={t`Nenhum resultado`}
                description={t`Nenhuma calibração corresponde à busca ou ao filtro.`}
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
                    {t`Limpar filtros`}
                  </Button>
                }
              />
            </TableState>
          ) : (
            <>
              <div className="hidden md:block">
                <DataTable
                  columns={calibrationColumns}
                  data={rows}
                  isLoading={isLoading}
                  density="rich"
                  itemName={t`calibrações`}
                  onRowClick={(job) =>
                    navigate({
                      to: '/dashboard/jobs/$id',
                      params: { id: recordRouteId(job) },
                    })
                  }
                />
              </div>
              <div className="md:hidden">
                {isLoading ? (
                  <StackedRowsSkeleton
                    rows={5}
                    label={t`Carregando calibrações`}
                  />
                ) : (
                  <StackedRows label={t`Calibrações do cliente`}>
                    {rows.map((job) => (
                      <CalibrationStackedRow key={job.id} job={job} />
                    ))}
                  </StackedRows>
                )}
              </div>
            </>
          )}

          {total > 0 ? (
            <ListFooter>
              <ListPagination
                page={page}
                pageSize={limit}
                total={total}
                onPageChange={setPage}
                itemLabel={t`calibrações`}
                label={t`Paginação de calibrações`}
              />
            </ListFooter>
          ) : null}
        </ListFrame>
      )}
      {urlSync}
    </ClientPanel>
  )
}
