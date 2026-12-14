import { t } from '@lingui/core/macro'
import {
  approvedQuoteCents,
  quoteItemDecision,
  quoteTotals,
  type QuoteItemDecision,
} from '@calibra-facil/shared/quote-optionals'
import { Badge } from '@calibra-facil/ui/badge'

import { ITEM_TYPE_LABELS, money } from '@/features/service-orders/detail-model'
import type { ServiceOrderQuote } from '@/features/service-orders/types'

function decisionTag(
  decision: QuoteItemDecision,
): { label: string; variant: 'outline' | 'success' | 'secondary' } | null {
  switch (decision) {
    case 'offered':
      return { label: t`opcional`, variant: 'outline' }
    case 'accepted':
      return { label: t`Opcional aceito`, variant: 'success' }
    case 'left_out':
      return { label: t`Opcional deixado de fora`, variant: 'secondary' }
    case 'required':
      return null
  }
}

export function QuoteVersionDetails({
  quote,
  currency,
}: {
  quote: ServiceOrderQuote
  currency?: string
}) {
  const totals = quoteTotals(quote.items)
  const approvedIds = quote.approvedOptionalItemIds ?? []
  const approved = quote.status === 'approved'
  const approvedCents = approvedQuoteCents(quote, quote.items, approvedIds)

  return (
    <>
      {quote.items.length ? (
        <ul className="flex flex-col gap-1">
          {quote.items.map((item) => {
            const decision = quoteItemDecision(item, quote)
            const tag = decisionTag(decision)
            const code = item.code
            return (
              <li
                key={item.id}
                className="flex items-start justify-between gap-3 text-xs"
              >
                <span className="text-pretty text-muted-foreground">
                  <span
                    className={
                      decision === 'left_out'
                        ? 'text-muted-foreground line-through'
                        : 'text-foreground'
                    }
                  >
                    {item.description}
                  </span>{' '}
                  · {ITEM_TYPE_LABELS[item.type]} ·{' '}
                  <span className="tabular-nums">
                    {item.quantity} {item.unit}
                  </span>
                  {code ? (
                    <>
                      {' '}
                      · <span className="font-mono">{t`Código ${code}`}</span>
                    </>
                  ) : null}
                  {tag ? (
                    <>
                      {' '}
                      <Badge
                        variant={tag.variant}
                        size="sm"
                        className="align-middle"
                      >
                        {tag.label}
                      </Badge>
                    </>
                  ) : null}
                </span>
                <span
                  className={
                    decision === 'left_out'
                      ? 'shrink-0 text-muted-foreground tabular-nums line-through'
                      : 'shrink-0 tabular-nums'
                  }
                >
                  {money(item.totalPriceCents, currency)}
                </span>
              </li>
            )
          })}
        </ul>
      ) : null}
      {totals.optionalCount > 0 ? (
        <dl className="flex flex-col gap-0.5 border-t pt-2 text-xs">
          <div className="flex justify-between gap-3">
            <dt className="text-muted-foreground">{t`Total sem opcionais`}</dt>
            <dd className="tabular-nums">
              {money(quote.totalCents, currency)}
            </dd>
          </div>
          <div className="flex justify-between gap-3">
            <dt className="text-muted-foreground">
              {t`Opcionais, fora do total`}
            </dt>
            <dd className="text-muted-foreground tabular-nums">
              {money(totals.optionalCents, currency)}
            </dd>
          </div>
          {approved ? (
            <div className="flex justify-between gap-3 font-medium">
              <dt>{t`Aprovado, com os opcionais aceitos`}</dt>
              <dd className="tabular-nums">{money(approvedCents, currency)}</dd>
            </div>
          ) : null}
        </dl>
      ) : null}
    </>
  )
}

export function quoteHeadlineCents(quote: ServiceOrderQuote): number {
  return quote.status === 'approved'
    ? approvedQuoteCents(
        quote,
        quote.items,
        quote.approvedOptionalItemIds ?? [],
      )
    : quote.totalCents
}
