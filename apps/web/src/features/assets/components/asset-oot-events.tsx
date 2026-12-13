import { t } from '@lingui/core/macro'
import { Link } from '@tanstack/react-router'
import { TriangleAlertIcon } from 'lucide-react'

import type { CustomerOotEvent } from '@calibra-facil/contracts'
import { ASSET_OOT_EVENT_STATUS } from '@calibra-facil/schemas/machines'
import { formatInstant } from '@calibra-facil/shared/format'
import { Skeleton } from '@calibra-facil/ui/skeleton'
import { StatusBadge } from '@calibra-facil/ui/status-badge'

import { InlineLoadError } from '@/components/record/inline-load-error'
import {
  RecordItem,
  RecordItemList,
  RecordSection,
} from '@/components/record/record-section'
import { jobRouteId } from '@/lib/route-identifiers'

/**
 * The customer's out-of-tolerance events for this instrument. Cloud-only
 * and not retried: loading and failure are their own states, never "none".
 */
export type OotEventsState =
  | { state: 'loading' }
  | { state: 'error'; retry: () => void }
  | { state: 'ready'; events: ReadonlyArray<CustomerOotEvent> }

function detectedOn(date: string) {
  return t`Detectado em ${date}`
}

/**
 * "Fora de tolerância": (hidden while there is none; `AssetDetailPage` says so
 * in one quiet line) the instrument's as-found out-of-tolerance events
 * (each one the calibration that found it, when, and where its impact
 * assessment stands), with the way to the customer's impact review.
 */
export function AssetOotEvents({
  oot,
  customerRouteId,
}: {
  oot: OotEventsState
  customerRouteId: string
}) {
  // Nothing to show is not a section: the page says it in one quiet line.
  if (oot.state === 'ready' && oot.events.length === 0) return null
  return (
    <RecordSection
      title={t`Fora de tolerância`}
      action={
        oot.state === 'ready' && oot.events.length > 0 ? (
          <Link
            to="/dashboard/clients/$id/compliance"
            params={{ id: customerRouteId }}
            className="text-link text-sm hover:underline"
          >
            {t`Avaliação de impacto`}
          </Link>
        ) : null
      }
    >
      {oot.state === 'loading' ? (
        <Skeleton className="h-12 w-full rounded-xl" />
      ) : oot.state === 'error' ? (
        <p>
          <InlineLoadError what={t`os eventos`} onRetry={oot.retry} />
        </p>
      ) : (
        <RecordItemList label={t`Eventos de fora de tolerância`}>
          {oot.events.map((event) => (
            <RecordItem
              key={event.id}
              icon={<TriangleAlertIcon />}
              title={
                <Link
                  to="/dashboard/jobs/$id"
                  params={{ id: jobRouteId({ jobId: event.jobIdentifier }) }}
                  className="font-mono text-[0.8125rem] text-link tabular-nums hover:underline"
                >
                  {event.jobIdentifier}
                </Link>
              }
              detail={
                <span className="tabular-nums">
                  {detectedOn(formatInstant(event.detectedAt, 'date'))}
                </span>
              }
              trailing={
                <StatusBadge tone={ASSET_OOT_EVENT_STATUS.tone(event.status)}>
                  {ASSET_OOT_EVENT_STATUS.label(event.status)}
                </StatusBadge>
              }
            />
          ))}
        </RecordItemList>
      )}
    </RecordSection>
  )
}
