import { t } from '@lingui/core/macro'
import { assetRouteId } from '@calibra-facil/shared/route-identifiers'
import { Link, useNavigate } from '@tanstack/react-router'
import { useState } from 'react'
import { PlusIcon, TriangleAlertIcon } from 'lucide-react'

import {
  CUSTOMERS_LIST_LIMIT,
  useCustomerAssetsData,
  useCustomerDetailData,
} from '@/features/customers/queries'
import { ASSET_STATUS } from '@calibra-facil/schemas/machines'
import { Alert, AlertDescription, AlertTitle } from '@calibra-facil/ui/alert'
import { StatusBadge } from '@calibra-facil/ui/status-badge'
import { STATUS_TONE } from '@calibra-facil/ui/status-tone'
import { Button } from '@calibra-facil/ui/button'
import type { ColumnDef } from '@tanstack/react-table'
import { TableState } from '@calibra-facil/ui/table'
import { DataTable } from '@calibra-facil/ui/data-table'
import { EmptyState } from '@calibra-facil/ui/empty'
import {
  ListFooter,
  ListFrame,
  ListPagination,
  ListSearch,
  ListToolbar,
} from '@calibra-facil/ui/list-frame'
import { MeasuringInstrumentIcon } from '@calibra-facil/ui/metrology-icons'
import { cn } from '@calibra-facil/ui/utils'
import { ClientPanel } from '@/features/customers/components/client-detail-ui'
import { AssetFamilyTile } from '@/features/assets/components/asset-family-tile'
import {
  NextCalibrationCell,
  assetDueLabel,
} from '@/features/assets/components/columns'
import { assetFamilyIcon } from '@/shared/asset-family-icon'
import {
  StackedRow,
  StackedRows,
  StackedRowsSkeleton,
} from '@/shared/stacked-rows'
import { columnFit, FLEX_FILL } from '@/components/list/column-fit'
import { useClampedPage } from '@calibra-facil/ui/use-clamped-page'
import { useDebouncedSearch } from '@calibra-facil/ui/use-debounced-search'
import { formatCalendarDate } from '@calibra-facil/shared/format'
import {
  EmptyValue,
  TruncatedText,
  TwoLineCell,
} from '@calibra-facil/ui/table-cells'
import { STATUS_HELP } from '@/lib/status-help'

export function ClientEquipmentTab({ id }: { id: string }) {
  const navigate = useNavigate()

  const [search, setSearch] = useState('')
  const [requestedPage, setPage] = useState(1)
  const limit = CUSTOMERS_LIST_LIMIT
  const searchBox = useDebouncedSearch({
    committed: search,
    onCommit: (value) => {
      setSearch(value)
      setPage(1)
    },
  })

  const { data: customer } = useCustomerDetailData(id)

  const customerId = customer?.id

  const { data, isPlaceholderData, error, refetch, isFetching } =
    useCustomerAssetsData({
      customerId,
      page: requestedPage,
      limit,
      search,
    })
  const rows = data?.data ?? []
  const total = data?.pagination?.total ?? rows.length
  const { page, urlSync, isLoading } = useClampedPage({
    page: requestedPage,
    pageSize: limit,
    total,
    query: { data, isPlaceholderData },
    rowCount: rows.length,
    onPageChange: setPage,
  })
  const hasSearch = search !== ''

  const newAssetLink = (
    <Link
      to="/dashboard/assets/new"
      search={customerId ? { customerId } : {}}
    />
  )

  return (
    <ClientPanel
      title={t`Instrumentos do cliente`}
      description={t`Instrumentos vinculados, seus identificadores e o próximo ciclo de calibração.`}
    >
      {error ? (
        <Alert variant="error">
          <TriangleAlertIcon />
          <AlertTitle>{t`Não foi possível carregar os instrumentos.`}</AlertTitle>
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
      ) : !isLoading && !hasSearch && total === 0 ? (
        <TableState>
          <EmptyState
            icon={MeasuringInstrumentIcon}
            title={t`Nenhum instrumento cadastrado`}
            description={t`Este cliente ainda não tem instrumentos. Cadastre o primeiro para abrir calibrações.`}
            actions={
              <Button render={newAssetLink}>
                <PlusIcon />
                {t`Novo instrumento`}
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
              placeholder={t`Buscar por nome, tag ou série…`}
            />
          </ListToolbar>

          {!isLoading && rows.length === 0 && hasSearch ? (
            <TableState>
              <EmptyState
                size="sm"
                icon={MeasuringInstrumentIcon}
                title={t`Nenhum resultado`}
                description={t`Nenhum instrumento corresponde à busca.`}
                actions={
                  <Button
                    variant="outline"
                    onClick={() => {
                      searchBox.reset()
                      setSearch('')
                      setPage(1)
                    }}
                  >
                    {t`Limpar busca`}
                  </Button>
                }
              />
            </TableState>
          ) : (
            <>
              <div className="hidden md:block">
                <DataTable
                  columns={equipmentColumns}
                  data={rows}
                  isLoading={isLoading}
                  density="rich"
                  label={t`Instrumentos do cliente`}
                  itemName={t`instrumentos`}
                  // A mouse and Enter convenience: the row is the tab stop.
                  onRowClick={(asset) =>
                    void navigate({
                      to: '/dashboard/assets/$id',
                      params: { id: assetRouteId(asset) },
                    })
                  }
                />
              </div>
              <div className="md:hidden">
                {isLoading ? (
                  <StackedRowsSkeleton
                    rows={5}
                    label={t`Carregando instrumentos`}
                  />
                ) : (
                  <StackedRows label={t`Instrumentos do cliente`}>
                    {rows.map((asset) => {
                      const due = assetDueLabel(asset)
                      const nextDate = asset.nextCalibrationDate
                        ? formatCalendarDate(asset.nextCalibrationDate)
                        : null
                      return (
                        <StackedRow
                          key={asset.id}
                          link={(props) => (
                            <Link
                              to="/dashboard/assets/$id"
                              params={{ id: assetRouteId(asset) }}
                              {...props}
                            />
                          )}
                          icon={assetFamilyIcon(
                            textOrNull(asset.assetTypeSlug) ??
                              textOrNull(asset.assetTypeName),
                          )}
                          title={asset.name}
                          subtitle={asset.tag}
                          badge={
                            <StatusBadge
                              tone={ASSET_STATUS.tone(asset.status)}
                              description={STATUS_HELP.asset[asset.status]}
                            >
                              {ASSET_STATUS.label(asset.status)}
                            </StatusBadge>
                          }
                          facts={[
                            nextDate ? t`Próx. ${nextDate}` : null,
                            due ? (
                              <span
                                key="due"
                                className={cn(
                                  'font-medium',
                                  STATUS_TONE[due.tone].text,
                                )}
                              >
                                {due.text}
                              </span>
                            ) : null,
                          ]}
                        />
                      )
                    })}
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
                itemLabel={t`instrumentos`}
                label={t`Paginação de instrumentos do cliente`}
              />
            </ListFooter>
          ) : null}
        </ListFrame>
      )}
      {urlSync}
    </ClientPanel>
  )
}

type CustomerAsset = NonNullable<
  ReturnType<typeof useCustomerAssetsData>['data']
>['data'][number]

const equipmentColumns: ColumnDef<CustomerAsset>[] = [
  {
    // The flexible column: the name truncates first (tooltip), the tag never.
    accessorKey: 'name',
    header: () => t`Instrumento`,
    meta: columnFit({ flex: 'full' }),
    cell: ({ row }) => {
      const asset = row.original
      return (
        <div className={cn(FLEX_FILL, 'flex items-center gap-3')}>
          <AssetFamilyTile
            slug={textOrNull(asset.assetTypeSlug)}
            name={textOrNull(asset.assetTypeName)}
          />
          <TwoLineCell
            className="flex-1"
            primary={
              <TruncatedText text={asset.name} className="max-w-none">
                <Link
                  to="/dashboard/assets/$id"
                  params={{ id: assetRouteId(asset) }}
                  // The row is the tab stop; the link stays for Cmd/Ctrl-click.
                  tabIndex={-1}
                  className="font-medium hover:underline"
                >
                  {asset.name}
                </Link>
              </TruncatedText>
            }
            secondary={
              <span className="flex min-w-0 items-center gap-1.5">
                <span className="shrink-0 font-mono">{asset.tag}</span>
                {asset.manufacturer ? (
                  <>
                    <span aria-hidden>·</span>
                    <span className="truncate">{asset.manufacturer}</span>
                  </>
                ) : null}
              </span>
            }
          />
        </div>
      )
    },
  },
  {
    accessorKey: 'serialNumber',
    header: () => t`Nº de série`,
    cell: ({ row }) =>
      row.original.serialNumber ? (
        <span className="font-mono">{row.original.serialNumber}</span>
      ) : (
        <EmptyValue />
      ),
  },
  {
    accessorKey: 'status',
    header: () => t`Status`,
    cell: ({ row }) => (
      <StatusBadge
        tone={ASSET_STATUS.tone(row.original.status)}
        description={STATUS_HELP.asset[row.original.status]}
      >
        {ASSET_STATUS.label(row.original.status)}
      </StatusBadge>
    ),
  },
  {
    accessorKey: 'nextCalibrationDate',
    header: () => t`Próx. calibração`,
    cell: ({ row }) => <NextCalibrationCell asset={row.original} />,
  },
]

/** The customer's asset rows carry the joined type as untyped extras. */
function textOrNull(value: unknown): string | null {
  return typeof value === 'string' ? value : null
}
