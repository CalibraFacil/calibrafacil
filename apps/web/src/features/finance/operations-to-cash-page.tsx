import { useMemo, useState } from 'react'
import type { OperationsToCashEnvelope } from '@calibra-facil/contracts'
import { queryOptions, useQuery } from '@tanstack/react-query'
import type { ColumnDef } from '@tanstack/react-table'
import { ReceiptTextIcon } from 'lucide-react'
import { i18n, type MessageDescriptor } from '@lingui/core'
import { msg, t } from '@lingui/core/macro'
import { formatNumber } from '@calibra-facil/shared/format'

import {
  OPERATIONS_TO_CASH_STAGES,
  type OperationsToCashStage,
} from '@calibra-facil/shared'

import { calibraApi } from '@/utils/api'
import { formatFinanceMoney } from '@/lib/finance-formatters'
import { Money } from '@/features/finance/finance-display'
import {
  AnalyticsError,
  AnalyticsSkeleton,
} from '@/features/finance/components/analytics-shell'
import {
  FinanceDataTable,
  SortHeader,
} from '@/features/finance/components/finance-data-table'
import { Panel } from '@calibra-facil/ui/instrument-panel'
import { SignalTile, StatStrip } from '@calibra-facil/ui/stat-strip'
import { StatusBadge } from '@calibra-facil/ui/status-badge'
import { TwoLineCell } from '@calibra-facil/ui/table-cells'
import { STATUS_TONE } from '@calibra-facil/ui/status-tone'
import { cn } from '@calibra-facil/ui/utils'
import type { SignalTone } from '@calibra-facil/shared/status-vocabulary'
import { financeKeys } from '@/features/finance/keys'
import { useLabCurrency } from '@/hooks/use-lab-currency'

type Stage = OperationsToCashStage
type Item = OperationsToCashEnvelope['items'][number]

const STAGE_ORDER = OPERATIONS_TO_CASH_STAGES

const STAGE_LABELS: Record<Stage, MessageDescriptor> = {
  READY_TO_BILL: msg`Pronto para faturar`,
  SENT_TO_FINANCE: msg`Enviado ao financeiro`,
  INVOICED: msg`Faturado`,
  PARTIALLY_COLLECTED: msg`Recebimento parcial`,
  COLLECTED: msg`Recebido`,
}

function stageLabel(stage: Stage): string {
  return i18n._(STAGE_LABELS[stage])
}

const STAGE_TONE: Record<Stage, SignalTone> = {
  READY_TO_BILL: 'info',
  SENT_TO_FINANCE: 'neutral',
  INVOICED: 'neutral',
  PARTIALLY_COLLECTED: 'warning',
  COLLECTED: 'ok',
}

function stageOptions() {
  return STAGE_ORDER.map((value) => ({ value, label: stageLabel(value) }))
}

function isStage(value: string): value is Stage {
  return STAGE_ORDER.some((stage) => stage === value)
}

function makeItemColumns(): ColumnDef<Item, unknown>[] {
  return [
    {
      id: 'order',
      accessorFn: (row) => `${row.serviceOrderNumber} ${row.customer.name}`,
      header: ({ column }) => <SortHeader column={column} title={t`Ordem`} />,
      enableHiding: false,
      cell: ({ row }) => (
        <TwoLineCell
          truncate="md"
          primary={
            <span className="font-medium">{row.original.customer.name}</span>
          }
          secondary={
            <>
              <span className="font-mono">
                {row.original.serviceOrderNumber}
              </span>{' '}
              · {row.original.unit.name}
            </>
          }
        />
      ),
    },
    {
      id: 'stage',
      accessorFn: (row) => row.stage,
      header: t`Etapa`,
      filterFn: 'arrIncludesSome',
      meta: { label: t`Etapa` },
      cell: ({ row }) => (
        <span className="flex items-center gap-1.5">
          <StatusBadge tone={STAGE_TONE[row.original.stage]}>
            {stageLabel(row.original.stage)}
          </StatusBadge>
          {row.original.isOverdue ? (
            <StatusBadge tone="critical">{t`Atrasada`}</StatusBadge>
          ) : null}
          {row.original.isBlocked ? (
            <StatusBadge tone="critical">{t`Bloqueada`}</StatusBadge>
          ) : null}
        </span>
      ),
    },
    {
      id: 'amount',
      accessorFn: (row) => row.amountCents,
      header: ({ column }) => <SortHeader column={column} title={t`Valor`} />,
      meta: { label: t`Valor`, numeric: true },
      cell: ({ row }) => (
        <Money
          cents={row.original.amountCents}
          currency={row.original.currency}
        />
      ),
    },
  ]
}

function operationsToCashQueryOptions() {
  return queryOptions<OperationsToCashEnvelope>({
    queryKey: financeKeys.operationsToCash,
    queryFn: () => calibraApi.finance.getOperationsToCash(),
  })
}

export function OperationsToCashContent() {
  const labCurrency = useLabCurrency()
  const { data, isPending, error, refetch, isFetching } = useQuery(
    operationsToCashQueryOptions(),
  )
  const [stage, setStage] = useState<string>('all')
  const [query, setQuery] = useState('')
  const itemColumns = useMemo(() => makeItemColumns(), [])

  if (isPending) return <AnalyticsSkeleton tiles={5} />

  if (error || !data) {
    return (
      <AnalyticsError
        title={t`Não foi possível carregar o painel.`}
        message={error?.message}
        onRetry={() => void refetch()}
        retrying={isFetching}
      />
    )
  }

  const attention = data.summary.needsAttention
  const showAttention = attention.overdueCount > 0 || attention.blockedCount > 0
  const overdueCount = attention.overdueCount
  const blockedCount = attention.blockedCount
  const overdueAmount = formatFinanceMoney(attention.overdueCents, labCurrency)
  const blockedAmount = formatFinanceMoney(attention.blockedCents, labCurrency)

  return (
    <div className="flex flex-col gap-6">
      <StatStrip columns={5} aria-label={t`Ordens por etapa até o caixa`}>
        {STAGE_ORDER.map((entry) => {
          const bucket = data.summary.stages[entry]
          const pressed = stage === entry
          return (
            <SignalTile
              key={entry}
              data-testid={`stage-card-${entry}`}
              data-stage={entry}
              tone={bucket.count > 0 ? STAGE_TONE[entry] : 'neutral'}
              label={stageLabel(entry)}
              value={formatNumber(bucket.count)}
              hint={formatFinanceMoney(bucket.totalCents, labCurrency)}
              aria-pressed={pressed}
              className={cn(pressed && 'bg-accent/60')}
              render={
                <button
                  type="button"
                  className="text-start"
                  onClick={() => setStage(pressed ? 'all' : entry)}
                />
              }
            />
          )
        })}
      </StatStrip>

      {showAttention ? (
        <Panel
          className="flex flex-col gap-3 p-4 sm:p-5"
          data-testid="operations-to-cash-attention"
        >
          <div className="flex flex-col gap-0.5">
            <h2 className="font-semibold text-sm">{t`Requer atenção`}</h2>
            <p className="text-muted-foreground text-xs">
              {t`Ordens que travam a conversão em caixa.`}
            </p>
          </div>
          <ul className="flex flex-col gap-2 text-sm">
            {attention.overdueCount > 0 ? (
              <li
                className={cn(
                  'flex items-center justify-between gap-3 rounded-lg border px-3 py-2',
                  STATUS_TONE.critical.alert,
                )}
              >
                <span className="font-medium">{t`Vencidas`}</span>
                <span className="tabular-nums">
                  {t`${overdueCount} OS · ${overdueAmount}`}
                </span>
              </li>
            ) : null}
            {attention.blockedCount > 0 ? (
              <li
                className={cn(
                  'flex items-center justify-between gap-3 rounded-lg border px-3 py-2',
                  STATUS_TONE.warning.alert,
                )}
              >
                <span className="font-medium">{t`Bloqueadas`}</span>
                <span className="tabular-nums">
                  {t`${blockedCount} OS · ${blockedAmount}`}
                </span>
              </li>
            ) : null}
          </ul>
        </Panel>
      ) : null}

      <FinanceDataTable
        columns={itemColumns}
        density="rich"
        data={data.items}
        getRowId={(row) => String(row.serviceOrderId)}
        searchPlaceholder={t`Buscar por OS ou cliente…`}
        search={query}
        onSearchChange={setQuery}
        primaryFilter={{
          columnId: 'stage',
          options: stageOptions(),
          ariaLabel: t`Filtrar por etapa`,
          value: isStage(stage) ? stage : 'all',
          onValueChange: setStage,
          showTabs: false,
        }}
        initialSorting={[{ id: 'amount', desc: true }]}
        itemNoun={[t`ordem`, t`ordens`]}
        mobileLabel={t`Ordens`}
        emptyIcon={ReceiptTextIcon}
        emptyState={t`Sem OS faturáveis no momento.`}
        emptyDescription={t`As ordens concluídas aparecem aqui conforme avançam até o recebimento.`}
        renderMobileRow={(item) => (
          <li className="flex flex-col gap-1.5 px-3.5 py-3">
            <div className="flex items-start justify-between gap-2">
              <span className="min-w-0 font-medium text-sm">
                {item.customer.name}
              </span>
              <Money cents={item.amountCents} currency={item.currency} />
            </div>
            <span className="text-muted-foreground text-xs">
              <span className="font-mono">{item.serviceOrderNumber}</span> ·{' '}
              {item.unit.name}
            </span>
            <div className="flex flex-wrap gap-1.5">
              <StatusBadge tone={STAGE_TONE[item.stage]}>
                {stageLabel(item.stage)}
              </StatusBadge>
              {item.isOverdue ? (
                <StatusBadge tone="critical">{t`Atrasada`}</StatusBadge>
              ) : null}
              {item.isBlocked ? (
                <StatusBadge tone="critical">{t`Bloqueada`}</StatusBadge>
              ) : null}
            </div>
          </li>
        )}
      />
    </div>
  )
}
