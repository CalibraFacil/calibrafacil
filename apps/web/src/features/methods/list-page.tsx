import { useState } from 'react'
import { methodRouteId } from '@calibra-facil/shared/route-identifiers'
import { Link, useNavigate } from '@tanstack/react-router'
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
  PencilEdit02Icon,
  Search01Icon,
} from '@hugeicons/core-free-icons'
import { CalibrationMethodIcon } from '@calibra-facil/ui/metrology-icons'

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
  METHODS_LIST_LIMIT,
  useMethodStatusCounts,
  useMethodsListData,
} from '@/features/methods/queries'
import {
  METHOD_STATUS,
  type MethodStatus,
} from '@calibra-facil/schemas/machines'
import {
  type Method,
  type MethodsTableMeta,
  MethodRowActions,
  describeMethodContent,
  methodsColumns,
} from '@/features/methods/components/columns'
import { MethodStatusBadge } from '@/features/methods/components/method-status-badge'
import { ActionAvailabilityGate } from '@/components/availability/action-availability-gate'
import { useOperationAvailability } from '@/runtime/use-operation-availability'
import { methodKeys } from '@/features/methods/keys'

type PendingArchive = { method: Method; open: boolean }

export function MethodsListPage({
  onboardingStep,
}: {
  /** Set when the laboratory arrived here from the activation checklist. */
  onboardingStep?: ActivationStepId
} = {}) {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  // The template catalogue and method authoring are cloud commands. They used
  // to be hidden outright on desktop, which removed a supported discovery path
  // from a connected app; now they show, and say why when they cannot run.
  const fromTemplateAvailability = useOperationAvailability(
    'methods',
    'listMethodTemplates',
  )
  const createMethodAvailability = useOperationAvailability('methods', 'create')
  const { activeOrganizationId, isContextSwitching } =
    useDashboardContextState()
  const [page, setPage] = useQueryState('page', parseAsInteger.withDefault(1))
  const [search, setSearch] = useQueryState(
    'query',
    parseAsString.withDefault(''),
  )
  const [statusFilter, setStatusFilter] = useQueryState(
    'status',
    parseAsStringLiteral([...METHOD_STATUS.states, '']).withDefault(''),
  )
  // The open flag is separate from the subject: the dialog keeps naming the
  // method while it animates out.
  const [pendingArchive, setPendingArchive] = useState<PendingArchive | null>(
    null,
  )
  const closeArchive = () =>
    setPendingArchive((current) =>
      current ? { ...current, open: false } : null,
    )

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

  const { data, isPlaceholderData, error, refetch } = useMethodsListData({
    activeOrganizationId,
    enabled: listEnabled,
    page,
    limit: METHODS_LIST_LIMIT,
    search,
    statusFilter,
  })
  const counts = useMethodStatusCounts({
    activeOrganizationId,
    enabled: listEnabled,
    search,
  })

  const archiveMutation = useMutation({
    mutationFn: async (id: number) => {
      return calibraApi.methods.archive({ params: { id } })
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: methodKeys.all })
      toast.success('Método arquivado')
      closeArchive()
    },
    onError: (error) => {
      toast.error(error.message)
    },
  })

  const newVersionMutation = useMutation({
    mutationFn: async (id: number): Promise<Method> => {
      const result = await calibraApi.methods.createNewVersion({
        params: { id },
      })
      return {
        ...result,
        // The API answers with the bare stored row: no joined asset type name.
        assetTypeName: null,
        methodEngine: result.methodEngine ?? null,
        status: METHOD_STATUS.require(result.status),
      }
    },
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: methodKeys.all })
      toast.success('Nova versão criada')
      navigate({
        to: '/dashboard/methods/$id/edit',
        params: { id: methodRouteId(data) },
      })
    },
    onError: (error) => {
      toast.error(error.message)
    },
  })

  const tableMeta: MethodsTableMeta = {
    onArchive: (method) => setPendingArchive({ method, open: true }),
    onNewVersion: (method) => newVersionMutation.mutate(method.id),
  }

  const filterItems: Array<{
    value: MethodStatus | 'all'
    label: string
    count: number | undefined
  }> = [
    { value: 'all', label: 'Todos', count: counts[''] },
    ...METHOD_STATUS.options.map((option) => ({
      value: option.value,
      label: option.label,
      count: counts[option.value],
    })),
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
    pageSize: METHODS_LIST_LIMIT,
    total,
    query: { data, isPlaceholderData },
    rowCount: rows.length,
    onPageChange: setPage,
  })
  const isFiltered = Boolean(search) || statusFilter !== ''
  // Only a real answer says "no methods yet": a disabled query (the org is
  // still resolving or switching) has no data yet and shows the skeleton.
  const hasNothingAtAll =
    !isLoading && !isPlaceholderData && total === 0 && !isFiltered

  function clearFilters() {
    searchBox.reset()
    void setSearch('')
    void setStatusFilter('')
    void setPage(1)
  }

  const fromTemplateButton = (
    <ActionAvailabilityGate availability={fromTemplateAvailability}>
      {({ disabled }) => (
        <Button
          render={
            disabled ? undefined : (
              <Link to="/dashboard/methods/from-template" />
            )
          }
          disabled={disabled}
          data-tour="methods-from-template"
        >
          <HugeiconsIcon icon={Add01Icon} />
          Novo a partir de modelo
        </Button>
      )}
    </ActionAvailabilityGate>
  )
  const blankMethodButton = (
    <ActionAvailabilityGate availability={createMethodAvailability}>
      {({ disabled }) => (
        <Button
          render={disabled ? undefined : <Link to="/dashboard/methods/new" />}
          disabled={disabled}
          variant="outline"
        >
          Método em branco
        </Button>
      )}
    </ActionAvailabilityGate>
  )

  const header = (
    <PageHeader
      title="Métodos de calibração"
      description="Procedimentos validados, com fórmulas, critérios de aceitação e orçamento de incerteza. Só métodos publicados entram em novas calibrações."
      primaryAction={fromTemplateButton}
      actions={[
        {
          label: 'Método em branco',
          icon: PencilEdit02Icon,
          render: <Link to="/dashboard/methods/new" />,
          disabled: !createMethodAvailability.available,
        },
      ]}
    />
  )

  if (error) {
    return (
      <PageContainer width="wide">
        {header}
        <Alert variant="error">
          <HugeiconsIcon icon={AlertCircleIcon} />
          <AlertTitle>Não foi possível carregar os métodos</AlertTitle>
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
      <OnboardingStepHint step={onboardingStep} expected="methodPublished" />
      {header}
      {urlSync}

      {hasNothingAtAll ? (
        <div className="rounded-xl border bg-card">
          <EmptyState
            titleAs="h2"
            icon={CalibrationMethodIcon}
            title="Nenhum método ainda"
            description="Parta de um modelo do catálogo, já com fórmulas, fontes e orçamento de incerteza, ou monte um método do zero."
            actions={
              <>
                {fromTemplateButton}
                {blankMethodButton}
              </>
            }
          />
        </div>
      ) : (
        <ListFrame stickyHeader>
          <ListToolbar>
            <ListSearch
              value={searchBox.value}
              onValueChange={searchBox.onChange}
              placeholder="Buscar método pelo nome…"
            />
            <ListFilterTabs
              value={statusFilter || 'all'}
              onValueChange={(value) => {
                void setStatusFilter(value === 'all' ? '' : value)
                void setPage(1)
              }}
              items={filterItems}
              aria-label="Filtrar métodos por status"
            />
          </ListToolbar>

          {!isLoading && rows.length === 0 ? (
            <div className="rounded-xl border bg-card">
              <EmptyState
                size="sm"
                icon={Search01Icon}
                title="Nenhum resultado"
                description="Nenhum método corresponde à busca e ao status escolhidos."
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
                  columns={methodsColumns}
                  data={rows}
                  isLoading={isLoading}
                  meta={tableMeta}
                  itemName="métodos"
                  onRowClick={(method) =>
                    navigate({
                      to: '/dashboard/methods/$id',
                      params: { id: methodRouteId(method) },
                    })
                  }
                />
              </div>
              <MethodsMobileList
                rows={rows}
                isLoading={isLoading}
                meta={tableMeta}
              />
            </>
          )}

          <ListFooter>
            <ListPagination
              page={currentPage}
              pageSize={METHODS_LIST_LIMIT}
              total={total}
              onPageChange={setPage}
              itemLabel="métodos"
              label="Paginação de métodos"
            />
          </ListFooter>
        </ListFrame>
      )}

      <ConfirmActionDialog
        open={pendingArchive?.open === true}
        onOpenChange={(open) => {
          if (!open) closeArchive()
        }}
        title={`Arquivar ${pendingArchive?.method.name ?? 'método'}?`}
        description="O método deixa de ser oferecido em novas calibrações. Calibrações e certificados já emitidos com ele não mudam, e uma nova versão pode ser criada a partir dele depois."
        confirmLabel="Arquivar método"
        finalFocus={focusListSearch}
        destructive
        pending={archiveMutation.isPending}
        onConfirm={() => {
          if (pendingArchive) archiveMutation.mutate(pendingArchive.method.id)
        }}
      />
    </PageContainer>
  )
}

/** Phone layout: one stacked row per method (the table needs width). */
function MethodsMobileList({
  rows,
  isLoading,
  meta,
}: {
  rows: Method[]
  isLoading: boolean
  meta: MethodsTableMeta
}) {
  if (isLoading) {
    return (
      <div className="md:hidden">
        <MethodsMobileSkeleton />
      </div>
    )
  }

  return (
    <StackedRows label="Métodos de calibração" className="md:hidden">
      {rows.map((method) => (
        <li
          key={method.id}
          data-slot="stacked-row"
          className="flex items-start"
        >
          <Link
            to="/dashboard/methods/$id"
            params={{ id: methodRouteId(method) }}
            className="flex min-w-0 flex-1 flex-col gap-1 py-3 pl-3.5 pr-1 outline-none hover:bg-accent/48 focus-visible:bg-accent focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
          >
            <span className="flex min-w-0 items-start justify-between gap-2">
              <span className="min-w-0 font-medium text-sm">{method.name}</span>
              <span className="shrink-0">
                <MethodStatusBadge status={method.status} />
              </span>
            </span>
            <span className="flex flex-wrap gap-x-3 gap-y-0.5 text-muted-foreground text-xs tabular-nums">
              <span className="font-mono">v{method.version}</span>
              {method.assetTypeName ? (
                <span>{method.assetTypeName}</span>
              ) : null}
              <span>{describeMethodContent(method)}</span>
            </span>
          </Link>
          <div className="shrink-0 pt-1.5 pr-1.5">
            <MethodRowActions method={method} meta={meta} />
          </div>
        </li>
      ))}
    </StackedRows>
  )
}

/** Placeholder rows with the shape of a real phone row. */
function MethodsMobileSkeleton() {
  return (
    <div
      aria-busy="true"
      className="divide-y overflow-hidden rounded-xl border bg-card"
    >
      {Array.from({ length: 4 }).map((_row, index) => (
        <div key={index} className="flex flex-col gap-2 px-3.5 py-3">
          <div className="flex items-center justify-between gap-3">
            <Skeleton className="h-4 w-1/2" />
            <Skeleton className="h-5 w-20 rounded-full" />
          </div>
          <Skeleton className="h-3.5 w-3/5" />
        </div>
      ))}
    </div>
  )
}
