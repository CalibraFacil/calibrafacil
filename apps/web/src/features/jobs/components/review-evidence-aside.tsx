import { CircleCheckIcon, TriangleAlertIcon } from 'lucide-react'
import { plural, t } from '@lingui/core/macro'
import { Trans } from '@lingui/react/macro'
import {
  DetailsItem,
  DetailsList,
  DetailsSection,
} from '@calibra-facil/ui/details-list'
import { STATUS_TONE } from '@calibra-facil/ui/status-tone'
import { cn } from '@calibra-facil/ui/utils'
import {
  renderAcceptanceBadge,
  type JobReviewModel,
} from './review-render-helpers'

function CheckValue({ ok, children }: { ok: boolean; children: string }) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 font-medium',
        STATUS_TONE[ok ? 'ok' : 'critical'].text,
      )}
    >
      {ok ? (
        <CircleCheckIcon aria-hidden className="size-4" />
      ) : (
        <TriangleAlertIcon aria-hidden className="size-4" />
      )}
      {children}
    </span>
  )
}

/**
 * The reviewer's rail before the decision: what must be true to approve
 * (readings, results, traceability) and every acceptance criterion with its
 * outcome.
 */
export function ReviewEvidenceAside({ review }: { review: JobReviewModel }) {
  const { quickAlertItems, reviewHasData, reviewHasResults, reviewStandards } =
    review

  return (
    <>
      <DetailsSection title={t`Antes de aprovar`}>
        <DetailsList>
          <DetailsItem label={t`Leituras`}>
            <CheckValue ok={reviewHasData}>
              {reviewHasData ? t`Registradas` : t`Faltando`}
            </CheckValue>
          </DetailsItem>
          <DetailsItem label={t`Resultados`}>
            <CheckValue ok={reviewHasResults}>
              {reviewHasResults ? t`Calculados` : t`Faltando`}
            </CheckValue>
          </DetailsItem>
          <DetailsItem label={t`Padrões`}>
            <CheckValue ok={reviewStandards.length > 0}>
              {reviewStandards.length > 0
                ? plural(
                    { count: reviewStandards.length },
                    {
                      0: '0 vinculados',
                      one: '# vinculado',
                      other: '# vinculados',
                    },
                  )
                : t`Nenhum`}
            </CheckValue>
          </DetailsItem>
        </DetailsList>
      </DetailsSection>

      <DetailsSection title={t`Critérios de aceitação`}>
        {quickAlertItems.length > 0 ? (
          <ul className="flex flex-col divide-y rounded-xl border bg-card shadow-xs/5 not-dark:bg-clip-padding">
            {quickAlertItems.map((item) => (
              <li
                key={item.key}
                className="flex min-w-0 items-start justify-between gap-3 px-3.5 py-3"
              >
                <p className="min-w-0 text-pretty text-sm leading-snug">
                  {item.message}
                </p>
                {renderAcceptanceBadge(item.status)}
              </li>
            ))}
          </ul>
        ) : (
          <p className="px-0.5 text-pretty text-muted-foreground text-sm">
            <Trans>O método não define critérios de aceitação.</Trans>
          </p>
        )}
      </DetailsSection>
    </>
  )
}
