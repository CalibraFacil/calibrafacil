import { recordRouteId } from '@/lib/route-identifiers'
import { plural, t } from '@lingui/core/macro'
import { Link, useNavigate } from '@tanstack/react-router'
import { useQueryClient } from '@tanstack/react-query'
import type { ActivationStepId } from '@calibra-facil/client-runtime'
import { OnboardingStepHint } from '@/features/onboarding/step-hint'
import { Building2Icon, PlusIcon, UsersIcon } from 'lucide-react'
import { parseAsInteger, parseAsString, useQueryState } from 'nuqs'
import { useRef } from 'react'

import { Button } from '@calibra-facil/ui/button'
import { BulkActionBar } from '@calibra-facil/ui/bulk-action-bar'
import { DataTable } from '@calibra-facil/ui/data-table'
import { ListDisplayOptions } from '@calibra-facil/ui/list-display-options'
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
import { ListHeader } from '@/components/list/list-header'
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
import { SavedViewTabs } from '@/components/list/saved-view-tabs'
import { useSavedViews } from '@/components/list/use-saved-views'
import { CustomerPeek } from '@/features/customers/components/customer-peek'
import { useDashboardContextState } from '@/contexts/dashboard-context'
import {
  StackedRow,
  StackedRows,
  StackedRowsSkeleton,
} from '@/shared/stacked-rows'
import { useClampedPage } from '@calibra-facil/ui/use-clamped-page'
import { useDebouncedSearch } from '@calibra-facil/ui/use-debounced-search'
import {
  CUSTOMERS_LIST_LIMIT,
  customerDetailQueryOptions,
  useCustomersListData,
} from '@/features/customers/queries'
import {
  PortalBadge,
  clientsColumns,
} from '@/features/customers/components/columns'
import { primaryIdentifierText } from '@/shared/country/identifiers-model'

const CUSTOMER_PROPERTIES = [
  'taxId',
  'email',
  'groupName',
  'qualification',
  'hasPortalAccess',
] as const

export function ClientsPage({
  onboardingStep,
}: {
  onboardingStep?: ActivationStepId
} = {}) {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const { activeOrganizationId, isContextSwitching } =
    useDashboardContextState()
  const [search, setSearch] = useQueryState(
    'query',
    parseAsString.withDefault(''),
  )
  const [urlPage, setPage] = useQueryState(
    'page',
    parseAsInteger.withDefault(1),
  )
  const searchBox = useDebouncedSearch({
    committed: search,
    onCommit: (value) => {
      void setSearch(value)
      void setPage(1)
    },
  })

  const display = useListDisplay<'group'>({
    groupings: ['group'],
    properties: CUSTOMER_PROPERTIES,
  })
  const pageSize = display.group === 'none' ? CUSTOMERS_LIST_LIMIT : 100
  const savedViews = useSavedViews({
    listKey: 'customers',
    keys: ['query', ...LIST_DISPLAY_KEYS],
  })
  const searchInput = useRef<HTMLInputElement>(null)
  const { data, isPlaceholderData, error, refetch, dataUpdatedAt } =
    useCustomersListData({
      activeOrganizationId,
      enabled: !isContextSwitching,
      page: urlPage,
      limit: pageSize,
      search,
    })

  const rows = data?.data ?? []
  const openClient = (id: string) =>
    navigate({ to: '/dashboard/clients/$id', params: { id } })
  const groups =
    display.group === 'none'
      ? undefined
      : groupRows(
          rows,
          (client) => client.groupName ?? '',
          [...new Set(rows.map((client) => client.groupName ?? ''))]
            .sort((a, b) => (a === '' ? 1 : b === '' ? -1 : a.localeCompare(b)))
            .map((name) => ({
              id: name,
              label: name === '' ? t`Sem grupo` : name,
              leading: (
                <UsersIcon
                  aria-hidden
                  className="size-3.5 text-muted-foreground"
                />
              ),
            })),
        )
  const visibleRows = visibleRowsOf(groups, rows, display.collapsed)
  const selection = useListSelection({
    rows: visibleRows,
    getId: recordRouteId,
  })
  useListShortcuts({
    onSearch: () => searchInput.current?.focus(),
    onClearSelection: selection.count > 0 ? selection.clear : undefined,
  })
  const { bindList, getRowProps, peekProps, shownId } = useListPeek({
    rows: visibleRows,
    onToggleSelect: (id) => selection.toggle(id),
    getId: recordRouteId,
    label: t`Clientes`,
    onOpenRecord: openClient,
    prefetch: (id) =>
      void queryClient.prefetchQuery(customerDetailQueryOptions(id)),
  })
  const total = data?.pagination.total ?? 0
  const { page, urlSync, isLoading } = useClampedPage({
    page: urlPage,
    pageSize,
    total,
    query: { data, isPlaceholderData },
    rowCount: rows.length,
    onPageChange: setPage,
  })
  const hasSearch = search !== ''
  const customersEmpty = !error && !hasSearch && !isLoading && total === 0

  return (
    <PageContainer>
      <OnboardingStepHint step={onboardingStep} expected="customer" />
      <ListHeader
        title={t`Clientes`}
        media={<IconTile icon={Building2Icon} />}
        description={t`As empresas que enviam instrumentos para calibração.`}
        facts={
          total > 0 && !hasSearch
            ? [
                {
                  id: 'total',
                  label: plural(total, {
                    0: '0 clientes',
                    one: '# cliente',
                    other: '# clientes',
                  }),
                },
              ]
            : []
        }
        updatedAt={
          data && !isPlaceholderData && !hasSearch ? dataUpdatedAt : undefined
        }
        secondaryActions={[
          {
            label: t`Grupos de clientes`,
            icon: UsersIcon,
            render: <Link to="/dashboard/clients/groups" />,
          },
        ]}
        primaryAction={
          <Button
            render={<Link to="/dashboard/clients/new" />}
            data-tour="customers-new"
          >
            <PlusIcon />
            {t`Novo cliente`}
          </Button>
        }
      />

      {customersEmpty ? (
        <TableState>
          <EmptyState
            titleAs="h2"
            icon={Building2Icon}
            title={t`Nenhum cliente ainda`}
            description={t`Cadastre o primeiro cliente para registrar seus instrumentos, abrir calibrações e dar acesso ao portal.`}
            primaryAction={{
              label: (
                <>
                  <PlusIcon />
                  {t`Novo cliente`}
                </>
              ),
              render: <Link to="/dashboard/clients/new" />,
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
              placeholder={t`Buscar por nome, CNPJ ou e-mail…`}
              className="sm:w-80"
            />
            <SavedViewTabs
              value="all"
              onValueChange={() => {
                searchBox.reset()
                void setSearch('')
                display.reset()
              }}
              views={[{ value: 'all', label: t`Todos`, count: total }]}
              label={t`Visões de clientes`}
              personal={savedViews}
            />
            <ListToolbarEnd>
              <ListDisplayOptions
                groupings={[{ value: 'group', label: t`Grupo de clientes` }]}
                group={display.group}
                onGroupChange={display.setGroup}
                properties={[
                  { id: 'name', label: t`Cliente`, locked: true },
                  { id: 'taxId', label: t`CNPJ/CPF` },
                  { id: 'email', label: t`Contato` },
                  { id: 'groupName', label: t`Grupo` },
                  { id: 'qualification', label: t`Qualificação` },
                  { id: 'hasPortalAccess', label: t`Portal` },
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
              title={t`Não foi possível carregar os clientes`}
              error={error}
              onRetry={() => void refetch()}
            />
          ) : !isLoading && rows.length === 0 && hasSearch ? (
            <TableState>
              <EmptyState
                size="sm"
                icon={Building2Icon}
                title={t`Nenhum cliente com esta busca`}
                description={t`Nenhum cliente corresponde à busca.`}
                primaryAction={{
                  label: t`Limpar busca`,
                  onClick: () => {
                    searchBox.reset()
                    void setSearch('')
                    void setPage(1)
                  },
                }}
              />
            </TableState>
          ) : (
            <>
              <div className="hidden md:block" ref={bindList}>
                <DataTable
                  columns={clientsColumns}
                  data={rows}
                  groups={groups}
                  collapsedGroups={display.collapsed}
                  onToggleGroup={display.toggleGroup}
                  columnVisibility={display.columnVisibility}
                  selection={selection.tableSelection(
                    (client) => t`Selecionar ${client.name}`,
                  )}
                  isLoading={isLoading}
                  density="rich"
                  itemName={t`clientes`}
                  getRowProps={getRowProps}
                />
              </div>
              <div className="md:hidden">
                {isLoading ? (
                  <StackedRowsSkeleton />
                ) : (
                  <StackedRows label={t`Clientes`}>
                    {visibleRows.map((client) => (
                      <StackedRow
                        key={client.id}
                        link={(props) => (
                          <Link
                            to="/dashboard/clients/$id"
                            params={{ id: recordRouteId(client) }}
                            {...props}
                          />
                        )}
                        icon={Building2Icon}
                        title={client.name}
                        subtitle={client.tradeName ?? client.email}
                        badge={
                          <PortalBadge
                            linked={client.hasPortalAccess === true}
                          />
                        }
                        facts={[
                          primaryIdentifierText(client.identifiers),
                          client.groupName,
                        ]}
                      />
                    ))}
                  </StackedRows>
                )}
              </div>
            </>
          )}

          {!error && total > 0 ? (
            <ListFooter>
              <ListPagination
                page={page}
                pageSize={pageSize}
                total={total}
                onPageChange={setPage}
                itemLabel={t`clientes`}
                order={t`ordenados por nome`}
                label={t`Paginação de clientes`}
              />
            </ListFooter>
          ) : null}
        </ListFrame>
      )}
      {urlSync}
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
          values={selection.selectedRows.flatMap((client) =>
            client.email ? [client.email] : [],
          )}
          label={t`Copiar e-mails`}
          copied={(count) =>
            plural(count, {
              0: 'Nenhum e-mail copiado',
              one: '# e-mail copiado',
              other: '# e-mails copiados',
            })
          }
        />
      </BulkActionBar>
      <CustomerPeek
        peek={peekProps}
        id={shownId}
        row={rows.find((client) => recordRouteId(client) === shownId)}
      />
    </PageContainer>
  )
}
