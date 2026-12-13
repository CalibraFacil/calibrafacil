import { useQuery } from '@tanstack/react-query'
import { useNavigate } from '@tanstack/react-router'
import { TriangleAlertIcon } from 'lucide-react'
import { plural, t } from '@lingui/core/macro'
import { formatNumber } from '@calibra-facil/shared/format'

import { useHasPermission } from '@/components/permission-gate'
import { Money } from '@/features/finance/finance-display'
import {
  financeEligibleJobsQueryOptions,
  useFinanceBillingReadinessData,
} from '@/features/finance/queries'
import { Alert, AlertDescription, AlertTitle } from '@calibra-facil/ui/alert'
import { Button } from '@calibra-facil/ui/button'
import { PageContainer } from '@calibra-facil/ui/page-container'
import {
  PageHeader,
  PageTabs,
  type PageMetaItem,
} from '@calibra-facil/ui/page-header'

import { CalibrationsTab, CalibrationsTabLocked } from './calibrations-tab'
import {
  ELIGIBLE_JOBS_LIMIT,
  READINESS_QUEUE_LIMIT,
  type BillingTab,
  type MoneyTotal,
  jobsReadout,
  ordersReadout,
} from './model'
import { ServiceOrdersTab } from './service-orders-tab'

const EMPTY_ITEMS: never[] = []
const EMPTY_JOBS: never[] = []

/** Sums by currency; an empty list reads as zero, not as nothing. */
function Totals({ totals }: { totals: ReadonlyArray<MoneyTotal> }) {
  if (totals.length === 0) return <Money cents={0} />
  return (
    <>
      {totals.map((total, index) => (
        <span key={total.currency}>
          {index > 0 ? ' + ' : null}
          <Money
            cents={total.cents}
            currency={total.currency}
            className="font-medium text-foreground"
          />
        </span>
      ))}
    </>
  )
}

/**
 * "Pronto para faturar" (spec §3.6): what is waiting to be billed, in two
 * tabs. Service orders come from the readiness queue; standalone
 * calibrations from the eligible-jobs list, which the API keeps to approved
 * work of no service order and with no billing document (spec §3.6).
 */
export function FinanceBillingReadinessPage({
  tab = 'ordens',
  statusFilter,
}: {
  tab?: BillingTab
  statusFilter?: string
}) {
  const navigate = useNavigate()
  const canCreateDocument = useHasPermission({
    financial: ['document_create'],
  })

  const queueQuery = useFinanceBillingReadinessData()
  const jobsQuery = useQuery({
    ...financeEligibleJobsQueryOptions({ mode: 'single', search: '' }),
    // This GET also writes the listed jobs' pricing snapshots on the server
    // (their price is frozen then), so it runs only when someone opens the
    // calibrations tab, never on a visit to the orders; its tab count shows
    // once it has been loaded. A minute of freshness spares a write pass on
    // every tab switch.
    enabled: canCreateDocument && tab === 'calibracoes',
    staleTime: 60_000,
  })

  const queue = queueQuery.data
  const items = queue?.data ?? EMPTY_ITEMS
  const jobs = jobsQuery.data?.data ?? EMPTY_JOBS
  const orders = ordersReadout(items)
  const eligible = jobsReadout(jobs)

  function setTab(next: string) {
    void navigate({
      to: '/dashboard/finance/billing-readiness',
      search: { tab: next === 'calibracoes' ? 'calibracoes' : undefined },
      replace: true,
    })
  }

  function setStatus(status: string | undefined) {
    void navigate({
      to: '/dashboard/finance/billing-readiness',
      search: { status },
      replace: true,
    })
  }

  const readyCount = orders.ready.count
  const readyOrders = plural(readyCount, {
    0: 'em 0 ordens prontas',
    one: 'em # ordem pronta',
    other: 'em # ordens prontas',
  })
  const readyPhrase = orders.partial
    ? t`${readyOrders} nesta página`
    : readyOrders
  const queueLimit = READINESS_QUEUE_LIMIT
  const eligibleLimit = formatNumber(ELIGIBLE_JOBS_LIMIT)
  const billPhrase = eligible.partial
    ? t`a faturar nas ${eligibleLimit} aprovações mais recentes`
    : t`a faturar`

  const ordersMeta: PageMetaItem[] = queue
    ? [
        {
          id: 'ready',
          label: (
            <span>
              <Totals totals={orders.ready.totals} /> {readyPhrase}
            </span>
          ),
        },
        ...(orders.partial
          ? [
              {
                id: 'scope',
                label: t`a fila lê as ${queueLimit} ordens atualizadas mais recentemente`,
              },
            ]
          : []),
      ]
    : []

  const jobsMeta: PageMetaItem[] =
    canCreateDocument && jobsQuery.data
      ? [
          {
            id: 'total',
            label: (
              <span>
                <Totals totals={eligible.totals} /> {billPhrase}
              </span>
            ),
          },
        ]
      : []

  return (
    <PageContainer>
      <PageHeader
        title={t`Pronto para faturar`}
        description={t`Uma ordem de serviço é faturada inteira, pela OS, com as calibrações abertas nela; calibrações fora de OS, uma a uma ou juntas por cliente.`}
        meta={tab === 'ordens' ? ordersMeta : jobsMeta}
        tabs={
          <PageTabs
            value={tab}
            onValueChange={setTab}
            aria-label={t`O que faturar`}
            items={[
              {
                value: 'ordens',
                label: t`Ordens de serviço`,
                count: queue ? orders.waiting : undefined,
                id: 'billing-tab-ordens',
                controls: 'billing-panel',
              },
              {
                value: 'calibracoes',
                label: t`Calibrações avulsas`,
                count:
                  canCreateDocument && jobsQuery.data
                    ? eligible.count
                    : undefined,
                id: 'billing-tab-calibracoes',
                controls: 'billing-panel',
              },
            ]}
          />
        }
      />

      <div
        id="billing-panel"
        role="tabpanel"
        aria-labelledby={`billing-tab-${tab}`}
        className="flex flex-col gap-4"
      >
        {tab === 'ordens' ? (
          queueQuery.isError ? (
            <Alert variant="error">
              <TriangleAlertIcon />
              <AlertTitle>
                {t`Não foi possível carregar a fila de faturamento.`}
              </AlertTitle>
              <AlertDescription>
                {queueQuery.error.message}
                <Button
                  variant="outline"
                  size="sm"
                  className="w-fit"
                  loading={queueQuery.isFetching}
                  onClick={() => void queueQuery.refetch()}
                >
                  {t`Tentar novamente`}
                </Button>
              </AlertDescription>
            </Alert>
          ) : (
            <ServiceOrdersTab
              items={items}
              isLoading={queueQuery.isPending}
              integrationConnected={
                queue
                  ? queue.billing.integrationState === 'connected'
                  : undefined
              }
              statusFilter={statusFilter}
              onStatusChange={setStatus}
            />
          )
        ) : canCreateDocument ? (
          <CalibrationsTab
            jobs={jobs}
            isLoading={jobsQuery.isPending}
            error={jobsQuery.error}
            isRefetching={jobsQuery.isFetching}
            onRetry={() => void jobsQuery.refetch()}
          />
        ) : (
          <CalibrationsTabLocked />
        )}
      </div>
    </PageContainer>
  )
}
