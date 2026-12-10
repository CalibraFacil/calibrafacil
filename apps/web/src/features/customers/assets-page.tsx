import { assetRouteId } from '@calibra-facil/shared/route-identifiers'
import { Link, useNavigate } from '@tanstack/react-router'
import { useState } from 'react'
import { Alert02Icon, PlusSignIcon } from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/react'

import {
  useCustomerAssetsData,
  useCustomerDetailData,
} from '@/features/customers/queries'
import { ASSET_STATUS } from '@calibra-facil/schemas/machines'
import { Alert, AlertDescription, AlertTitle } from '@calibra-facil/ui/alert'
import { StatusBadge } from '@calibra-facil/ui/status-badge'
import { STATUS_TONE } from '@calibra-facil/ui/status-tone'
import { Button } from '@calibra-facil/ui/button'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@calibra-facil/ui/table'
import { Skeleton } from '@calibra-facil/ui/skeleton'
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
import {
  ClientPanel,
  TableFrame,
} from '@/features/customers/components/client-detail-ui'
import { AssetFamilyTile } from '@/features/assets/components/asset-family-tile'
import {
  NextCalibrationCell,
  assetDueLabel,
} from '@/features/assets/components/columns'
import { assetFamilyIcon } from '@/shared/asset-family-icon'
import { StackedRow, StackedRows } from '@/shared/stacked-rows'
import { useClampedPage } from '@calibra-facil/ui/use-clamped-page'
import { useDebouncedSearch } from '@calibra-facil/ui/use-debounced-search'
import { formatCalendarDate } from '@calibra-facil/shared/format'

export function ClientEquipmentTab({ id }: { id: string }) {
  const navigate = useNavigate()

  const [search, setSearch] = useState('')
  const [requestedPage, setPage] = useState(1)
  const limit = 20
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
      title="Instrumentos do cliente"
      description="Instrumentos vinculados, seus identificadores e o próximo ciclo de calibração."
    >
      {error ? (
        <Alert variant="error">
          <HugeiconsIcon icon={Alert02Icon} />
          <AlertTitle>Não foi possível carregar os ativos.</AlertTitle>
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
      ) : !isLoading && !hasSearch && total === 0 ? (
        <div className="rounded-xl border bg-card">
          <EmptyState
            icon={MeasuringInstrumentIcon}
            title="Nenhum ativo cadastrado"
            description="Este cliente ainda não tem instrumentos. Cadastre o primeiro para abrir calibrações."
            actions={
              <Button render={newAssetLink}>
                <HugeiconsIcon icon={PlusSignIcon} />
                Novo ativo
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
              placeholder="Buscar por nome, tag ou série…"
            />
          </ListToolbar>

          {!isLoading && rows.length === 0 && hasSearch ? (
            <div className="rounded-xl border bg-card">
              <EmptyState
                size="sm"
                icon={MeasuringInstrumentIcon}
                title="Nenhum resultado"
                description="Nenhum ativo corresponde à busca."
                actions={
                  <Button
                    variant="outline"
                    onClick={() => {
                      searchBox.reset()
                      setSearch('')
                      setPage(1)
                    }}
                  >
                    Limpar busca
                  </Button>
                }
              />
            </div>
          ) : isLoading ? (
            <EquipmentTableSkeleton />
          ) : (
            <>
              <div className="hidden md:block">
                <TableFrame>
                  <Table scrollLabel="Tabela de ativos">
                    <TableHeader>
                      <TableRow>
                        <TableHead>Ativo</TableHead>
                        <TableHead>Nº de série</TableHead>
                        <TableHead>Status</TableHead>
                        <TableHead>Próx. calibração</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {rows.map((asset) => (
                        <TableRow
                          key={asset.id}
                          className="cursor-pointer"
                          onClick={() =>
                            navigate({
                              to: '/dashboard/assets/$id',
                              params: { id: assetRouteId(asset) },
                            })
                          }
                        >
                          <TableCell>
                            <div className="flex items-center gap-3">
                              <AssetFamilyTile
                                slug={textOrNull(asset.assetTypeSlug)}
                                name={textOrNull(asset.assetTypeName)}
                              />
                              <div className="min-w-0">
                                <Link
                                  to="/dashboard/assets/$id"
                                  params={{ id: assetRouteId(asset) }}
                                  className="block truncate font-medium hover:underline"
                                >
                                  {asset.name}
                                </Link>
                                <span className="font-mono text-muted-foreground text-xs">
                                  {asset.tag}
                                  {asset.manufacturer
                                    ? ` · ${asset.manufacturer}`
                                    : ''}
                                </span>
                              </div>
                            </div>
                          </TableCell>
                          <TableCell className="whitespace-nowrap font-mono text-[0.8125rem]">
                            {asset.serialNumber}
                          </TableCell>
                          <TableCell>
                            <StatusBadge tone={ASSET_STATUS.tone(asset.status)}>
                              {ASSET_STATUS.label(asset.status)}
                            </StatusBadge>
                          </TableCell>
                          <TableCell>
                            <NextCalibrationCell asset={asset} />
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </TableFrame>
              </div>
              <div className="md:hidden">
                <StackedRows label="Ativos do cliente">
                  {rows.map((asset) => {
                    const due = assetDueLabel(asset)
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
                          <StatusBadge tone={ASSET_STATUS.tone(asset.status)}>
                            {ASSET_STATUS.label(asset.status)}
                          </StatusBadge>
                        }
                        facts={[
                          asset.nextCalibrationDate
                            ? `Próx. ${formatCalendarDate(asset.nextCalibrationDate)}`
                            : null,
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
                itemLabel="ativos"
                label="Paginação de ativos do cliente"
              />
            </ListFooter>
          ) : null}
        </ListFrame>
      )}
      {urlSync}
    </ClientPanel>
  )
}

/** The customer's asset rows carry the joined type as untyped extras. */
function textOrNull(value: unknown): string | null {
  return typeof value === 'string' ? value : null
}

function EquipmentTableSkeleton() {
  return (
    <TableFrame>
      <ul aria-busy="true" className="divide-y">
        {Array.from({ length: 5 }).map((_, i) => (
          <li key={i} className="flex items-center gap-3 px-3.5 py-3">
            <Skeleton className="size-8 rounded-lg" />
            <div className="flex flex-1 flex-col gap-2">
              <Skeleton className="h-4 w-1/3" />
              <Skeleton className="h-3.5 w-1/4" />
            </div>
            <Skeleton className="h-5 w-16" />
          </li>
        ))}
      </ul>
    </TableFrame>
  )
}
