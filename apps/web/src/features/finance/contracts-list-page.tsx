import { useMemo, useState } from 'react'
import { Link, useNavigate } from '@tanstack/react-router'
import { FileIcon, PlusIcon, TriangleAlertIcon } from 'lucide-react'
import type { ColumnDef } from '@tanstack/react-table'
import { parseAsString, useQueryState } from 'nuqs'
import { plural, t } from '@lingui/core/macro'
import {
  COMMERCIAL_AGREEMENT_STATUS,
  COMMERCIAL_AGREEMENT_STATUSES,
} from '@calibra-facil/shared'

import { CommercialAgreementStatusBadge } from '@/features/finance/components/finance-status-badges'
import { formatFinanceDate } from '@/lib/finance-formatters'
import { Alert, AlertDescription, AlertTitle } from '@calibra-facil/ui/alert'
import { Button } from '@calibra-facil/ui/button'
import { TwoLineCell } from '@calibra-facil/ui/table-cells'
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
  const from = formatFinanceDate(contract.effectiveFrom)
  return contract.effectiveTo
    ? `${from} – ${formatFinanceDate(contract.effectiveTo)}`
    : t`desde ${from}`
}

function paymentTermLabel(days: number) {
  return plural(days, { 0: '0 dias', one: '# dia', other: '# dias' })
}

function contractCode(contract: ContractListItem) {
  const id = contract.id
  return contract.agreementCode || t`Contrato #${id}`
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
      header: ({ column }) => (
        <SortHeader column={column} title={t`Contrato`} />
      ),
      enableHiding: false,
      cell: ({ row }) => (
        <TwoLineCell
          truncate="md"
          primary={
            <Link
              to="/dashboard/finance/contracts/$id"
              params={{ id: String(row.original.id) }}
              // The row is the tab stop (Enter opens it); the link stays
              // for Cmd/Ctrl-click and a new tab.
              tabIndex={-1}
              className="font-medium hover:underline"
            >
              {row.original.title}
            </Link>
          }
          secondary={
            <span className="font-mono">{contractCode(row.original)}</span>
          }
        />
      ),
    },
    {
      accessorKey: 'customerName',
      id: 'customerName',
      header: ({ column }) => <SortHeader column={column} title={t`Cliente`} />,
      meta: { label: t`Cliente` },
    },
    {
      accessorKey: 'status',
      id: 'status',
      header: t`Status`,
      filterFn: 'arrIncludesSome',
      meta: { label: t`Status` },
      cell: ({ row }) => (
        <CommercialAgreementStatusBadge status={row.original.status} />
      ),
    },
    {
      accessorKey: 'effectiveFrom',
      id: 'effectiveFrom',
      header: ({ column }) => (
        <SortHeader column={column} title={t`Vigência`} />
      ),
      meta: { label: t`Vigência` },
      cell: ({ row }) => validityLabel(row.original),
    },
    {
      accessorKey: 'defaultPaymentTermDays',
      id: 'defaultPaymentTermDays',
      header: ({ column }) => (
        <SortHeader
          column={column}
          title={t({ message: 'Prazo', context: 'payment term' })}
        />
      ),
      meta: { label: t`Prazo de pagamento`, numeric: true },
      cell: ({ row }) => paymentTermLabel(row.original.defaultPaymentTermDays),
    },
    {
      id: 'action',
      header: () => <span className="sr-only">{t`Ações`}</span>,
      meta: { align: 'end' },
      enableSorting: false,
      enableHiding: false,
      cell: ({ row }) => {
        const status = row.original.status
        if (status !== 'DRAFT' && status !== 'ACTIVE') return null
        return (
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
            {status === 'DRAFT' ? t`Ativar` : t`Cancelar`}
          </Button>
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
  const contractCount = contracts.length
  const activeCount = active.length
  const meta: PageMetaItem[] | undefined = contractsQuery.data
    ? [
        {
          label: plural(contractCount, {
            0: '0 contratos',
            one: '# contrato',
            other: '# contratos',
          }),
        },
        {
          label: plural(activeCount, {
            0: '0 ativos',
            one: '# ativo',
            other: '# ativos',
          }),
          tone: active.length > 0 ? 'ok' : undefined,
        },
      ]
    : undefined

  const actionTitle = action?.contract.title ?? t`contrato`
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
          kind === 'activate' ? t`Contrato ativado` : t`Contrato encerrado`,
        )
        setAction(null)
      },
    })
  }

  return (
    <PageContainer>
      <PageHeader
        title={t`Contratos comerciais`}
        description={
          meta
            ? undefined
            : t`Preços negociados, vigência e condições comerciais por cliente.`
        }
        meta={meta}
        primaryAction={
          <Button render={<Link to="/dashboard/finance/contracts/new" />}>
            <PlusIcon />
            {t`Novo contrato`}
          </Button>
        }
      />

      {contractsQuery.isError ? (
        <Alert variant="error">
          <TriangleAlertIcon />
          <AlertTitle>{t`Não foi possível carregar os contratos.`}</AlertTitle>
          <AlertDescription>
            {contractsQuery.error.message}
            <Button
              variant="outline"
              size="sm"
              className="w-fit"
              loading={contractsQuery.isFetching}
              onClick={() => void contractsQuery.refetch()}
            >
              {t`Tentar novamente`}
            </Button>
          </AlertDescription>
        </Alert>
      ) : (
        <FinanceDataTable
          columns={columns}
          data={contracts}
          isLoading={contractsQuery.isPending}
          density="rich"
          getRowId={(row) => String(row.id)}
          searchPlaceholder={t`Buscar por cliente, título ou código…`}
          search={query}
          onSearchChange={(value) => void setQuery(value || null)}
          primaryFilter={{
            columnId: 'status',
            options: COMMERCIAL_AGREEMENT_STATUS.options,
            ariaLabel: t`Filtrar contratos por status`,
            value: status,
            onValueChange: (value) =>
              void setStatusParam(value === 'all' ? null : value),
          }}
          initialSorting={[{ id: 'effectiveFrom', desc: true }]}
          itemNoun={[t`contrato`, t`contratos`]}
          mobileLabel={t`Contratos`}
          onRowClick={(row) =>
            navigate({
              to: '/dashboard/finance/contracts/$id',
              params: { id: String(row.id) },
            })
          }
          emptyIcon={FileIcon}
          emptyState={t`Nenhum contrato ainda`}
          emptyDescription={t`Registre os preços negociados e a vigência de um cliente para que as novas calibrações usem esses valores.`}
          emptyActions={
            <Button render={<Link to="/dashboard/finance/contracts/new" />}>
              <PlusIcon />
              {t`Novo contrato`}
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
              icon={FileIcon}
              title={contract.title}
              subtitle={contract.customerName}
              badge={
                <CommercialAgreementStatusBadge status={contract.status} />
              }
              facts={[
                validityLabel(contract),
                paymentTermLabel(contract.defaultPaymentTermDays),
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
            ? t`Ativar “${actionTitle}”?`
            : t`Cancelar “${actionTitle}”?`
        }
        description={
          action?.kind === 'activate'
            ? t`O contrato passa a valer a partir da vigência: as novas calibrações do cliente usam os preços negociados e o cadastro de conformidade do cliente é atualizado.`
            : t`O contrato passa a Cancelado e as novas calibrações do cliente deixam de usar os preços negociados. As cobranças já emitidas não mudam.`
        }
        confirmLabel={
          action?.kind === 'activate'
            ? t`Ativar contrato`
            : t`Cancelar contrato`
        }
        destructive={action?.kind === 'cancel'}
        pending={pending}
        onConfirm={confirm}
        finalFocus={() => focusListSearch() ?? true}
      />
    </PageContainer>
  )
}
