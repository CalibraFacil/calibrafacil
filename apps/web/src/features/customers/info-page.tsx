import { t } from '@lingui/core/macro'
import { Link, useNavigate } from '@tanstack/react-router'

import { CircleDollarSignIcon, ReceiptIcon } from 'lucide-react'
import { formatMoney } from '@calibra-facil/shared'
import type {
  CustomerFinancialTimelineDocument,
  CustomerFinancialTimeline,
  FinancialFreshness,
} from '@calibra-facil/shared'
import {
  useCustomerDetailData,
  useCustomerFinancialTimelineData,
} from '@/features/customers/queries'
import type { CustomerDetail } from '@/features/customers/types'
import {
  customerFinancialTimelineRow,
  customerTimelineFreshnessLabel,
} from '@/features/customers/financial-timeline-model'
import { Alert, AlertTitle } from '@calibra-facil/ui/alert'
import { Button } from '@calibra-facil/ui/button'
import { Skeleton } from '@calibra-facil/ui/skeleton'
import {
  ClientMetric,
  ClientMetricStrip,
  ClientPanel,
  ClientPanelBody,
} from '@/features/customers/components/client-detail-ui'
import { CustomerEditForm } from '@/features/customers/components/customer-edit-form'
import { CustomerTaxExemptionsPanel } from '@/features/customers/components/customer-tax-exemptions'
import { CustomerContactsPanel } from '@/features/customers/components/customer-contacts'
import { useLabCountry } from '@/hooks/use-lab-country'
import { isDesktopRuntime } from '@/runtime/desktop'
import {
  shouldReturnToSyncConflicts,
  type SyncConflictReturnSearch,
} from '@/runtime/sync-conflict-return-search'
import { SyncConflictReturnNotice } from '@/runtime/sync-conflict-return'
import { useDashboardContextState } from '@/contexts/dashboard-context'
import { useCustomerGroupsList } from '@/features/customer-groups/queries'

export function ClientInfoTab({
  id,
  conflictReturn,
}: {
  id: string
  conflictReturn: SyncConflictReturnSearch
}) {
  const { data: customer, isLoading } = useCustomerDetailData(id)

  if (isLoading) {
    return <InfoSkeleton />
  }

  if (!customer) {
    return (
      <Alert variant="error">
        <AlertTitle>{t`Cliente não encontrado`}</AlertTitle>
      </Alert>
    )
  }

  return (
    <ClientInfoForm
      key={customer.id}
      customer={customer}
      customerId={id}
      conflictReturn={conflictReturn}
    />
  )
}

export function CustomerFinancialTimelineBlock({
  documents,
  summary,
  freshness,
  loading,
  error,
  onRetry,
}: {
  documents: CustomerFinancialTimelineDocument[]
  summary: CustomerFinancialTimeline['summary'] | null
  freshness: FinancialFreshness | null
  loading: boolean
  error: Error | null
  onRetry: () => void
}) {
  const scopeLabel = summary?.scopeLabel
  const shownDocuments = summary?.documents ?? 0
  const totalDocuments = summary?.totalDocuments ?? 0
  if (loading) {
    return (
      <ClientPanelBody>
        <div
          aria-live="polite"
          className="border-b border-border/70 py-5 text-sm text-muted-foreground"
        >
          {t`Carregando linha do tempo financeira...`}
        </div>
      </ClientPanelBody>
    )
  }

  if (error) {
    return (
      <ClientPanelBody>
        <div
          aria-live="polite"
          className="flex flex-col gap-3 border-b border-border/70 py-5 text-sm text-muted-foreground sm:flex-row sm:items-center sm:justify-between"
        >
          <span>{t`Linha do tempo financeira indisponível no momento.`}</span>
          <Button type="button" variant="outline" size="sm" onClick={onRetry}>
            {t`Tentar novamente`}
          </Button>
        </div>
      </ClientPanelBody>
    )
  }

  return (
    <ClientPanelBody>
      <section className="border-b border-border/70 py-6">
        <div className="flex items-start gap-3">
          <span
            aria-hidden="true"
            className="mt-0.5 grid size-9 shrink-0 place-items-center rounded-lg bg-muted text-muted-foreground ring-1 ring-foreground/10"
          >
            <ReceiptIcon className="size-4" />
          </span>
          <div className="min-w-0 flex-1">
            <h3 className="text-sm font-medium">
              {t`Linha do tempo financeira`}
            </h3>
            <p className="mt-1 text-xs text-muted-foreground">
              {customerTimelineFreshnessLabel(freshness)}
            </p>
            {documents.length === 0 ? (
              <p className="mt-2 text-sm text-muted-foreground">
                {t`Nenhum documento financeiro registrado para este cliente.`}
              </p>
            ) : (
              <>
                {summary ? (
                  <div className="mt-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
                    <div className="rounded-lg border border-border/70 bg-muted/30 px-3 py-2.5">
                      <p className="text-xs text-muted-foreground">
                        {t`Documentos`}
                      </p>
                      <p className="mt-1 text-sm font-medium tabular-nums">
                        {summary.totalDocuments === summary.documents
                          ? summary.documents
                          : t`${shownDocuments} de ${totalDocuments}`}
                      </p>
                    </div>
                    <div className="rounded-lg border border-border/70 bg-muted/30 px-3 py-2.5">
                      <p className="text-xs text-muted-foreground">
                        {t`Em aberto`}
                      </p>
                      <p className="mt-1 text-sm font-medium tabular-nums">
                        {formatMoney(summary.openCents)}
                      </p>
                    </div>
                    <div className="rounded-lg border border-border/70 bg-muted/30 px-3 py-2.5">
                      <p className="text-xs text-muted-foreground">
                        {t`Vencido`}
                      </p>
                      <p
                        className={`mt-1 text-sm font-medium tabular-nums ${
                          summary.overdueCents > 0
                            ? 'text-destructive-foreground'
                            : ''
                        }`}
                      >
                        {formatMoney(summary.overdueCents)}
                      </p>
                    </div>
                    <div className="rounded-lg border border-border/70 bg-muted/30 px-3 py-2.5">
                      <p className="text-xs text-muted-foreground">
                        {t`Recebido`}
                      </p>
                      <p className="mt-1 text-sm font-medium tabular-nums">
                        {formatMoney(summary.receivedCents)}
                      </p>
                    </div>
                  </div>
                ) : null}
                {scopeLabel ? (
                  <p className="mt-2 text-xs text-muted-foreground">
                    {t`Resumo financeiro: ${scopeLabel}.`}
                  </p>
                ) : null}
                <div className="mt-4 divide-y divide-border/70 border-y border-border/70">
                  {documents.map((document) => {
                    const row = customerFinancialTimelineRow(document)
                    return (
                      <article
                        key={document.id}
                        className="grid gap-3 py-4 lg:grid-cols-[minmax(0,1fr)_9rem_9rem]"
                      >
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <p className="font-medium text-sm">{row.title}</p>
                            <span className="rounded-full bg-muted px-2 py-0.5 text-xs text-muted-foreground">
                              {row.statusLabel}
                            </span>
                          </div>
                          <p className="mt-1 text-xs text-muted-foreground">
                            {row.fiscalLabel ? `${row.fiscalLabel} · ` : ''}
                            {row.evidenceLabel}
                          </p>
                          {row.evidenceReconnectPath &&
                          row.evidenceReconnectLabel ? (
                            <p className="mt-1 text-xs">
                              <Button
                                render={<Link to={row.evidenceReconnectPath} />}
                                variant="link"
                                size="xs"
                                className="h-auto p-0 text-xs"
                              >
                                {row.evidenceReconnectLabel}
                              </Button>
                            </p>
                          ) : null}
                        </div>
                        <div className="text-sm tabular-nums">
                          <p className="text-muted-foreground">{t`Vencimento`}</p>
                          <p>{row.dueDateLabel}</p>
                        </div>
                        <div className="text-sm tabular-nums">
                          <p className="text-muted-foreground">{t`Total / pago`}</p>
                          <p>
                            {row.amountLabel} / {row.paidLabel}
                          </p>
                        </div>
                      </article>
                    )
                  })}
                </div>
                {summary?.isTruncated ? (
                  <p className="mt-3 text-xs text-muted-foreground">
                    {t`Mostrando os ${shownDocuments} de ${totalDocuments} documentos financeiros mais recentes.`}
                  </p>
                ) : null}
              </>
            )}
          </div>
        </div>
      </section>
    </ClientPanelBody>
  )
}

function ClientInfoForm({
  customer,
  customerId,
  conflictReturn,
}: {
  customer: CustomerDetail
  customerId: string
  conflictReturn: SyncConflictReturnSearch
}) {
  const navigate = useNavigate()
  const { country: labCountry } = useLabCountry()
  const { activeOrganizationId } = useDashboardContextState()
  const { query: financialTimelineQuery, available: hasFinancial } =
    useCustomerFinancialTimelineData({ id: customerId })
  const { query: groupsQuery, available: hasCustomerGroups } =
    useCustomerGroupsList(activeOrganizationId)
  const groups = groupsQuery.data?.data ?? []

  const financialSummary = customer.financialSummary

  return (
    <div className="space-y-6">
      <SyncConflictReturnNotice search={conflictReturn} />
      <ClientPanel
        title={t`Informações do cliente`}
        description={t`Dados cadastrais, contato principal e endereço usados no atendimento, nas ordens de serviço e nos documentos financeiros.`}
      >
        <ClientMetricStrip>
          <ClientMetric
            icon={ReceiptIcon}
            label={t`Documentos em aberto`}
            value={String(financialSummary?.openDocumentsCount ?? 0)}
          />
          <ClientMetric
            icon={ReceiptIcon}
            label={t`Documentos vencidos`}
            tone={
              (financialSummary?.overdueDocumentsCount ?? 0) > 0
                ? 'critical'
                : 'neutral'
            }
            value={String(financialSummary?.overdueDocumentsCount ?? 0)}
          />
          <ClientMetric
            icon={CircleDollarSignIcon}
            label={t`Saldo em aberto`}
            value={formatMoney(financialSummary?.openBalanceCents ?? 0)}
          />
          <ClientMetric
            icon={CircleDollarSignIcon}
            label={t`Saldo vencido`}
            tone={financialSummary?.overdueBalanceFlag ? 'critical' : 'neutral'}
            value={formatMoney(financialSummary?.overdueBalanceCents ?? 0)}
          />
        </ClientMetricStrip>

        {hasFinancial ? (
          <CustomerFinancialTimelineBlock
            loading={financialTimelineQuery.isLoading}
            error={financialTimelineQuery.error}
            documents={financialTimelineQuery.data?.data.data ?? []}
            summary={financialTimelineQuery.data?.data.summary ?? null}
            freshness={financialTimelineQuery.data?.data.freshness ?? null}
            onRetry={() => {
              void financialTimelineQuery.refetch()
            }}
          />
        ) : null}

        <CustomerEditForm
          customer={customer}
          customerId={customerId}
          groups={groups}
          showGroupField={hasCustomerGroups}
          onSaved={() => {
            if (shouldReturnToSyncConflicts(conflictReturn)) {
              navigate({ to: '/dashboard/sync/conflicts' })
              return
            }
            navigate({
              to: '/dashboard/clients/$id/info',
              params: { id: customer.publicId },
            })
          }}
        />
      </ClientPanel>
      {!isDesktopRuntime() ? (
        <CustomerContactsPanel
          customerId={customerId}
          customerNumericId={customer.id}
          customerName={customer.name}
        />
      ) : null}
      {labCountry && labCountry !== 'BR' && !isDesktopRuntime() ? (
        <CustomerTaxExemptionsPanel
          customerId={customerId}
          labCountry={labCountry}
        />
      ) : null}
    </div>
  )
}

function InfoSkeleton() {
  return (
    <div aria-busy="true" className="flex flex-col gap-6">
      <Skeleton className="h-24 rounded-xl" />
      <SkeletonFormSection />
      <SkeletonFormSection />
    </div>
  )
}

function SkeletonFormSection() {
  return (
    <div className="grid gap-4 border-t pt-8 lg:grid-cols-[16rem_minmax(0,1fr)]">
      <div className="space-y-2">
        <Skeleton className="h-4 w-24" />
        <Skeleton className="h-4 w-40" />
      </div>
      <div className="grid gap-5 sm:grid-cols-2">
        <div className="space-y-2">
          <Skeleton className="h-4 w-24" />
          <Skeleton className="h-9 w-full" />
        </div>
        <div className="space-y-2">
          <Skeleton className="h-4 w-20" />
          <Skeleton className="h-9 w-full" />
        </div>
      </div>
    </div>
  )
}
