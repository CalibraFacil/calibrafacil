import { TriangleAlertIcon } from 'lucide-react'
import { t } from '@lingui/core/macro'
import type {
  BillingPreviewLine,
  BillingReviewWarning,
} from '@calibra-facil/shared'
import { formatNumber } from '@calibra-facil/shared/format'
import { Alert, AlertDescription, AlertTitle } from '@calibra-facil/ui/alert'

import { Money } from '@/features/finance/finance-display'

/**
 * What the order's document will charge, line by line, before "Enviar": the
 * order's own work (the quote's items, or its total, or the evaluation fee)
 * and each calibration at its price. "Enviar" issues the document with no
 * draft, so this list is the review: a calibration the lab also typed into the
 * quote shows here twice, and the API's warning says so.
 */
export function BillingLinesList({
  lines,
  warnings,
}: {
  lines: ReadonlyArray<BillingPreviewLine>
  warnings: ReadonlyArray<BillingReviewWarning>
}) {
  if (lines.length === 0 && warnings.length === 0) return null
  return (
    <div className="flex flex-col gap-3">
      {warnings.map((warning) => (
        <Alert key={warning.code} variant="warning">
          <TriangleAlertIcon />
          <AlertTitle>{t`Revise antes de enviar`}</AlertTitle>
          <AlertDescription>{warning.label}</AlertDescription>
        </Alert>
      ))}
      {lines.length > 0 ? (
        <ul
          aria-label={t`Itens da cobrança`}
          className="flex flex-col divide-y divide-border text-sm"
        >
          {lines.map((line, index) => (
            <li
              // Lines have no id before the document exists; their order is
              // the document's (two equal quote items are two lines).
              // oxlint-disable-next-line react/no-array-index-key
              key={index}
              className="flex items-baseline justify-between gap-3 py-1.5"
            >
              <span className="min-w-0">
                {line.jobNumber ? (
                  <span className="mr-1.5 font-mono text-muted-foreground text-xs">
                    {line.jobNumber}
                  </span>
                ) : null}
                <span>{line.description}</span>
                {line.quantity > 1 && line.unitPriceCents !== null ? (
                  <span className="text-muted-foreground">
                    {' '}
                    · {formatNumber(line.quantity)} ×{' '}
                    <Money
                      cents={line.unitPriceCents}
                      currency={line.currency ?? undefined}
                    />
                  </span>
                ) : null}
              </span>
              {line.totalCents === null ? (
                <span className="whitespace-nowrap text-muted-foreground">
                  {t`Sem preço`}
                </span>
              ) : (
                <Money
                  cents={line.totalCents}
                  currency={line.currency ?? undefined}
                />
              )}
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  )
}
