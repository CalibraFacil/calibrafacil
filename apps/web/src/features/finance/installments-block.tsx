import { plural, t } from '@lingui/core/macro'
import {
  RECEIVABLE_INSTALLMENT_STATUS,
  type FinancialInstallmentStatus,
  type FinancialInstallmentsSummary,
  type ReceivableInstallmentStatus,
} from '@calibra-facil/shared'
import { formatCalendarDate, formatMoney } from '@calibra-facil/shared/format'
import { Badge } from '@calibra-facil/ui/badge'
import { StatusBadge } from '@calibra-facil/ui/status-badge'
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from '@calibra-facil/ui/card'
import { cn } from '@calibra-facil/ui/utils'

interface InstallmentsBlockProps {
  installments: FinancialInstallmentStatus[]
  summary: FinancialInstallmentsSummary
  /** Max rows to render inline. Defaults to 12. */
  maxRows?: number
}

function rowToneClasses(status: ReceivableInstallmentStatus): string {
  return status === 'VOID' ? 'opacity-60 line-through' : ''
}

function sortInstallments(rows: FinancialInstallmentStatus[]) {
  return [...rows].sort((a, b) => {
    const numericDelta = (a.installmentNumber ?? 0) - (b.installmentNumber ?? 0)
    if (numericDelta !== 0) return numericDelta
    const dateA = a.dueDate ? new Date(a.dueDate).getTime() : 0
    const dateB = b.dueDate ? new Date(b.dueDate).getTime() : 0
    return dateA - dateB
  })
}

export function InstallmentsBlock({
  installments,
  summary,
  maxRows = 12,
}: InstallmentsBlockProps) {
  if (summary.total === 0) return null

  const sorted = sortInstallments(installments)
  const visible = sorted.slice(0, maxRows)
  const truncated = sorted.length > visible.length
  const paidCount = summary.paidCount
  const voidCount = summary.voidCount
  const payableCount = summary.total - summary.voidCount
  // A document's installments share its one currency.
  const currency = sorted[0]?.currency
  const openAmount = formatMoney(summary.openCents, currency)
  const overdueAmount = formatMoney(summary.overdueCents, currency)
  const shownCount = visible.length
  const totalCount = sorted.length

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">{t`Parcelas`}</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="flex flex-wrap gap-2">
          <Badge variant="outline">
            {t`${paidCount} de ${payableCount} pagas`}
          </Badge>
          <Badge variant="outline">{t`${openAmount} em aberto`}</Badge>
          {summary.overdueCount > 0 && (
            <Badge
              variant="outline"
              className="border-destructive/40 text-destructive"
            >
              {t`${overdueAmount} em atraso`}
            </Badge>
          )}
          {summary.voidCount > 0 && (
            <Badge variant="outline" className="text-muted-foreground">
              {plural(voidCount, {
                0: '0 anuladas',
                one: '# anulada',
                other: '# anuladas',
              })}
            </Badge>
          )}
        </div>
        <ul className="space-y-1">
          {visible.map((row) => {
            // A due date is a calendar date (a Postgres date): show the day it names.
            const dueDate = formatCalendarDate(row.dueDate, 'date', {
              empty: '',
            })
            const installmentNumber = row.installmentNumber
            return (
              <li
                key={row.id}
                className={cn(
                  'flex flex-wrap items-center justify-between gap-2 rounded-md border px-3 py-2 text-sm',
                  rowToneClasses(row.status),
                )}
                data-testid="installment-row"
                data-status={row.status}
              >
                <span className="font-medium">
                  {t`Parcela #${installmentNumber}`}
                </span>
                {dueDate && (
                  <span className="text-xs text-muted-foreground">
                    {t`Vencimento ${dueDate}`}
                  </span>
                )}
                <span className="font-mono tabular-nums">
                  {formatMoney(row.amountCents, row.currency)}
                </span>
                <StatusBadge
                  tone={RECEIVABLE_INSTALLMENT_STATUS.tone(row.status)}
                  className="shrink-0"
                >
                  {RECEIVABLE_INSTALLMENT_STATUS.label(row.status)}
                </StatusBadge>
              </li>
            )
          })}
        </ul>
        {truncated && (
          <p className="text-xs text-muted-foreground">
            {t`Mostrando ${shownCount} de ${totalCount} parcelas`}
          </p>
        )}
      </CardContent>
    </Card>
  )
}
