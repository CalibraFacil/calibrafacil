import { useState } from 'react'
import type { MarginEnvelope } from '@calibra-facil/contracts'
import { queryOptions, useQuery } from '@tanstack/react-query'
import type { ColumnDef } from '@tanstack/react-table'
import { formatNumber, formatPercentPoints } from '@calibra-facil/shared/format'
import { ChartBarLineIcon } from '@hugeicons/core-free-icons'

import { calibraApi } from '@/utils/api'
import { formatFinanceMoney } from '@/lib/finance-formatters'
import { Money } from '@/features/finance/finance-display'
import {
  AnalyticsError,
  AnalyticsPageShell,
  AnalyticsSkeleton,
} from '@/features/finance/components/analytics-shell'
import {
  FinanceDataTable,
  SortHeader,
} from '@/features/finance/components/finance-data-table'
import { SegmentedControl } from '@calibra-facil/ui/segmented-control'
import { SignalTile, StatStrip } from '@calibra-facil/ui/stat-strip'
import { financeKeys } from '@/features/finance/keys'

interface MarginRow {
  entityId: number
  entityName: string
  revenueCents: number
  outsourcedCostCents: number
  partsCostCents: number
  marginCents: number
  marginPercent: number | null
  serviceOrderCount: number
}

type MarginView = 'customer' | 'service'

function marginTone(cents: number) {
  if (cents < 0) return 'critical' as const
  if (cents > 0) return 'ok' as const
  return 'neutral' as const
}

function makeMarginColumns(
  entityTitle: string,
): ColumnDef<MarginRow, unknown>[] {
  return [
    {
      accessorKey: 'entityName',
      id: 'entityName',
      header: ({ column }) => (
        <SortHeader column={column} title={entityTitle} />
      ),
      enableHiding: false,
      cell: ({ row }) => (
        <span className="font-medium">{row.original.entityName}</span>
      ),
    },
    {
      accessorKey: 'revenueCents',
      id: 'revenueCents',
      header: ({ column }) => (
        <SortHeader column={column} title="Receita" numeric />
      ),
      meta: { label: 'Receita', numeric: true },
      cell: ({ row }) => <Money cents={row.original.revenueCents} />,
    },
    {
      accessorKey: 'outsourcedCostCents',
      id: 'outsourcedCostCents',
      header: ({ column }) => (
        <SortHeader column={column} title="Terceiros" numeric />
      ),
      meta: { label: 'Terceiros', numeric: true },
      cell: ({ row }) => (
        <Money cents={row.original.outsourcedCostCents} muted />
      ),
    },
    {
      accessorKey: 'partsCostCents',
      id: 'partsCostCents',
      header: ({ column }) => (
        <SortHeader column={column} title="Peças" numeric />
      ),
      meta: { label: 'Peças', numeric: true },
      cell: ({ row }) => <Money cents={row.original.partsCostCents} muted />,
    },
    {
      accessorKey: 'marginCents',
      id: 'marginCents',
      header: ({ column }) => (
        <SortHeader column={column} title="Margem" numeric />
      ),
      meta: { label: 'Margem', numeric: true },
      cell: ({ row }) => (
        <Money
          cents={row.original.marginCents}
          tone={marginTone(row.original.marginCents)}
          className="font-medium"
        />
      ),
    },
    {
      accessorKey: 'marginPercent',
      id: 'marginPercent',
      header: ({ column }) => <SortHeader column={column} title="%" numeric />,
      meta: { label: '% da margem', numeric: true },
      cell: ({ row }) => (
        <span className="text-muted-foreground">
          {formatPercentPoints(row.original.marginPercent, { maxDecimals: 1 })}
        </span>
      ),
    },
    {
      accessorKey: 'serviceOrderCount',
      id: 'serviceOrderCount',
      header: ({ column }) => <SortHeader column={column} title="OS" numeric />,
      meta: { label: 'OS', numeric: true },
      cell: ({ row }) => formatNumber(row.original.serviceOrderCount),
    },
  ]
}

const CUSTOMER_COLUMNS = makeMarginColumns('Cliente')
const SERVICE_COLUMNS = makeMarginColumns('Serviço')

function marginDashboardsQueryOptions() {
  return queryOptions<MarginEnvelope>({
    queryKey: financeKeys.marginDashboards,
    queryFn: () => calibraApi.finance.getMarginDashboards(),
  })
}

export function MarginDashboardsContent() {
  const { data, isPending, error, refetch, isFetching } = useQuery(
    marginDashboardsQueryOptions(),
  )
  const [view, setView] = useState<MarginView>('customer')

  if (error) {
    return (
      <AnalyticsError
        title="Não foi possível carregar o painel de margens."
        message={error.message}
        onRetry={() => void refetch()}
        retrying={isFetching}
      />
    )
  }
  if (isPending) return <AnalyticsSkeleton />

  const rows = view === 'customer' ? data.byCustomer : data.byService
  const revenue = rows.reduce((sum, row) => sum + row.revenueCents, 0)
  const costs = rows.reduce(
    (sum, row) => sum + row.outsourcedCostCents + row.partsCostCents,
    0,
  )
  const margin = revenue - costs
  const negative = rows.filter((row) => row.marginCents < 0).length

  return (
    <div className="flex flex-col gap-6">
      <div className="flex items-center gap-3">
        <span
          id="margin-view-label"
          className="font-medium text-muted-foreground text-sm"
        >
          Agrupar por
        </span>
        <SegmentedControl
          name="margin-view"
          size="sm"
          aria-labelledby="margin-view-label"
          value={view}
          onValueChange={setView}
          options={[
            { value: 'customer', label: 'Cliente' },
            { value: 'service', label: 'Serviço' },
          ]}
        />
      </div>

      {rows.length > 0 ? (
        <StatStrip columns={3} aria-label="Resumo das margens">
          <SignalTile
            label="Receita"
            value={formatFinanceMoney(revenue)}
            hint={`${formatNumber(rows.length)} ${view === 'customer' ? (rows.length === 1 ? 'cliente' : 'clientes') : rows.length === 1 ? 'serviço' : 'serviços'}`}
          />
          <SignalTile
            label="Custos"
            value={formatFinanceMoney(costs)}
            hint="terceiros e peças"
          />
          <SignalTile
            label="Margem"
            tone={marginTone(margin)}
            value={formatFinanceMoney(margin)}
            hint={
              negative > 0
                ? `${formatNumber(negative)} com margem negativa`
                : revenue > 0
                  ? `${formatPercentPoints((margin / revenue) * 100, { maxDecimals: 1 })} da receita`
                  : undefined
            }
          />
        </StatStrip>
      ) : null}

      <FinanceDataTable
        key={view}
        columns={view === 'customer' ? CUSTOMER_COLUMNS : SERVICE_COLUMNS}
        data={rows}
        getRowId={(row) => String(row.entityId)}
        searchPlaceholder={
          view === 'customer' ? 'Buscar por cliente…' : 'Buscar por serviço…'
        }
        initialSorting={[{ id: 'marginCents', desc: true }]}
        itemNoun={
          view === 'customer'
            ? ['cliente', 'clientes']
            : ['serviço', 'serviços']
        }
        emptyIcon={ChartBarLineIcon}
        emptyState="Sem dados de margem ainda."
        emptyDescription="A margem aparece quando houver receita faturada e custos lançados nas ordens."
      />
    </div>
  )
}

export function MarginDashboardsPage() {
  return (
    <AnalyticsPageShell
      title="Painel de margens"
      description="Receita contra custos de terceiros e peças, por cliente e por serviço."
    >
      <MarginDashboardsContent />
    </AnalyticsPageShell>
  )
}
