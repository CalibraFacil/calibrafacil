import { useMemo, useState } from 'react'
import type { MarginEnvelope } from '@calibra-facil/contracts'
import { queryOptions, useQuery } from '@tanstack/react-query'
import type { ColumnDef } from '@tanstack/react-table'
import { formatNumber, formatPercentPoints } from '@calibra-facil/shared/format'
import { ChartNoAxesCombinedIcon } from 'lucide-react'
import { plural, t } from '@lingui/core/macro'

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
import { SegmentedControl } from '@calibra-facil/ui/segmented-control'
import { SignalTile, StatStrip } from '@calibra-facil/ui/stat-strip'
import { financeKeys } from '@/features/finance/keys'
import { TruncatedText } from '@calibra-facil/ui/table-cells'
import { cn } from '@calibra-facil/ui/utils'
import { columnFit, FLEX_FILL } from '@/components/list/column-fit'
import { useLabCurrency } from '@/hooks/use-lab-currency'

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

function marginColumnsFor(view: MarginView) {
  return makeMarginColumns(view === 'customer' ? t`Cliente` : t`Serviço`)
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
      meta: columnFit({ flex: 'full' }),
      cell: ({ row }) => (
        <TruncatedText className={cn(FLEX_FILL, 'font-medium')}>
          {row.original.entityName}
        </TruncatedText>
      ),
    },
    {
      accessorKey: 'revenueCents',
      id: 'revenueCents',
      header: ({ column }) => <SortHeader column={column} title={t`Receita`} />,
      meta: { label: t`Receita`, numeric: true },
      cell: ({ row }) => <Money cents={row.original.revenueCents} />,
    },
    {
      accessorKey: 'outsourcedCostCents',
      id: 'outsourcedCostCents',
      header: ({ column }) => (
        <SortHeader column={column} title={t`Terceiros`} />
      ),
      meta: {
        label: t`Terceiros`,
        numeric: true,
        ...columnFit({ showFrom: 'xl' }),
      },
      cell: ({ row }) => (
        <Money cents={row.original.outsourcedCostCents} muted />
      ),
    },
    {
      accessorKey: 'partsCostCents',
      id: 'partsCostCents',
      header: ({ column }) => <SortHeader column={column} title={t`Peças`} />,
      meta: {
        label: t`Peças`,
        numeric: true,
        ...columnFit({ showFrom: 'xl' }),
      },
      cell: ({ row }) => <Money cents={row.original.partsCostCents} muted />,
    },
    {
      accessorKey: 'marginCents',
      id: 'marginCents',
      header: ({ column }) => <SortHeader column={column} title={t`Margem`} />,
      meta: { label: t`Margem`, numeric: true },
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
      header: ({ column }) => <SortHeader column={column} title="%" />,
      meta: { label: t`% da margem`, numeric: true },
      cell: ({ row }) => (
        <span className="text-muted-foreground">
          {formatPercentPoints(row.original.marginPercent, { maxDecimals: 1 })}
        </span>
      ),
    },
    {
      accessorKey: 'serviceOrderCount',
      id: 'serviceOrderCount',
      header: ({ column }) => <SortHeader column={column} title={t`OS`} />,
      meta: { label: t`OS`, numeric: true },
      cell: ({ row }) => formatNumber(row.original.serviceOrderCount),
    },
  ]
}

function marginDashboardsQueryOptions() {
  return queryOptions<MarginEnvelope>({
    queryKey: financeKeys.marginDashboards,
    queryFn: () => calibraApi.finance.getMarginDashboards(),
  })
}

export function MarginDashboardsContent() {
  const labCurrency = useLabCurrency()
  const { data, isPending, error, refetch, isFetching } = useQuery(
    marginDashboardsQueryOptions(),
  )
  const [view, setView] = useState<MarginView>('customer')
  const columns = useMemo(() => marginColumnsFor(view), [view])

  if (error) {
    return (
      <AnalyticsError
        title={t`Não foi possível carregar o painel de margens.`}
        message={error.message}
        onRetry={() => void refetch()}
        retrying={isFetching}
      />
    )
  }
  if (isPending) return <AnalyticsSkeleton />

  const rows = view === 'customer' ? data.byCustomer : data.byService
  const rowCount = rows.length
  const revenue = rows.reduce((sum, row) => sum + row.revenueCents, 0)
  const costs = rows.reduce(
    (sum, row) => sum + row.outsourcedCostCents + row.partsCostCents,
    0,
  )
  const margin = revenue - costs
  const negative = rows.filter((row) => row.marginCents < 0).length
  const negativeCount = formatNumber(negative)
  const marginShare = formatPercentPoints(
    revenue > 0 ? (margin / revenue) * 100 : 0,
    { maxDecimals: 1 },
  )

  return (
    <div className="flex flex-col gap-6">
      <div className="flex items-center gap-3">
        <span
          id="margin-view-label"
          className="font-medium text-muted-foreground text-sm"
        >
          {t`Agrupar por`}
        </span>
        <SegmentedControl
          name="margin-view"
          size="sm"
          aria-labelledby="margin-view-label"
          value={view}
          onValueChange={setView}
          options={[
            { value: 'customer', label: t`Cliente` },
            { value: 'service', label: t`Serviço` },
          ]}
        />
      </div>

      {rows.length > 0 ? (
        <StatStrip columns={3} aria-label={t`Resumo das margens`}>
          <SignalTile
            label={t`Receita`}
            value={formatFinanceMoney(revenue, labCurrency)}
            hint={
              view === 'customer'
                ? plural(rowCount, {
                    0: '0 clientes',
                    one: '# cliente',
                    other: '# clientes',
                  })
                : plural(rowCount, {
                    0: '0 serviços',
                    one: '# serviço',
                    other: '# serviços',
                  })
            }
          />
          <SignalTile
            label={t`Custos`}
            value={formatFinanceMoney(costs, labCurrency)}
            hint={t`terceiros e peças`}
          />
          <SignalTile
            label={t`Margem`}
            tone={marginTone(margin)}
            value={formatFinanceMoney(margin, labCurrency)}
            hint={
              negative > 0
                ? t`${negativeCount} com margem negativa`
                : revenue > 0
                  ? t`${marginShare} da receita`
                  : undefined
            }
          />
        </StatStrip>
      ) : null}

      <FinanceDataTable
        key={view}
        columns={columns}
        data={rows}
        getRowId={(row) => String(row.entityId)}
        searchPlaceholder={
          view === 'customer' ? t`Buscar por cliente…` : t`Buscar por serviço…`
        }
        initialSorting={[{ id: 'marginCents', desc: true }]}
        itemNoun={
          view === 'customer'
            ? [t`cliente`, t`clientes`]
            : [t`serviço`, t`serviços`]
        }
        emptyIcon={ChartNoAxesCombinedIcon}
        emptyState={t`Sem dados de margem ainda.`}
        emptyDescription={t`A margem aparece quando houver receita faturada e custos lançados nas ordens.`}
      />
    </div>
  )
}
