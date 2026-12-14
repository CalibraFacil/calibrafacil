import { useRef, useState } from 'react'
import { plural, t } from '@lingui/core/macro'
import { Trans } from '@lingui/react/macro'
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
import { PlusIcon, SearchIcon } from 'lucide-react'
import {
  MassStandardSetIcon,
  ReferenceStandardIcon,
} from '@calibra-facil/ui/metrology-icons'

import { calibraApi } from '@/utils/api'
import { Button } from '@calibra-facil/ui/button'
import { BulkActionBar } from '@calibra-facil/ui/bulk-action-bar'
import { DataTable } from '@calibra-facil/ui/data-table'
import { ListDisplayOptions } from '@calibra-facil/ui/list-display-options'
import { StatusGlyph } from '@calibra-facil/ui/status-glyph'
import { REFERENCE_STANDARD_STATUS } from '@calibra-facil/schemas/machines'
import { EmptyState } from '@calibra-facil/ui/empty'
import { TableState } from '@calibra-facil/ui/table'
import {
  ListFooter,
  ListFrame,
  ListPagination,
  ListSearch,
  ListToolbar,
  ListToolbarEnd,
} from '@calibra-facil/ui/list-frame'
import { PageContainer } from '@calibra-facil/ui/page-container'
import { ListErrorState } from '@/components/list/list-states'
import { IconTile } from '@/shared/icon-tile'
import { ListHeader, type ListFact } from '@/components/list/list-header'
import {
  SavedViewTabs,
  type SavedView,
} from '@/components/list/saved-view-tabs'
import { useListPeek } from '@/components/list/use-list-peek'
import { CopySelectionAction } from '@/components/list/copy-selection-action'
import { useListShortcuts } from '@/components/list/list-shortcuts'
import {
  LIST_DISPLAY_KEYS,
  groupRows,
  useListDisplay,
  visibleRowsOf,
} from '@/components/list/use-list-display'
import { useListSelection } from '@/components/list/use-list-selection'
import { useSavedViews } from '@/components/list/use-saved-views'
import { StandardPeek } from '@/features/standards/components/standard-peek'
import {
  ConfirmActionDialog,
  focusListSearch,
} from '@/shared/confirm-action-dialog'
import { StackedRows, StackedRowsSkeleton } from '@/shared/stacked-rows'
import { useClampedPage } from '@calibra-facil/ui/use-clamped-page'
import { useDebouncedSearch } from '@calibra-facil/ui/use-debounced-search'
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
  standardDetailQueryOptions,
  useStandardsFilterCounts,
  useStandardsListData,
} from '@/features/standards/queries'
import type {
  StandardsListFilter,
  StandardStatus,
} from '@/features/standards/types'
import { standardKeys } from '@/features/standards/keys'
import {
  STANDARD_EXPIRING_DAYS,
  describeStandardValidity,
} from '@/features/standards/validity'

type PendingAction =
  | { kind: 'delete'; standard: ReferenceStandard }
  | { kind: 'out-of-tolerance'; standard: ReferenceStandard }

const STANDARD_PROPERTIES = [
  'serialNumber',
  'certificateNumber',
  'metrology',
  'nextCalibrationDate',
] as const

function standardValidityBucket(standard: ReferenceStandard) {
  if (standard.isExpired) return 'expired'
  return describeStandardValidity(standard.daysUntilExpiry, false)
    .needsAttention
    ? 'expiring'
    : 'valid'
}

export function StandardsListPage({
  onboardingStep,
}: {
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
  const [pending, setPending] = useState<{
    action: PendingAction
    open: boolean
  } | null>(null)
  const closePending = () =>
    setPending((current) => (current ? { ...current, open: false } : null))
  const openAction = (action: PendingAction) =>
    setPending({ action, open: true })

  const searchBox = useDebouncedSearch({
    committed: search,
    onCommit: (value) => {
      void setSearch(value)
      void setPage(1)
    },
  })
  const listEnabled = Boolean(activeOrganizationId) && !isContextSwitching
  const display = useListDisplay<'validity' | 'status'>({
    groupings: ['validity', 'status'],
    properties: STANDARD_PROPERTIES,
  })
  const pageSize = display.group === 'none' ? STANDARDS_LIST_LIMIT : 100
  const savedViews = useSavedViews({
    listKey: 'standards',
    keys: ['status', 'query', ...LIST_DISPLAY_KEYS],
    tabKey: 'status',
  })
  const searchInput = useRef<HTMLInputElement>(null)

  const { data, isPlaceholderData, error, refetch, dataUpdatedAt } =
    useStandardsListData({
      activeOrganizationId,
      enabled: listEnabled,
      page,
      limit: pageSize,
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
      toast.success(t`Padrão removido`)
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
      toast.success(t`Status atualizado`)
      closePending()
    },
    onError: (error) => {
      toast.error(error.message)
    },
  })

  const tableMeta: StandardsTableMeta = {
    onStatusChange: (standard, status) => {
      if (status === 'OUT_OF_TOLERANCE') {
        openAction({ kind: 'out-of-tolerance', standard })
        return
      }
      statusMutation.mutate({ id: standard.id, status })
    },
    onDelete: (standard) => openAction({ kind: 'delete', standard }),
  }

  const filterItems: SavedView<Exclude<StandardsListFilter, ''> | 'all'>[] = [
    { value: 'all', label: t`Todos`, count: counts[''] },
    {
      value: 'ACTIVE',
      label: t`Ativos`,
      count: counts.ACTIVE,
    },
    {
      value: 'EXPIRING',
      label: t`A vencer`,
      count: counts.EXPIRING,
    },
    {
      value: 'SENT_FOR_CALIBRATION',
      label: t`Em calibração`,
      count: counts.SENT_FOR_CALIBRATION,
    },
    {
      value: 'OUT_OF_TOLERANCE',
      label: t`Fora de tolerância`,
      count: counts.OUT_OF_TOLERANCE,
    },
    {
      value: 'INACTIVE',
      label: t`Inativos`,
      count: counts.INACTIVE,
    },
  ]

  const rows = data?.data ?? []
  const total = data?.pagination.total ?? 0
  const {
    page: currentPage,
    urlSync,
    isLoading,
  } = useClampedPage({
    page,
    pageSize,
    total,
    query: { data, isPlaceholderData },
    rowCount: rows.length,
    onPageChange: setPage,
  })
  const isFiltered = Boolean(search) || statusFilter !== ''
  const hasNothingAtAll =
    !error && !isLoading && !isPlaceholderData && total === 0 && !isFiltered

  function clearFilters() {
    searchBox.reset()
    void setSearch('')
    void setStatusFilter('')
    void setPage(1)
  }

  const changeFilter = (value: Exclude<StandardsListFilter, ''> | 'all') => {
    void setStatusFilter(value === 'all' ? '' : value)
    void setPage(1)
  }
  const facts: ListFact[] = []
  if (!search && counts[''] !== undefined) {
    const totalCount = counts['']
    facts.push({
      id: 'total',
      label: plural(totalCount, {
        0: '# padrões',
        one: '# padrão',
        other: '# padrões',
      }),
    })
    if (counts.EXPIRING) {
      const expiringCount = counts.EXPIRING
      const expiringDays = STANDARD_EXPIRING_DAYS
      facts.push({
        id: 'expiring',
        tone: 'warning',
        label: t`${expiringCount} a vencer em ${expiringDays} dias`,
        onSelect: () => changeFilter('EXPIRING'),
      })
    }
    if (counts.OUT_OF_TOLERANCE) {
      const outOfToleranceCount = counts.OUT_OF_TOLERANCE
      facts.push({
        id: 'out-of-tolerance',
        tone: 'critical',
        label: t`${outOfToleranceCount} fora de tolerância`,
        onSelect: () => changeFilter('OUT_OF_TOLERANCE'),
      })
    }
  }
  const openStandard = (id: string) =>
    navigate({ to: '/dashboard/standards/$id', params: { id } })
  const groups =
    display.group === 'none'
      ? undefined
      : display.group === 'status'
        ? groupRows(
            rows,
            (standard) => standard.status,
            REFERENCE_STANDARD_STATUS.states.map((status) => ({
              id: status,
              label: REFERENCE_STANDARD_STATUS.label(status),
              leading: (
                <StatusGlyph
                  glyph={REFERENCE_STANDARD_STATUS.glyph(status)}
                  tone={REFERENCE_STANDARD_STATUS.tone(status)}
                />
              ),
            })),
          )
        : groupRows(rows, standardValidityBucket, [
            {
              id: 'expired',
              label: t`Certificado vencido`,
              leading: <StatusGlyph glyph="failed" tone="critical" />,
            },
            {
              id: 'expiring',
              label: t`Certificado vence em ${STANDARD_EXPIRING_DAYS} dias`,
              leading: <StatusGlyph glyph="waiting" tone="warning" />,
            },
            {
              id: 'valid',
              label: t`Certificado válido`,
              leading: <StatusGlyph glyph="done" tone="ok" />,
            },
          ])
  const visibleRows = visibleRowsOf(groups, rows, display.collapsed)
  const selection = useListSelection({
    rows: visibleRows,
    getId: standardRouteId,
  })
  useListShortcuts({
    onSearch: () => searchInput.current?.focus(),
    onClearSelection: selection.count > 0 ? selection.clear : undefined,
  })
  const { bindList, getRowProps, peekProps, shownId } = useListPeek({
    rows: visibleRows,
    onToggleSelect: (id) => selection.toggle(id),
    getId: standardRouteId,
    label: t`Padrões de referência`,
    onOpenRecord: openStandard,
    prefetch: (id) =>
      void queryClient.prefetchQuery(standardDetailQueryOptions(id)),
  })

  const pendingName = pending?.action.standard.name ?? t`padrão`

  const header = (
    <ListHeader
      title={t`Padrões de referência`}
      media={<IconTile icon={ReferenceStandardIcon} />}
      description={t`Padrões e equipamentos de referência do laboratório, com validade do certificado e rastreabilidade.`}
      facts={facts}
      updatedAt={data && !isPlaceholderData ? dataUpdatedAt : undefined}
      secondaryActions={[
        {
          label: t`Perfis de composição`,
          icon: MassStandardSetIcon,
          render: <Link to="/dashboard/standards/composition-profiles" />,
        },
      ]}
      primaryAction={
        <Button
          render={<Link to="/dashboard/standards/new" />}
          data-tour="standards-new"
        >
          <PlusIcon />
          {t`Novo padrão`}
        </Button>
      }
    />
  )

  return (
    <PageContainer width="wide">
      <OnboardingStepHint step={onboardingStep} expected="referenceStandard" />
      {header}
      {urlSync}

      {hasNothingAtAll ? (
        <TableState>
          <EmptyState
            titleAs="h2"
            icon={ReferenceStandardIcon}
            title={t`Nenhum padrão cadastrado`}
            description={t`Cadastre os padrões e equipamentos de referência com o certificado de calibração. É a partir deles que cada calibração fica rastreável.`}
            primaryAction={{
              label: (
                <>
                  <PlusIcon />
                  {t`Novo padrão`}
                </>
              ),
              render: <Link to="/dashboard/standards/new" />,
            }}
          />
        </TableState>
      ) : (
        <ListFrame>
          <ListToolbar>
            <ListSearch
              inputRef={searchInput}
              value={searchBox.value}
              onValueChange={searchBox.onChange}
              placeholder={t`Buscar por nome, série ou certificado…`}
              className="sm:w-80"
            />
            <SavedViewTabs
              value={statusFilter || 'all'}
              onValueChange={changeFilter}
              views={filterItems}
              label={t`Filtrar padrões`}
              personal={savedViews}
            />
            <ListToolbarEnd>
              <ListDisplayOptions
                groupings={[
                  { value: 'validity', label: t`Validade do certificado` },
                  { value: 'status', label: t`Status` },
                ]}
                group={display.group}
                onGroupChange={display.setGroup}
                properties={[
                  { id: 'name', label: t`Padrão`, locked: true },
                  { id: 'serialNumber', label: t`Nº de série` },
                  { id: 'certificateNumber', label: t`Certificado` },
                  { id: 'metrology', label: t`Metrologia` },
                  { id: 'nextCalibrationDate', label: t`Próxima calibração` },
                  { id: 'status', label: t`Status`, locked: true },
                ]}
                hidden={display.hidden}
                onHiddenChange={display.setHidden}
                modified={display.modified}
                onReset={display.reset}
              />
            </ListToolbarEnd>
          </ListToolbar>

          {error ? (
            <ListErrorState
              title={t`Não foi possível carregar os padrões`}
              error={error}
              onRetry={() => void refetch()}
            />
          ) : !isLoading && rows.length === 0 ? (
            <TableState>
              <EmptyState
                size="sm"
                icon={SearchIcon}
                title={t`Nenhum padrão com estes filtros`}
                description={t`Nenhum padrão corresponde à busca e ao filtro escolhidos.`}
                primaryAction={{
                  label: t`Limpar filtros`,
                  onClick: clearFilters,
                }}
              />
            </TableState>
          ) : (
            <>
              <div className="hidden md:block" ref={bindList}>
                <DataTable
                  columns={standardsColumns}
                  data={rows}
                  groups={groups}
                  collapsedGroups={display.collapsed}
                  onToggleGroup={display.toggleGroup}
                  columnVisibility={display.columnVisibility}
                  selection={selection.tableSelection(
                    (standard) => t`Selecionar ${standard.name}`,
                  )}
                  isLoading={isLoading}
                  density="rich"
                  meta={tableMeta}
                  itemName={t`padrões`}
                  getRowProps={getRowProps}
                />
              </div>
              <StandardsMobileList
                rows={[...visibleRows]}
                isLoading={isLoading}
                meta={tableMeta}
              />
            </>
          )}

          {error ? null : (
            <ListFooter>
              <ListPagination
                page={currentPage}
                pageSize={pageSize}
                total={total}
                onPageChange={setPage}
                itemLabel={t`padrões`}
                label={t`Paginação de padrões`}
              />
            </ListFooter>
          )}
        </ListFrame>
      )}
      <BulkActionBar
        count={selection.count}
        label={plural(selection.count, {
          0: 'Nenhum selecionado',
          one: '# selecionado',
          other: '# selecionados',
        })}
        onClear={selection.clear}
      >
        <CopySelectionAction
          values={selection.selectedRows.map(
            (standard) => `${standard.name}\t${standard.serialNumber}`,
          )}
          label={t`Copiar padrões`}
          copied={(count) =>
            plural(count, {
              0: 'Nenhum padrão copiado',
              one: '# padrão copiado',
              other: '# padrões copiados',
            })
          }
        />
      </BulkActionBar>

      <StandardPeek
        peek={peekProps}
        id={shownId}
        row={rows.find((standard) => standardRouteId(standard) === shownId)}
      />
      <ConfirmActionDialog
        open={pending?.open === true && pending.action.kind === 'delete'}
        onOpenChange={(open) => {
          if (!open) closePending()
        }}
        title={t`Remover ${pendingName}?`}
        description={t`O padrão sai da lista e deixa de poder ser escolhido em novas calibrações. Certificados já emitidos com ele não são alterados.`}
        confirmLabel={t`Remover padrão`}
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
        title={t`Marcar ${pendingName} como fora de tolerância?`}
        description={t`O padrão passa a “Fora de tolerância” e só volta a “Ativo” com a renovação do certificado. Para revisar os certificados que dependem dele, use o painel de recall na página do padrão.`}
        confirmLabel={t`Marcar fora de tolerância`}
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
        <StackedRowsSkeleton />
      </div>
    )
  }

  return (
    <StackedRows label={t`Padrões de referência`} className="md:hidden">
      {rows.map((standard) => {
        const serialNumber = standard.serialNumber
        const certificateNumber = standard.certificateNumber
        return (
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
                  <Trans>
                    SN{' '}
                    <span className="whitespace-nowrap font-mono">
                      {serialNumber}
                    </span>
                  </Trans>
                </span>
                <span>
                  <Trans>
                    Cert.{' '}
                    <span className="whitespace-nowrap font-mono">
                      {certificateNumber}
                    </span>
                  </Trans>
                </span>
              </span>
              <StandardDueDate standard={standard} inline />
            </Link>
            <div className="shrink-0 pt-1.5 pr-1.5">
              <StandardRowActions standard={standard} meta={meta} />
            </div>
          </li>
        )
      })}
    </StackedRows>
  )
}
