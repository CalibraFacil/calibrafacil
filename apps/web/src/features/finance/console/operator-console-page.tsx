import { Link, useNavigate } from '@tanstack/react-router'
import {
  ChevronRightIcon,
  PlusIcon,
  ReceiptTextIcon,
  TriangleAlertIcon,
} from 'lucide-react'
import type { ColumnDef } from '@tanstack/react-table'
import { i18n, type MessageDescriptor } from '@lingui/core'
import { msg, t } from '@lingui/core/macro'
import { useMemo } from 'react'

import { Alert, AlertDescription, AlertTitle } from '@calibra-facil/ui/alert'
import { Button } from '@calibra-facil/ui/button'
import { DataTable } from '@calibra-facil/ui/data-table'
import { EmptyState } from '@calibra-facil/ui/empty'
import { TwoLineCell } from '@calibra-facil/ui/table-cells'
import { FinanceDateCell } from '@/features/finance/components/finance-cells'
import { PageContainer } from '@calibra-facil/ui/page-container'
import { PageHeader, type PageMetaItem } from '@calibra-facil/ui/page-header'
import { Panel } from '@calibra-facil/ui/instrument-panel'
import { Skeleton } from '@calibra-facil/ui/skeleton'
import { STATUS_TONE } from '@calibra-facil/ui/status-tone'
import { cn } from '@calibra-facil/ui/utils'
import type { SignalTone } from '@calibra-facil/shared/status-vocabulary'

import { BillingDocumentStatusBadge } from '@/features/finance/components/finance-status-badges'
import {
  ConsoleAttention,
  ConsolePosition,
} from '@/features/finance/console/console-vitals'
import {
  Money,
  billingDocumentToneOf,
} from '@/features/finance/finance-display'
import {
  useFinanceBillingReadinessData,
  useFinanceOverviewData,
  useFinanceRevenueLeakageData,
} from '@/features/finance/queries'
import type {
  FinanceOverviewResponse,
  ReceivablesAttention,
} from '@/features/finance/types'
import { formatFinanceDate, formatFinanceMoney } from '@/lib/finance-formatters'
import {
  StackedRow,
  StackedRows,
  StackedRowsSkeleton,
} from '@/shared/stacked-rows'
import { useLabCurrency } from '@/hooks/use-lab-currency'

type RecentDocument = FinanceOverviewResponse['recentDocuments'][number]

const AGING_BUCKETS: Array<{
  key: string
  label: MessageDescriptor
  tone: SignalTone
}> = [
  { key: '0_30', label: msg`0–30 dias`, tone: 'neutral' },
  { key: '31_60', label: msg`31–60 dias`, tone: 'warning' },
  { key: '61_90', label: msg`61–90 dias`, tone: 'warning' },
  { key: '90_plus', label: msg`Mais de 90 dias`, tone: 'critical' },
]

function draftLabel(id: number) {
  return t`Rascunho #${id}`
}

function dueFact(dueDate: string | null | undefined) {
  const date = formatFinanceDate(dueDate)
  return t`vence ${date}`
}

function makeRecentDocumentColumns(): ColumnDef<RecentDocument, unknown>[] {
  return [
    {
      accessorKey: 'documentNumber',
      id: 'documentNumber',
      header: t`Documento`,
      cell: ({ row }) => (
        <TwoLineCell
          primary={
            <Link
              to="/dashboard/finance/documents/$id"
              params={{ id: row.original.publicId }}
              // The row is the tab stop (Enter opens it); the link stays for
              // Cmd/Ctrl-click and a new tab.
              tabIndex={-1}
              className="font-medium font-mono hover:underline"
            >
              {row.original.documentNumber ?? draftLabel(row.original.id)}
            </Link>
          }
          secondary={
            row.original.unitName ? (
              <span className="block max-w-48 truncate">
                {row.original.unitName}
              </span>
            ) : null
          }
        />
      ),
    },
    {
      accessorKey: 'customerName',
      id: 'customerName',
      header: t`Cliente`,
      meta: { truncate: 'md' },
    },
    {
      accessorKey: 'status',
      id: 'status',
      header: t`Status`,
      cell: ({ row }) => (
        <BillingDocumentStatusBadge status={row.original.status} />
      ),
    },
    {
      accessorKey: 'dueDate',
      id: 'dueDate',
      header: t`Vencimento`,
      cell: ({ row }) => <FinanceDateCell value={row.original.dueDate} />,
    },
    {
      accessorKey: 'totalCents',
      id: 'totalCents',
      header: t`Valor`,
      meta: { numeric: true },
      cell: ({ row }) => (
        <Money
          cents={row.original.totalCents}
          tone={
            row.original.status === 'OVERDUE'
              ? billingDocumentToneOf(row.original.status)
              : 'neutral'
          }
        />
      ),
    },
  ]
}

/**
 * Money-attention numbers from the readiness queue and the leakage alerts. The
 * counts and the amounts of a tile come from the same list, so they agree.
 */
function useReceivablesAttention(): ReceivablesAttention {
  const readiness = useFinanceBillingReadinessData()
  const leakage = useFinanceRevenueLeakageData()
  const items = readiness.data?.data ?? []
  const totalOf = (status: 'READY' | 'BLOCKED') => {
    const rows = items.filter((item) => item.readinessStatus === status)
    return {
      count: rows.length,
      cents: rows.reduce((sum, item) => sum + item.amountCents, 0),
    }
  }
  const ready = totalOf('READY')
  const blocked = totalOf('BLOCKED')
  return {
    blocked: readiness.data ? blocked.count : null,
    blockedCents: blocked.cents,
    ready: readiness.data ? ready.count : null,
    readyCents: ready.cents,
    leakage: leakage.data ? leakage.data.summary.totalAlerts : null,
    leakageCents: (leakage.data?.alerts ?? []).reduce(
      (sum, alert) => sum + alert.amountCents,
      0,
    ),
  }
}

export function FinanceOperatorConsolePage() {
  const labCurrency = useLabCurrency()
  const navigate = useNavigate()
  const overviewQuery = useFinanceOverviewData()
  const attention = useReceivablesAttention()

  const data = overviewQuery.data
  const recentDocuments = data?.recentDocuments ?? []
  // No document was ever issued and nothing is owed: the aging bars and the
  // empty table would only repeat "R$ 0,00", so the page says how billing
  // starts instead.
  const hasNoActivity =
    data !== undefined &&
    recentDocuments.length === 0 &&
    AGING_BUCKETS.every((bucket) => (data.aging[bucket.key] ?? 0) === 0)

  const openAmount = formatFinanceMoney(
    data?.totals.openCents ?? 0,
    labCurrency,
  )
  const overdueAmount = formatFinanceMoney(
    data?.totals.overdueCents ?? 0,
    labCurrency,
  )
  const recentDocumentColumns = useMemo(() => makeRecentDocumentColumns(), [])
  const meta: PageMetaItem[] | undefined = data
    ? [
        {
          label: t`${openAmount} em aberto`,
        },
        data.totals.overdueCents > 0
          ? {
              tone: 'critical',
              label: t`${overdueAmount} vencido`,
            }
          : { label: t`nada vencido` },
      ]
    : undefined

  return (
    <PageContainer>
      <PageHeader
        title={t`Financeiro`}
        description={
          meta
            ? undefined
            : t`O que precisa de atenção no dinheiro do laboratório.`
        }
        meta={meta}
        actions={[
          {
            label: t`Recebíveis`,
            icon: ReceiptTextIcon,
            render: <Link to="/dashboard/finance/receivables" />,
          },
        ]}
        primaryAction={
          <Button render={<Link to="/dashboard/finance/documents/new" />}>
            <PlusIcon />
            {t`Nova cobrança`}
          </Button>
        }
      />

      {overviewQuery.isError ? (
        <Alert variant="error">
          <TriangleAlertIcon />
          <AlertTitle>
            {t`Não foi possível carregar o painel financeiro.`}
          </AlertTitle>
          <AlertDescription>
            {overviewQuery.error.message}
            <Button
              variant="outline"
              size="sm"
              className="w-fit"
              loading={overviewQuery.isFetching}
              onClick={() => void overviewQuery.refetch()}
            >
              {t`Tentar novamente`}
            </Button>
          </AlertDescription>
        </Alert>
      ) : (
        <>
          <section aria-labelledby="finance-attention" className="grid gap-2.5">
            <h2
              id="finance-attention"
              className="font-medium text-muted-foreground text-sm"
            >
              {t`Precisa de atenção`}
            </h2>
            <ConsoleAttention overview={data} attention={attention} />
          </section>

          <section aria-labelledby="finance-position" className="grid gap-2.5">
            <h2
              id="finance-position"
              className="font-medium text-muted-foreground text-sm"
            >
              {t`Posição financeira`}
            </h2>
            <ConsolePosition overview={data} />
          </section>

          {hasNoActivity ? (
            <FinanceGettingStarted />
          ) : (
            <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
              <section
                aria-labelledby="finance-recent"
                className="grid min-w-0 gap-2.5"
              >
                <div className="flex min-h-7 items-center justify-between gap-2">
                  <h2
                    id="finance-recent"
                    className="font-medium text-muted-foreground text-sm"
                  >
                    {t`Documentos recentes`}
                  </h2>
                  <Button
                    variant="ghost"
                    size="xs"
                    render={<Link to="/dashboard/finance/receivables" />}
                  >
                    {t`Ver recebíveis`}
                    <ChevronRightIcon />
                  </Button>
                </div>
                <div className="hidden md:block">
                  <DataTable
                    columns={recentDocumentColumns}
                    data={recentDocuments}
                    isLoading={overviewQuery.isPending}
                    density="rich"
                    itemName={t`documentos`}
                    label={t`Documentos recentes`}
                    empty={
                      <EmptyState
                        size="sm"
                        icon={ReceiptTextIcon}
                        title={t`Nenhum documento recente`}
                        description={t`Os documentos de cobrança emitidos aparecem aqui.`}
                      />
                    }
                    onRowClick={(row) =>
                      navigate({
                        to: '/dashboard/finance/documents/$id',
                        params: { id: row.publicId },
                      })
                    }
                  />
                </div>
                <div className="md:hidden">
                  {overviewQuery.isPending ? (
                    <StackedRowsSkeleton label={t`Carregando documentos`} />
                  ) : (
                    <StackedRows label={t`Documentos recentes`}>
                      {recentDocuments.map((doc) => (
                        <StackedRow
                          key={doc.id}
                          link={(props) => (
                            <Link
                              to="/dashboard/finance/documents/$id"
                              params={{ id: doc.publicId }}
                              {...props}
                            />
                          )}
                          icon={ReceiptTextIcon}
                          title={
                            <span className="font-mono text-[0.8125rem]">
                              {doc.documentNumber ?? draftLabel(doc.id)}
                            </span>
                          }
                          subtitle={doc.customerName}
                          badge={
                            <BillingDocumentStatusBadge status={doc.status} />
                          }
                          facts={[
                            formatFinanceMoney(doc.totalCents, doc.currency),
                            dueFact(doc.dueDate),
                          ]}
                        />
                      ))}
                    </StackedRows>
                  )}
                </div>
              </section>

              <AgingPanel
                aging={data?.aging}
                isLoading={overviewQuery.isPending}
              />
            </div>
          )}
        </>
      )}
    </PageContainer>
  )
}

/**
 * Overdue balance by days late: one bar per band, the value written at the end
 * of each, so the picture needs no legend or tooltip.
 */
function AgingPanel({
  aging,
  isLoading,
}: {
  aging: Record<string, number> | undefined
  isLoading: boolean
}) {
  const values = AGING_BUCKETS.map((bucket) => aging?.[bucket.key] ?? 0)
  const max = Math.max(...values, 1)
  const total = values.reduce((sum, value) => sum + value, 0)

  return (
    <Panel className="flex flex-col gap-4 p-4">
      <div className="flex flex-col gap-0.5">
        <h2 className="font-semibold text-sm">{t`Envelhecimento`}</h2>
        <p className="text-muted-foreground text-xs">
          {t`Saldo vencido por faixa de atraso.`}
        </p>
      </div>
      {isLoading ? (
        <div className="flex flex-col gap-4">
          {AGING_BUCKETS.map((bucket) => (
            <Skeleton key={bucket.key} className="h-9 w-full" />
          ))}
        </div>
      ) : total === 0 ? (
        <p className="rounded-lg bg-muted/60 px-3 py-4 text-center text-muted-foreground text-sm">
          {t`Nenhum saldo vencido.`}
        </p>
      ) : (
        <ul className="flex flex-col gap-3.5">
          {AGING_BUCKETS.map((bucket, index) => {
            const value = values[index]
            const tone: SignalTone = value > 0 ? bucket.tone : 'neutral'
            return (
              <li key={bucket.key} className="flex flex-col gap-1.5">
                <div className="flex items-baseline justify-between gap-2 text-sm">
                  <span className="text-muted-foreground">
                    {i18n._(bucket.label)}
                  </span>
                  <Money
                    cents={value}
                    muted={value === 0}
                    className="font-medium"
                  />
                </div>
                <div
                  aria-hidden
                  className="h-1.5 overflow-hidden rounded-full bg-muted"
                >
                  <div
                    className={cn('h-full rounded-full', STATUS_TONE[tone].dot)}
                    style={{ width: `${(value / max) * 100}%` }}
                  />
                </div>
              </li>
            )
          })}
        </ul>
      )}
      <Button
        variant="ghost"
        size="sm"
        className="justify-between"
        render={
          <Link
            to="/dashboard/finance/receivables"
            search={{ tab: 'recebimentos', parcela: 'OVERDUE' }}
          />
        }
      >
        {t`Ver parcelas em atraso`}
        <ChevronRightIcon />
      </Button>
    </Panel>
  )
}

const GETTING_STARTED_STEPS = [
  {
    title: msg`Dê preço aos serviços`,
    description: msg`Uma calibração só pode ser faturada quando o serviço tem preço ou um contrato que o cubra.`,
    to: '/dashboard/services',
    action: msg`Abrir serviços`,
  },
  {
    title: msg`Fature o que foi aprovado`,
    description: msg`Calibrações aprovadas aparecem em "Pronto para faturar", agrupadas por cliente.`,
    to: '/dashboard/finance/billing-readiness',
    action: msg`Ver pronto para faturar`,
  },
  {
    title: msg`Conecte o ERP (opcional)`,
    description: msg`As cobranças emitidas podem seguir para o seu ERP sem redigitação.`,
    to: '/dashboard/finance/erp',
    action: msg`Abrir ERP`,
  },
] as const

function FinanceGettingStarted() {
  return (
    <Panel className="flex flex-col gap-5 p-5 sm:p-6">
      <div className="flex flex-col gap-1">
        <h2 className="font-semibold text-base">{t`Nenhuma cobrança ainda`}</h2>
        <p className="text-muted-foreground text-sm">
          {t`O painel se preenche quando a primeira cobrança é emitida. Três passos levam até lá.`}
        </p>
      </div>
      <ol className="grid gap-3 md:grid-cols-3">
        {GETTING_STARTED_STEPS.map((step, index) => {
          const stepNumber = index + 1
          return (
            <li
              key={step.to}
              className="flex flex-col gap-2 rounded-xl border bg-muted/40 p-4"
            >
              <span className="font-mono text-muted-foreground text-xs">
                {t`Passo ${stepNumber}`}
              </span>
              <span className="font-medium text-sm">{i18n._(step.title)}</span>
              <span className="text-pretty text-muted-foreground text-sm">
                {i18n._(step.description)}
              </span>
              <Button
                variant="outline"
                size="sm"
                className="mt-auto self-start"
                render={<Link to={step.to} />}
              >
                {i18n._(step.action)}
              </Button>
            </li>
          )
        })}
      </ol>
    </Panel>
  )
}
