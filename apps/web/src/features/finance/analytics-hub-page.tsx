import { parseAsString, useQueryState } from 'nuqs'

import { PageContainer } from '@calibra-facil/ui/page-container'
import { PageHeader, PageTabs } from '@calibra-facil/ui/page-header'
import { CashForecastContent } from '@/features/finance/cash-forecast-page'
import { OperationsToCashContent } from '@/features/finance/operations-to-cash-page'
import { MarginDashboardsContent } from '@/features/finance/margin-dashboards-page'
import { RevenueLeakageContent } from '@/features/finance/revenue-leakage-page'
import { ANALYTICS_TABS } from '@/features/finance/analytics-search'

const VIEWS = [
  {
    key: ANALYTICS_TABS.cashForecast,
    label: 'Previsão de caixa',
    description:
      'Quanto deve entrar nos próximos 90 dias, por período de vencimento.',
  },
  {
    key: ANALYTICS_TABS.operationsToCash,
    label: 'Operação ao caixa',
    description:
      'Onde cada ordem concluída está entre o faturamento e o recebimento.',
  },
  {
    key: ANALYTICS_TABS.margins,
    label: 'Margens',
    description:
      'Receita contra custos de terceiros e peças, por cliente e por serviço.',
  },
  {
    key: ANALYTICS_TABS.revenueAlerts,
    label: 'Alertas de receita',
    description:
      'Ordens paradas numa etapa por mais tempo do que o esperado: receita que pode não chegar.',
  },
] as const

/**
 * Análises: the four operational-finance analyses (cash forecast,
 * operations-to-cash, margins, revenue alerts) as the tabs of one page,
 * `?tab=`. They have no routes of their own; the old ones redirect here. Only
 * the active tab's content mounts, so the four analytics queries do not all
 * fire at once.
 */
export function FinanceAnalyticsHubPage() {
  const [view, setView] = useQueryState(
    'tab',
    parseAsString.withDefault(VIEWS[0].key),
  )
  const [classFilter, setClassFilter] = useQueryState('class', parseAsString)
  const active = VIEWS.find((entry) => entry.key === view) ?? VIEWS[0]

  return (
    <PageContainer>
      <PageHeader
        title="Análises financeiras"
        description={active.description}
        tabs={
          <PageTabs
            value={active.key}
            onValueChange={(value) => void setView(value)}
            aria-label="Análises financeiras"
            items={VIEWS.map((entry) => ({
              value: entry.key,
              label: entry.label,
            }))}
          />
        }
      />
      {active.key === ANALYTICS_TABS.cashForecast ? (
        <CashForecastContent />
      ) : null}
      {active.key === ANALYTICS_TABS.operationsToCash ? (
        <OperationsToCashContent />
      ) : null}
      {active.key === ANALYTICS_TABS.margins ? (
        <MarginDashboardsContent />
      ) : null}
      {active.key === ANALYTICS_TABS.revenueAlerts ? (
        <RevenueLeakageContent
          classFilter={classFilter ?? undefined}
          onClassFilterChange={(value) => void setClassFilter(value ?? null)}
        />
      ) : null}
    </PageContainer>
  )
}
