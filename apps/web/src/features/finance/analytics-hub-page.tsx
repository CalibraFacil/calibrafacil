import { parseAsString, useQueryState } from 'nuqs'

import { PageContainer } from '@calibra-facil/ui/page-container'
import { PageHeader, PageTabs } from '@calibra-facil/ui/page-header'
import { CashForecastContent } from '@/features/finance/cash-forecast-page'
import { OperationsToCashContent } from '@/features/finance/operations-to-cash-page'
import { MarginDashboardsContent } from '@/features/finance/margin-dashboards-page'
import { RevenueLeakageContent } from '@/features/finance/revenue-leakage-page'

const VIEWS = [
  {
    key: 'previsao',
    label: 'Previsão de caixa',
    description:
      'Quanto deve entrar nos próximos 90 dias, por período de vencimento.',
  },
  {
    key: 'operacao',
    label: 'Operação ao caixa',
    description:
      'Onde cada ordem concluída está entre o faturamento e o recebimento.',
  },
  {
    key: 'margens',
    label: 'Margens',
    description:
      'Receita contra custos de terceiros e peças, por cliente e por serviço.',
  },
  {
    key: 'alertas',
    label: 'Alertas de receita',
    description:
      'Ordens paradas numa etapa por mais tempo do que o esperado: receita que pode não chegar.',
  },
] as const

/**
 * Análises hub: the four operational-finance analyses (cash forecast,
 * operations-to-cash, margins, revenue alerts) under one header. Only the
 * active view's content mounts, so the four analytics queries do not all fire
 * at once.
 */
export function FinanceAnalyticsHubPage() {
  const [view, setView] = useQueryState(
    'view',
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
      {active.key === 'previsao' ? <CashForecastContent /> : null}
      {active.key === 'operacao' ? <OperationsToCashContent /> : null}
      {active.key === 'margens' ? <MarginDashboardsContent /> : null}
      {active.key === 'alertas' ? (
        <RevenueLeakageContent
          classFilter={classFilter ?? undefined}
          onClassFilterChange={(value) => void setClassFilter(value ?? null)}
        />
      ) : null}
    </PageContainer>
  )
}
