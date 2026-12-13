import { Link } from '@tanstack/react-router'
import { plural, t } from '@lingui/core/macro'
import { Skeleton } from '@calibra-facil/ui/skeleton'
import { SignalTile, StatStrip } from '@calibra-facil/ui/stat-strip'
import { formatNumber } from '@calibra-facil/shared/format'

import { ANALYTICS_TABS } from '@/features/finance/analytics-search'
import { formatFinanceMoney } from '@/lib/finance-formatters'
import type {
  FinanceOverviewResponse,
  ReceivablesAttention,
} from '@/features/finance/types'
import { useLabCurrency } from '@/hooks/use-lab-currency'

function StripSkeleton({ columns }: { columns: 3 | 4 }) {
  return (
    <StatStrip columns={columns} aria-busy="true" aria-label={t`Carregando`}>
      {Array.from({ length: columns }).map((_cell, index) => (
        <div key={index} className="flex flex-col gap-2.5 bg-card p-4">
          <Skeleton className="h-3.5 w-20" />
          <Skeleton className="h-7 w-28" />
          <Skeleton className="h-3.5 w-32" />
        </div>
      ))}
    </StatStrip>
  )
}

/**
 * "O que precisa de dinheiro agora": the four numbers that mean money is
 * stuck, each a launchpad to the filtered list that resolves it.
 */
export function ConsoleAttention({
  overview,
  attention,
}: {
  overview?: FinanceOverviewResponse
  attention: ReceivablesAttention
}) {
  const labCurrency = useLabCurrency()
  if (!overview) return <StripSkeleton columns={4} />

  const overdueCents = overview.totals.overdueCents
  const { blocked, blockedCents, ready, readyCents, leakage, leakageCents } =
    attention

  // Every tile leads with money; the count of orders is the hint.
  return (
    <StatStrip columns={4} aria-label={t`O que precisa de atenção`}>
      <SignalTile
        label={t`Vencido`}
        tone={overdueCents > 0 ? 'critical' : 'neutral'}
        value={formatFinanceMoney(overdueCents, labCurrency)}
        // One definition: the sum of the installments past their due date, and
        // the link opens exactly those installments.
        hint={overdueCents > 0 ? t`em parcelas vencidas` : t`nada em atraso`}
        render={
          <Link
            to="/dashboard/finance/receivables"
            search={{ tab: 'recebimentos', parcela: 'OVERDUE' }}
          />
        }
      />
      <SignalTile
        label={t`Faturamento bloqueado`}
        tone={blocked !== null && blocked > 0 ? 'critical' : 'neutral'}
        value={
          blocked === null ? '—' : formatFinanceMoney(blockedCents, labCurrency)
        }
        hint={
          blocked === null
            ? t`indisponível agora`
            : blocked > 0
              ? plural(blocked, {
                  0: '0 ordens aguardam correção',
                  one: '# ordem aguarda correção',
                  other: '# ordens aguardam correção',
                })
              : t`nenhuma ordem bloqueada`
        }
        render={
          <Link
            to="/dashboard/finance/billing-readiness"
            search={{ status: 'BLOCKED' }}
          />
        }
      />
      <SignalTile
        label={t`Receita parada`}
        tone={leakage !== null && leakage > 0 ? 'warning' : 'neutral'}
        value={
          leakage === null ? '—' : formatFinanceMoney(leakageCents, labCurrency)
        }
        hint={
          leakage === null
            ? t`indisponível agora`
            : leakage > 0
              ? plural(leakage, {
                  0: '0 ordens paradas numa etapa',
                  one: '# ordem parada numa etapa',
                  other: '# ordens paradas numa etapa',
                })
              : t`nenhum alerta de receita`
        }
        render={
          <Link
            to="/dashboard/finance/analytics"
            search={{ tab: ANALYTICS_TABS.revenueAlerts }}
          />
        }
      />
      <SignalTile
        label={t`Pronto para faturar`}
        tone={ready !== null && ready > 0 ? 'info' : 'neutral'}
        value={
          ready === null ? '—' : formatFinanceMoney(readyCents, labCurrency)
        }
        hint={
          ready === null
            ? t`indisponível agora`
            : ready > 0
              ? plural(ready, {
                  0: '0 ordens a faturar',
                  one: '# ordem a faturar',
                  other: '# ordens a faturar',
                })
              : t`nada aguardando fatura`
        }
        render={
          <Link
            to="/dashboard/finance/billing-readiness"
            search={{ status: 'READY' }}
          />
        }
      />
    </StatStrip>
  )
}

/** The money position of the cycle: issued, open, received and the export queue. */
export function ConsolePosition({
  overview,
}: {
  overview?: FinanceOverviewResponse
}) {
  const labCurrency = useLabCurrency()
  if (!overview) return <StripSkeleton columns={4} />
  const { totals, counts, pendingExports } = overview
  // `issuedCents` sums issued, overdue and paid documents: the count and the
  // list it opens cover the same three statuses.
  const emittedDocuments =
    counts.issuedDocuments + counts.overdueDocuments + counts.paidDocuments
  const draftCount = counts.draftDocuments
  const emittedLabel = plural(emittedDocuments, {
    0: '0 documentos',
    one: '# documento',
    other: '# documentos',
  })
  const draftLabel = plural(draftCount, {
    0: '0 rascunhos',
    one: '# rascunho',
    other: '# rascunhos',
  })

  return (
    <StatStrip columns={4} aria-label={t`Posição financeira`}>
      <SignalTile
        label={t`Emitido`}
        value={formatFinanceMoney(totals.issuedCents, labCurrency)}
        hint={t`${emittedLabel} · ${draftLabel}`}
        render={
          <Link
            to="/dashboard/finance/receivables"
            search={{ tab: 'documentos', status: 'ISSUED,OVERDUE,PAID' }}
          />
        }
      />
      <SignalTile
        label={t`Em aberto`}
        value={formatFinanceMoney(totals.openCents, labCurrency)}
        hint={t`a receber`}
        render={
          <Link
            to="/dashboard/finance/receivables"
            search={{ tab: 'recebimentos', parcela: 'OPEN,OVERDUE' }}
          />
        }
      />
      <SignalTile
        label={t`Recebido`}
        tone={totals.receivedCents > 0 ? 'ok' : 'neutral'}
        value={formatFinanceMoney(totals.receivedCents, labCurrency)}
        // The value sums receipts per installment; a document count would miss a
        // partly paid bill, so the hint names what the value and link cover.
        hint={t`Recebimentos registrados`}
        render={
          <Link
            to="/dashboard/finance/receivables"
            search={{ tab: 'recebimentos', parcela: 'PAID' }}
          />
        }
      />
      <SignalTile
        label={t`Envios ao ERP`}
        tone={pendingExports > 0 ? 'warning' : 'neutral'}
        value={formatNumber(pendingExports)}
        hint={
          pendingExports > 0
            ? pendingExports === 1
              ? t`documento aguardando envio`
              : t`documentos aguardando envio`
            : t`fila de envio vazia`
        }
        render={
          <Link
            to="/dashboard/finance/erp"
            search={{ export: 'NOT_EXPORTED' }}
          />
        }
      />
    </StatStrip>
  )
}
