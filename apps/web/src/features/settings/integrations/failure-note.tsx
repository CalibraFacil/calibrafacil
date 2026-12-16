import { t } from '@lingui/core/macro'

import type { IntegrationFailure } from '@calibra-facil/contracts/integration-events'
import {
  integrationFailureDetail,
  integrationFailureText,
  integrationProviderMessage,
} from './failure-text'

export function IntegrationFailureNote({
  failure,
  tone = 'critical',
}: {
  failure: IntegrationFailure
  tone?: 'critical' | 'inherit'
}) {
  const detail = integrationFailureDetail(failure)
  const providerMessage = integrationProviderMessage(failure)
  return (
    <div className="mt-1 space-y-1 text-xs">
      <p
        className={
          tone === 'critical' ? 'text-destructive-foreground' : undefined
        }
      >
        {integrationFailureText(failure)}
        {detail ? (
          <span className="ml-1.5 text-muted-foreground tabular-nums">
            ({detail})
          </span>
        ) : null}
      </p>
      {providerMessage ? (
        <figure className="rounded-md bg-muted/50 px-2 py-1.5 ring-1 ring-inset ring-border/60">
          <figcaption className="font-medium text-muted-foreground">
            {t`Resposta do ERP, no texto original:`}
          </figcaption>
          <blockquote className="mt-0.5 break-words whitespace-pre-wrap text-foreground">
            {providerMessage}
          </blockquote>
        </figure>
      ) : null}
    </div>
  )
}
