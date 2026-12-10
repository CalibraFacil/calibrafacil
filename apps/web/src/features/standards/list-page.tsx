import { useState } from 'react'
import { Link, useNavigate } from '@tanstack/react-router'
import { standardRouteId } from '@calibra-facil/shared/route-identifiers'
import type { ActivationStepId } from '@calibra-facil/client-runtime'
import { OnboardingStepHint } from '@/features/onboarding/step-hint'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { toast } from '@calibra-facil/ui/toast-facade'
import {
  parseAsInteger,
  parseAsString,
  parseAsStringLiteral,
  useQueryState,
} from 'nuqs'
import { HugeiconsIcon } from '@hugeicons/react'
import {
  Add01Icon,
  AlertCircleIcon,
  Search01Icon,
} from '@hugeicons/core-free-icons'
import {
  MassStandardSetIcon,
  ReferenceStandardIcon,
} from '@calibra-facil/ui/metrology-icons'

import { calibraApi } from '@/utils/api'
import { Alert, AlertDescription, AlertTitle } from '@calibra-facil/ui/alert'
import { Button } from '@calibra-facil/ui/button'
import { DataTable } from '@calibra-facil/ui/data-table'
import { EmptyState } from '@calibra-facil/ui/empty'
import {
  ListFilterTabs,
  ListFooter,
  ListFrame,
  ListPagination,
  ListSearch,
  ListToolbar,
} from '@calibra-facil/ui/list-frame'
import { PageContainer } from '@calibra-facil/ui/page-container'
import { PageHeader } from '@calibra-facil/ui/page-header'
import {
  ConfirmActionDialog,
  focusListSearch,
} from '@/shared/confirm-action-dialog'
import { StackedRows } from '@/shared/stacked-rows'
import { useClampedPage } from '@calibra-facil/ui/use-clamped-page'
import { useDebouncedSearch } from '@calibra-facil/ui/use-debounced-search'
import { Skeleton } from '@calibra-facil/ui/skeleton'
import { useDashboardContextState } from '@/contexts/dashboard-context'
import {
  type ReferenceStandard,
  type StandardsTableMeta,
  StandardDueDate,
  StandardRowActions,
  StandardStatusBadge,
  standardsColumns,
} from '@/features/standards/components/columns'
import {
  STANDARDS_LIST_FILTERS,
  STANDARDS_LIST_LIMIT,
  useStandardsFilterCounts,
  useStandardsListData,
} from '@/features/standards/queries'
import type {
  StandardsListFilter,
  StandardStatus,
} from '@/features/standards/types'
import { standardKeys } from '@/features/standards/keys'
import { STANDARD_EXPIRING_DAYS } from '@/features/standards/validity'

type PendingAction =
  | { kind: 'delete'; standard: ReferenceStandard }
  | { kind: 'out-of-tolerance'; standard: ReferenceStandard }

export function StandardsListPage({
  onboardingStep,
}: {
  /** Set when the laboratory arrived here from the activation checklist. */
  onboardingStep?: ActivationStepId
} = {}) {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const { activeOrganizationId, isContextSwitching } =
    useDashboardContextState()
  const [page, setPage] = useQueryState('page', parseAsInteger.withDefault(1))
  const [search, setSearch] = useQueryState(
    'query',
    parseAsString.withDefault(''),
  )
  const [statusFilter, setStatusFilter] = useQueryState(
    'status',
    parseAsStringLiteral([...STANDARDS_LIST_FILTERS, '']).withDefault(''),
  )
  // The open flag is separate from the subject: a dialog that closes keeps
  // naming the standard while it animates out.
  const [pending, setPending] = useState<{
    action: PendingAction
    open: boolean
  } | null>(null)
  const closePending = () =>
    setPending((current) => (current ? { ...current, open: false } : null))
  const openAction = (action: PendingAction) =>
    setPending({ action, open: true })

  // The box follows the keys; the list and count requests follow the committed
  // value (URL), which trails the last key by the debounce.
  const searchBox = useDebouncedSearch({
    committed: search,
    onCommit: (value) => {
      void setSearch(value)
      void setPage(1)
    },
  })
  const listEnabled = Boolean(activeOrganizationId) && !isContextSwitching

  const { data, isPlaceholderData, error, refetch } = useStandardsListData({
    activeOrganizationId,
    enabled: listEnabled,
    page,
    limit: STANDARDS_LIST_LIMIT,
    search,
    statusFilter,
  })
  const counts = useStandardsFilterCounts({
    activeOrganizationId,
    enabled: listEnabled,
    search,
  })

  const deleteMutation = useMutation({
    mutationFn: (id: number) => calibraApi.standards.delete({ params: { id } }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: standardKeys.all })
      toast.success('Padrão removido')
      closePending()
    },
    onError: (error) => {
      toast.error(error.message)
    },
  })

  const statusMutation = useMutation({
    mutationFn: async ({
      id,
      status,
    }: {
      id: number
      status: StandardStatus
    }) => {
      return calibraApi.standards.update({ params: { id }, body: { status } })
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: standardKeys.all })
      toast.success('Status atualizado')
      closePending()
    },
    onError: (error) => {
      toast.error(error.message)
    },
  })

  const tableMeta: StandardsTableMeta = {
    // Going out of tolerance is a regulated decision: ask first. The other
    // status moves are routine and reversible from the row menu.
    onStatusChange: (standard, status) => {
      if (status === 'OUT_OF_TOLERANCE') {
        openAction({ kind: 'out-of-tolerance', standard })
        return
      }
      statusMutation.mutate({ id: standard.id, status })
    },
    onDelete: (standard) => openAction({ kind: 'delete', standard }),
  }

  const filterItems: Array<{
    value: Exclude<StandardsListFilter, ''> | 'all'
    label: string
    count: number | undefined
  }> = [
    { value: 'all', label: 'Todos', count: counts[''] },
    {
      value: 'ACTIVE',
      label: 'Ativos',
      count: counts.ACTIVE,
    },
    {
      value: 'EXPIRING',
      label: `Vencem em ${STANDARD_EXPIRING_DAYS} dias`,
      count: counts.EXPIRING,
    },
    {
      value: 'SENT_FOR_CALIBRATION',
      label: 'Em calibração',
      count: counts.SENT_FOR_CALIBRATION,
    },
    {
      value: 'OUT_OF_TOLERANCE',
      label: 'Fora de tolerância',
      count: counts.OUT_OF_TOLERANCE,
    },
    {
      value: 'INACTIVE',
      label: 'Inativos',
      count: counts.INACTIVE,
    },
  ]

  const rows = data?.data ?? []
  const total = data?.pagination.total ?? 0
  // A stale `?page=` is clamped (and written back to the URL) once the list
  // answers; `isLoading` also covers that gap, so it never reads as "empty".
  const {
    page: currentPage,
    urlSync,
    isLoading,
  } = useClampedPage({
    page,
    pageSize: STANDARDS_LIST_LIMIT,
    total,
    query: { data, isPlaceholderData },
    rowCount: rows.length,
    onPageChange: setPage,
  })
  const isFiltered = Boolean(search) || statusFilter !== ''
  // Only a real answer says "nothing registered": a disabled query (the org is
  // still resolving or switching) has no data yet and shows the skeleton.
  const hasNothingAtAll =
    !isLoading && !isPlaceholderData && total === 0 && !isFiltered

  function clearFilters() {
    searchBox.reset()
    void setSearch('')
    void setStatusFilter('')
    void setPage(1)
  }

  const header = (
    <PageHeader
      title="Padrões de referência"
      description="Padrões e equipamentos de referência do laboratório, com validade do certificado e rastreabilidade."
      actions={[
        {
          label: 'Perfis de composição',
          icon: MassStandardSetIcon,
          render: <Link to="/dashboard/standards/composition-profiles" />,
        },
      ]}
      primaryAction={
        <Button
          render={<Link to="/dashboard/standards/new" />}
          data-tour="standards-new"
        >
          <HugeiconsIcon icon={Add01Icon} />
          Novo padrão
        </Button>
      }
    />
  )

  if (error) {
    return (
      <PageContainer width="wide">
        {header}
        <Alert variant="error">
          <HugeiconsIcon icon={AlertCircleIcon} />
          <AlertTitle>Não foi possível carregar os padrões</AlertTitle>
          <AlertDescription>
            <p>{error.message}</p>
            <div>
              <Button variant="outline" size="sm" onClick={() => refetch()}>
                Tentar novamente
              </Button>
            </div>
          </AlertDescription>
        </Alert>
      </PageContainer>
    )
  }

  return (
    <PageContainer width="wide">
      <OnboardingStepHint step={onboardingStep} expected="referenceStandard" />
      {header}
      {urlSync}

      {hasNothingAtAll ? (
        <div className="rounded-xl border bg-card">
          <EmptyState
            titleAs="h2"
            icon={ReferenceStandardIcon}
            title="Nenhum padrão cadastrado"
            description="Cadastre os padrões e equipamentos de referência com o certificado de calibração. É a partir deles que cada calibração fica rastreável."
            actions={
              <Button render={<Link to="/dashboard/standards/new" />}>
                <HugeiconsIcon icon={Add01Icon} />
                Novo padrão
              </Button>
            }
          />
        </div>
      ) : (
        <ListFrame stickyHeader>
          <ListToolbar>
            <ListSearch
              value={searchBox.value}
              onValueChange={searchBox.onChange}
              placeholder="Buscar por nome, série ou certificado…"
              className="sm:w-80"
            />
            <ListFilterTabs
              value={statusFilter || 'all'}
              onValueChange={(value) => {
                void setStatusFilter(value === 'all' ? '' : value)
                void setPage(1)
              }}
              items={filterItems}
              aria-label="Filtrar padrões"
            />
          </ListToolbar>

          {!isLoading && rows.length === 0 ? (
            <div className="rounded-xl border bg-card">
              <EmptyState
                size="sm"
                icon={Search01Icon}
                title="Nenhum resultado"
                description="Nenhum padrão corresponde à busca e ao filtro escolhidos."
                actions={
                  <Button variant="outline" onClick={clearFilters}>
                    Limpar filtros
                  </Button>
                }
              />
            </div>
          ) : (
            <>
              <div className="hidden md:block">
                <DataTable
                  columns={standardsColumns}
                  data={rows}
                  isLoading={isLoading}
                  meta={tableMeta}
                  itemName="padrões"
                  onRowClick={(standard) =>
                    navigate({
                      to: '/dashboard/standards/$id',
                      params: { id: standardRouteId(standard) },
                    })
                  }
                />
              </div>
              <StandardsMobileList
                rows={rows}
                isLoading={isLoading}
                meta={tableMeta}
              />
            </>
          )}

          <ListFooter>
            <ListPagination
              page={currentPage}
              pageSize={STANDARDS_LIST_LIMIT}
              total={total}
              onPageChange={setPage}
              itemLabel="padrões"
              label="Paginação de padrões"
            />
          </ListFooter>
        </ListFrame>
      )}

      <ConfirmActionDialog
        open={pending?.open === true && pending.action.kind === 'delete'}
        onOpenChange={(open) => {
          if (!open) closePending()
        }}
        title={`Remover ${pending?.action.standard.name ?? 'padrão'}?`}
        description="O padrão sai da lista e deixa de poder ser escolhido em novas calibrações. Certificados já emitidos com ele não são alterados."
        confirmLabel="Remover padrão"
        finalFocus={focusListSearch}
        destructive
        pending={deleteMutation.isPending}
        onConfirm={() => {
          if (pending?.action.kind === 'delete') {
            deleteMutation.mutate(pending.action.standard.id)
          }
        }}
      />
      <ConfirmActionDialog
        open={
          pending?.open === true && pending.action.kind === 'out-of-tolerance'
        }
        onOpenChange={(open) => {
          if (!open) closePending()
        }}
        title={`Marcar ${pending?.action.standard.name ?? 'padrão'} como fora de tolerância?`}
        description="O padrão passa a “Fora de tolerância” e só volta a “Ativo” com a renovação do certificado. Para revisar os certificados que dependem dele, use o painel de recall na página do padrão."
        confirmLabel="Marcar fora de tolerância"
        finalFocus={focusListSearch}
        destructive
        pending={statusMutation.isPending}
        onConfirm={() => {
          if (pending?.action.kind === 'out-of-tolerance') {
            statusMutation.mutate({
              id: pending.action.standard.id,
              status: 'OUT_OF_TOLERANCE',
            })
          }
        }}
      />
    </PageContainer>
  )
}

/** Phone layout: one stacked row per standard (the table needs width). */
function StandardsMobileList({
  rows,
  isLoading,
  meta,
}: {
  rows: ReferenceStandard[]
  isLoading: boolean
  meta: StandardsTableMeta
}) {
  if (isLoading) {
    return (
      <div className="md:hidden">
        <StandardsMobileSkeleton />
      </div>
    )
  }

  return (
    <StackedRows label="Padrões de referência" className="md:hidden">
      {rows.map((standard) => (
        <li
          key={standard.id}
          data-slot="stacked-row"
          className="flex items-start"
        >
          <Link
            to="/dashboard/standards/$id"
            params={{ id: standardRouteId(standard) }}
            className="flex min-w-0 flex-1 flex-col gap-1 py-3 pl-3.5 pr-1 outline-none hover:bg-accent/48 focus-visible:bg-accent focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
          >
            <span className="flex min-w-0 items-start justify-between gap-2">
              <span className="min-w-0 font-medium text-sm">
                {standard.name}
              </span>
              <span className="shrink-0">
                <StandardStatusBadge status={standard.status} />
              </span>
            </span>
            <span className="flex flex-wrap gap-x-3 gap-y-0.5 text-muted-foreground text-xs">
              {standard.type ? <span>{standard.type}</span> : null}
              <span>
                SN{' '}
                <span className="whitespace-nowrap font-mono">
                  {standard.serialNumber}
                </span>
              </span>
              <span>
                Cert.{' '}
                <span className="whitespace-nowrap font-mono">
                  {standard.certificateNumber}
                </span>
              </span>
            </span>
            <StandardDueDate standard={standard} inline />
          </Link>
          <div className="shrink-0 pt-1.5 pr-1.5">
            <StandardRowActions standard={standard} meta={meta} />
          </div>
        </li>
      ))}
    </StackedRows>
  )
}

/** Placeholder rows with the shape of a real phone row. */
function StandardsMobileSkeleton() {
  return (
    <div
      aria-busy="true"
      className="divide-y overflow-hidden rounded-xl border bg-card"
    >
      {Array.from({ length: 4 }).map((_row, index) => (
        <div key={index} className="flex flex-col gap-2 px-3.5 py-3">
          <div className="flex items-center justify-between gap-3">
            <Skeleton className="h-4 w-2/5" />
            <Skeleton className="h-5 w-16 rounded-full" />
          </div>
          <Skeleton className="h-3.5 w-4/5" />
          <Skeleton className="h-3.5 w-1/3" />
        </div>
      ))}
    </div>
  )
}
