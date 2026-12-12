import { Link } from '@tanstack/react-router'
import { Skeleton } from '@calibra-facil/ui/skeleton'
import { SignalTile, StatStrip } from '@calibra-facil/ui/stat-strip'
import { formatNumber } from '@calibra-facil/shared/format'

import { ANALYTICS_TABS } from '@/features/finance/analytics-search'
import { formatFinanceMoney } from '@/lib/finance-formatters'
import type {
  FinanceOverviewResponse,
  ReceivablesAttention,
} from '@/features/finance/types'

function StripSkeleton({ columns }: { columns: 3 | 4 }) {
  return (
    <StatStrip columns={columns} aria-busy="true" aria-label="Carregando">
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

function plural(count: number, one: string, other: string) {
  return `${formatNumber(count)} ${count === 1 ? one : other}`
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
  if (!overview) return <StripSkeleton columns={4} />

  const overdueCents = overview.totals.overdueCents
  const { blocked, blockedCents, ready, readyCents, leakage, leakageCents } =
    attention

  // Every tile leads with money; the count of orders is the hint.
  return (
    <StatStrip columns={4} aria-label="O que precisa de atenção">
      <SignalTile
        label="Vencido"
        tone={overdueCents > 0 ? 'critical' : 'neutral'}
        value={formatFinanceMoney(overdueCents)}
        // One definition: the sum of the installments past their due date, and
        // the link opens exactly those installments.
        hint={overdueCents > 0 ? 'em parcelas vencidas' : 'nada em atraso'}
        render={
          <Link
            to="/dashboard/finance/receivables"
            search={{ tab: 'recebimentos', parcela: 'OVERDUE' }}
          />
        }
      />
      <SignalTile
        label="Faturamento bloqueado"
        tone={blocked !== null && blocked > 0 ? 'critical' : 'neutral'}
        value={blocked === null ? '—' : formatFinanceMoney(blockedCents)}
        hint={
          blocked === null
            ? 'indisponível agora'
            : blocked > 0
              ? `${plural(blocked, 'ordem aguarda', 'ordens aguardam')} correção`
              : 'nenhuma ordem bloqueada'
        }
        render={
          <Link
            to="/dashboard/finance/billing-readiness"
            search={{ status: 'BLOCKED' }}
          />
        }
      />
      <SignalTile
        label="Receita parada"
        tone={leakage !== null && leakage > 0 ? 'warning' : 'neutral'}
        value={leakage === null ? '—' : formatFinanceMoney(leakageCents)}
        hint={
          leakage === null
            ? 'indisponível agora'
            : leakage > 0
              ? `${plural(leakage, 'ordem parada', 'ordens paradas')} numa etapa`
              : 'nenhum alerta de receita'
        }
        render={
          <Link
            to="/dashboard/finance/analytics"
            search={{ tab: ANALYTICS_TABS.revenueAlerts }}
          />
        }
      />
      <SignalTile
        label="Pronto para faturar"
        tone={ready !== null && ready > 0 ? 'info' : 'neutral'}
        value={ready === null ? '—' : formatFinanceMoney(readyCents)}
        hint={
          ready === null
            ? 'indisponível agora'
            : ready > 0
              ? plural(ready, 'ordem a faturar', 'ordens a faturar')
              : 'nada aguardando fatura'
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
  if (!overview) return <StripSkeleton columns={4} />
  const { totals, counts, pendingExports } = overview
  // `issuedCents` sums issued, overdue and paid documents: the count and the
  // list it opens cover the same three statuses.
  const emittedDocuments =
    counts.issuedDocuments + counts.overdueDocuments + counts.paidDocuments

  return (
    <StatStrip columns={4} aria-label="Posição financeira">
      <SignalTile
        label="Emitido"
        value={formatFinanceMoney(totals.issuedCents)}
        hint={`${plural(emittedDocuments, 'documento', 'documentos')} · ${plural(counts.draftDocuments, 'rascunho', 'rascunhos')}`}
        render={
          <Link
            to="/dashboard/finance/receivables"
            search={{ tab: 'documentos', status: 'ISSUED,OVERDUE,PAID' }}
          />
        }
      />
      <SignalTile
        label="Em aberto"
        value={formatFinanceMoney(totals.openCents)}
        hint="a receber"
        render={
          <Link
            to="/dashboard/finance/receivables"
            search={{ tab: 'recebimentos', parcela: 'OPEN,OVERDUE' }}
          />
        }
      />
      <SignalTile
        label="Recebido"
        tone={totals.receivedCents > 0 ? 'ok' : 'neutral'}
        value={formatFinanceMoney(totals.receivedCents)}
        // The value sums receipts per installment; a document count would miss a
        // partly paid bill, so the hint names what the value and link cover.
        hint="Recebimentos registrados"
        render={
          <Link
            to="/dashboard/finance/receivables"
            search={{ tab: 'recebimentos', parcela: 'PAID' }}
          />
        }
      />
      <SignalTile
        label="Envios ao ERP"
        tone={pendingExports > 0 ? 'warning' : 'neutral'}
        value={formatNumber(pendingExports)}
        hint={
          pendingExports > 0
            ? pendingExports === 1
              ? 'documento aguardando envio'
              : 'documentos aguardando envio'
            : 'fila de envio vazia'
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
