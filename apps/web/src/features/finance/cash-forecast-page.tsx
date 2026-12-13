import type { CashForecastEnvelope } from '@calibra-facil/contracts'
import { queryOptions, useQuery } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { i18n, type MessageDescriptor } from '@lingui/core'
import { msg, plural, t } from '@lingui/core/macro'

import { calibraApi } from '@/utils/api'
import { formatFinanceMoney } from '@/lib/finance-formatters'
import { Money } from '@/features/finance/finance-display'
import {
  AnalyticsError,
  AnalyticsSkeleton,
} from '@/features/finance/components/analytics-shell'
import { Panel } from '@calibra-facil/ui/instrument-panel'
import { SignalTile, StatStrip } from '@calibra-facil/ui/stat-strip'
import { financeKeys } from '@/features/finance/keys'
import { useLabCurrency } from '@/hooks/use-lab-currency'

type Bucket =
  | 'THIS_WEEK'
  | 'NEXT_WEEK'
  | 'IN_30_DAYS'
  | 'IN_60_DAYS'
  | 'IN_90_DAYS'

const BUCKET_ORDER: ReadonlyArray<Bucket> = [
  'THIS_WEEK',
  'NEXT_WEEK',
  'IN_30_DAYS',
  'IN_60_DAYS',
  'IN_90_DAYS',
]

const BUCKET_LABELS: Record<Bucket, MessageDescriptor> = {
  THIS_WEEK: msg`Esta semana`,
  NEXT_WEEK: msg`Próxima semana`,
  IN_30_DAYS: msg`Em 30 dias`,
  IN_60_DAYS: msg`Em 60 dias`,
  IN_90_DAYS: msg`Em 90 dias`,
}

function cashForecastQueryOptions() {
  return queryOptions<CashForecastEnvelope>({
    queryKey: financeKeys.cashForecast,
    queryFn: () => calibraApi.finance.getCashForecast(),
  })
}

function installments(count: number) {
  return plural(count, {
    0: '0 parcelas',
    one: '# parcela',
    other: '# parcelas',
  })
}

export function CashForecastContent() {
  const labCurrency = useLabCurrency()
  const { data, isPending, error, refetch, isFetching } = useQuery(
    cashForecastQueryOptions(),
  )

  if (isPending) return <AnalyticsSkeleton />

  if (error || !data) {
    return (
      <AnalyticsError
        title={t`Não foi possível carregar a previsão.`}
        message={error?.message}
        onRetry={() => void refetch()}
        retrying={isFetching}
      />
    )
  }

  const scale = Math.max(
    1,
    ...BUCKET_ORDER.map(
      (bucket) =>
        data.buckets[bucket].confirmedCents +
        data.buckets[bucket].projectedCents,
    ),
  )
  const hasOverdue = data.totals.overdueCents > 0
  // `totals.confirmedCents` also counts the overdue bucket, which is not "in 90
  // days" and which the bars leave out: the tile sums the same buckets as the bars.
  const confirmed90Cents = BUCKET_ORDER.reduce(
    (sum, bucket) => sum + data.buckets[bucket].confirmedCents,
    0,
  )
  const projected90Cents = BUCKET_ORDER.reduce(
    (sum, bucket) => sum + data.buckets[bucket].projectedCents,
    0,
  )

  return (
    <div className="flex flex-col gap-6">
      <StatStrip
        columns={hasOverdue ? 3 : 2}
        aria-label={t`Totais da previsão`}
      >
        <SignalTile
          label={t`Confirmado em 90 dias`}
          tone={confirmed90Cents > 0 ? 'info' : 'neutral'}
          value={formatFinanceMoney(confirmed90Cents, labCurrency)}
          data-testid="cash-forecast-confirmed"
          hint={t`parcelas em aberto a vencer`}
        />
        <SignalTile
          label={t`Projetado`}
          value={formatFinanceMoney(projected90Cents, labCurrency)}
          hint={t`contratos recorrentes ativos`}
        />
        {hasOverdue ? (
          <SignalTile
            data-testid="cash-forecast-overdue"
            label={t`Vencido`}
            tone="critical"
            value={formatFinanceMoney(data.totals.overdueCents, labCurrency)}
            hint={installments(data.buckets.OVERDUE.confirmedCount)}
            render={
              <Link
                to="/dashboard/finance/receivables"
                search={{ tab: 'recebimentos', parcela: 'OVERDUE' }}
              />
            }
          />
        ) : null}
      </StatStrip>

      <Panel className="flex flex-col gap-5 p-4 sm:p-5">
        <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-2">
          <div className="flex flex-col gap-0.5">
            <h2 className="font-semibold text-sm">{t`Entradas por período`}</h2>
            <p className="text-muted-foreground text-xs">
              {t`Parcelas em aberto e projeção, pela data de vencimento.`}
            </p>
          </div>
          <div
            className="flex items-center gap-4 text-muted-foreground text-xs"
            aria-hidden
          >
            <span className="inline-flex items-center gap-1.5">
              <span className="size-2.5 rounded-sm bg-primary" />
              {t`Confirmado`}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="size-2.5 rounded-sm bg-[repeating-linear-gradient(135deg,var(--primary)_0_2px,transparent_2px_5px)] ring-1 ring-primary/60" />
              {t`Projetado`}
            </span>
          </div>
        </div>
        <div
          className="flex flex-col gap-4"
          data-testid="cash-forecast-buckets"
        >
          {BUCKET_ORDER.map((bucket) => {
            const summary = data.buckets[bucket]
            const confirmedWidth = (summary.confirmedCents / scale) * 100
            const projectedWidth = (summary.projectedCents / scale) * 100
            const bucketLabel = i18n._(BUCKET_LABELS[bucket])
            const confirmedAmount = formatFinanceMoney(
              summary.confirmedCents,
              labCurrency,
            )
            const projectedAmount = formatFinanceMoney(
              summary.projectedCents,
              labCurrency,
            )
            return (
              <div
                key={bucket}
                data-testid={`bucket-${bucket}`}
                data-bucket={bucket}
                className="grid gap-1.5 sm:grid-cols-[9.5rem_minmax(0,1fr)_9rem] sm:items-center sm:gap-4"
              >
                <div className="flex items-baseline justify-between gap-2 sm:flex-col sm:items-start sm:gap-0">
                  <span className="font-medium text-sm">{bucketLabel}</span>
                  <span className="text-muted-foreground text-xs">
                    {installments(summary.confirmedCount)}
                  </span>
                </div>
                <div
                  className="flex h-2.5 overflow-hidden rounded-full bg-muted"
                  role="img"
                  aria-label={t`${bucketLabel}: ${confirmedAmount} confirmado, ${projectedAmount} projetado`}
                >
                  <div
                    className="h-full bg-primary"
                    style={{ width: `${confirmedWidth}%` }}
                  />
                  <div
                    className="h-full bg-[repeating-linear-gradient(135deg,var(--primary)_0_2px,transparent_2px_5px)]"
                    style={{ width: `${projectedWidth}%` }}
                  />
                </div>
                <div className="flex flex-col sm:items-end">
                  <Money
                    cents={summary.confirmedCents}
                    muted={summary.confirmedCents === 0}
                    className="font-medium text-sm"
                  />
                  {summary.projectedCents > 0 ? (
                    <span className="text-muted-foreground text-xs tabular-nums">
                      {t`+ ${projectedAmount} projetado`}
                    </span>
                  ) : null}
                </div>
              </div>
            )
          })}
        </div>
      </Panel>
    </div>
  )
}
