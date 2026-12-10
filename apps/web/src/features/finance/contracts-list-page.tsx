import { useMemo, useState } from 'react'
import { Link, useNavigate } from '@tanstack/react-router'
import {
  Alert02Icon,
  File01Icon,
  PlusSignIcon,
} from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/react'
import type { ColumnDef } from '@tanstack/react-table'
import { parseAsString, useQueryState } from 'nuqs'
import {
  COMMERCIAL_AGREEMENT_STATUS,
  COMMERCIAL_AGREEMENT_STATUSES,
} from '@calibra-facil/shared'
import { formatNumber } from '@calibra-facil/shared/format'

import { CommercialAgreementStatusBadge } from '@/features/finance/components/finance-status-badges'
import { formatFinanceDate } from '@/lib/finance-formatters'
import { Alert, AlertDescription, AlertTitle } from '@calibra-facil/ui/alert'
import { Button } from '@calibra-facil/ui/button'
import { PageContainer } from '@calibra-facil/ui/page-container'
import { PageHeader, type PageMetaItem } from '@calibra-facil/ui/page-header'
import {
  FinanceDataTable,
  SortHeader,
} from '@/features/finance/components/finance-data-table'
import { useFinanceContractsData } from '@/features/finance/queries'
import {
  useActivateContractMutation,
  useCancelContractMutation,
} from '@/features/finance/mutations'
import type { ContractListItem } from '@/features/finance/types'
import {
  ConfirmActionDialog,
  focusListSearch,
} from '@/shared/confirm-action-dialog'
import { StackedRow } from '@/shared/stacked-rows'
import { toast } from '@calibra-facil/ui/toast-facade'

type ContractAction = {
  kind: 'activate' | 'cancel'
  contract: ContractListItem
}

function validityLabel(contract: ContractListItem) {
  return contract.effectiveTo
    ? `${formatFinanceDate(contract.effectiveFrom)} – ${formatFinanceDate(contract.effectiveTo)}`
    : `desde ${formatFinanceDate(contract.effectiveFrom)}`
}

function makeContractColumns({
  onAction,
}: {
  onAction: (action: ContractAction) => void
}): ColumnDef<ContractListItem, unknown>[] {
  return [
    {
      accessorKey: 'title',
      id: 'title',
      header: ({ column }) => <SortHeader column={column} title="Contrato" />,
      enableHiding: false,
      cell: ({ row }) => (
        <div className="flex flex-col">
          <Link
            to="/dashboard/finance/contracts/$id"
            params={{ id: String(row.original.id) }}
            className="w-fit font-medium hover:underline"
          >
            {row.original.title}
          </Link>
          <span className="font-mono text-muted-foreground text-xs">
            {row.original.agreementCode || `Contrato #${row.original.id}`}
          </span>
        </div>
      ),
    },
    {
      accessorKey: 'customerName',
      id: 'customerName',
      header: ({ column }) => <SortHeader column={column} title="Cliente" />,
      meta: { label: 'Cliente' },
    },
    {
      accessorKey: 'status',
      id: 'status',
      header: 'Status',
      filterFn: 'arrIncludesSome',
      meta: { label: 'Status' },
      cell: ({ row }) => (
        <CommercialAgreementStatusBadge status={row.original.status} />
      ),
    },
    {
      accessorKey: 'effectiveFrom',
      id: 'effectiveFrom',
      header: ({ column }) => <SortHeader column={column} title="Vigência" />,
      meta: { label: 'Vigência' },
      cell: ({ row }) => (
        <span className="whitespace-nowrap tabular-nums">
          {validityLabel(row.original)}
        </span>
      ),
    },
    {
      accessorKey: 'defaultPaymentTermDays',
      id: 'defaultPaymentTermDays',
      header: ({ column }) => (
        <SortHeader column={column} title="Prazo" numeric />
      ),
      meta: { label: 'Prazo de pagamento', numeric: true },
      cell: ({ row }) => `${row.original.defaultPaymentTermDays} dias`,
    },
    {
      id: 'action',
      header: () => <span className="sr-only">Ações</span>,
      enableSorting: false,
      enableHiding: false,
      cell: ({ row }) => {
        const status = row.original.status
        if (status !== 'DRAFT' && status !== 'ACTIVE') return null
        return (
          <div className="text-end">
            <Button
              variant="outline"
              size="sm"
              onClick={() =>
                onAction({
                  kind: status === 'DRAFT' ? 'activate' : 'cancel',
                  contract: row.original,
                })
              }
            >
              {status === 'DRAFT' ? 'Ativar' : 'Cancelar'}
            </Button>
          </div>
        )
      },
    },
  ]
}

export function FinanceContractsPage() {
  const navigate = useNavigate()
  const contractsQuery = useFinanceContractsData({ search: '' })
  const activateMutation = useActivateContractMutation()
  const cancelMutation = useCancelContractMutation()
  const [action, setAction] = useState<ContractAction | null>(null)
  const [query, setQuery] = useQueryState(
    'query',
    parseAsString.withDefault(''),
  )
  const [statusParam, setStatusParam] = useQueryState('status', parseAsString)

  const columns = useMemo(
    () => makeContractColumns({ onAction: setAction }),
    [],
  )

  const contracts = contractsQuery.data?.data ?? []
  const status =
    statusParam && COMMERCIAL_AGREEMENT_STATUSES.some((s) => s === statusParam)
      ? statusParam
      : 'all'
  const active = contracts.filter((contract) => contract.status === 'ACTIVE')
  const meta: PageMetaItem[] | undefined = contractsQuery.data
    ? [
        {
          label: `${formatNumber(contracts.length)} ${contracts.length === 1 ? 'contrato' : 'contratos'}`,
        },
        {
          label: `${formatNumber(active.length)} ${active.length === 1 ? 'ativo' : 'ativos'}`,
          tone: active.length > 0 ? 'ok' : undefined,
        },
      ]
    : undefined

  const pending =
    action?.kind === 'activate'
      ? activateMutation.isPending
      : cancelMutation.isPending

  function confirm() {
    if (!action) return
    const { kind, contract } = action
    const mutation = kind === 'activate' ? activateMutation : cancelMutation
    mutation.mutate(contract.id, {
      onSuccess: () => {
        toast.success(
          kind === 'activate' ? 'Contrato ativado' : 'Contrato encerrado',
        )
        setAction(null)
      },
    })
  }

  return (
    <PageContainer>
      <PageHeader
        title="Contratos comerciais"
        description={
          meta
            ? undefined
            : 'Preços negociados, vigência e condições comerciais por cliente.'
        }
        meta={meta}
        primaryAction={
          <Button render={<Link to="/dashboard/finance/contracts/new" />}>
            <HugeiconsIcon icon={PlusSignIcon} />
            Novo contrato
          </Button>
        }
      />

      {contractsQuery.isError ? (
        <Alert variant="error">
          <HugeiconsIcon icon={Alert02Icon} />
          <AlertTitle>Não foi possível carregar os contratos.</AlertTitle>
          <AlertDescription>
            {contractsQuery.error.message}
            <Button
              variant="outline"
              size="sm"
              className="w-fit"
              loading={contractsQuery.isFetching}
              onClick={() => void contractsQuery.refetch()}
            >
              Tentar novamente
            </Button>
          </AlertDescription>
        </Alert>
      ) : (
        <FinanceDataTable
          columns={columns}
          data={contracts}
          isLoading={contractsQuery.isPending}
          getRowId={(row) => String(row.id)}
          searchPlaceholder="Buscar por cliente, título ou código…"
          search={query}
          onSearchChange={(value) => void setQuery(value || null)}
          primaryFilter={{
            columnId: 'status',
            options: COMMERCIAL_AGREEMENT_STATUS.options,
            ariaLabel: 'Filtrar contratos por status',
            value: status,
            onValueChange: (value) =>
              void setStatusParam(value === 'all' ? null : value),
          }}
          initialSorting={[{ id: 'effectiveFrom', desc: true }]}
          itemNoun={['contrato', 'contratos']}
          mobileLabel="Contratos"
          onRowClick={(row) =>
            navigate({
              to: '/dashboard/finance/contracts/$id',
              params: { id: String(row.id) },
            })
          }
          emptyIcon={File01Icon}
          emptyState="Nenhum contrato ainda"
          emptyDescription="Registre os preços negociados e a vigência de um cliente para que as novas calibrações usem esses valores."
          emptyActions={
            <Button render={<Link to="/dashboard/finance/contracts/new" />}>
              <HugeiconsIcon icon={PlusSignIcon} />
              Novo contrato
            </Button>
          }
          renderMobileRow={(contract) => (
            <StackedRow
              link={(props) => (
                <Link
                  to="/dashboard/finance/contracts/$id"
                  params={{ id: String(contract.id) }}
                  {...props}
                />
              )}
              icon={File01Icon}
              title={contract.title}
              subtitle={contract.customerName}
              badge={
                <CommercialAgreementStatusBadge status={contract.status} />
              }
              facts={[
                validityLabel(contract),
                `${contract.defaultPaymentTermDays} dias`,
              ]}
            />
          )}
        />
      )}

      <ConfirmActionDialog
        open={action !== null}
        onOpenChange={(open) => {
          if (!open) setAction(null)
        }}
        title={
          action?.kind === 'activate'
            ? `Ativar “${action.contract.title}”?`
            : `Cancelar “${action?.contract.title ?? 'contrato'}”?`
        }
        description={
          action?.kind === 'activate'
            ? 'O contrato passa a valer a partir da vigência: as novas calibrações do cliente usam os preços negociados e o cadastro de conformidade do cliente é atualizado.'
            : 'O contrato passa a Cancelado e as novas calibrações do cliente deixam de usar os preços negociados. As cobranças já emitidas não mudam.'
        }
        confirmLabel={
          action?.kind === 'activate' ? 'Ativar contrato' : 'Cancelar contrato'
        }
        destructive={action?.kind === 'cancel'}
        pending={pending}
        onConfirm={confirm}
        finalFocus={() => focusListSearch() ?? true}
      />
    </PageContainer>
  )
}
