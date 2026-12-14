import { Link } from '@tanstack/react-router'
import { useQuery } from '@tanstack/react-query'
import { plural, t } from '@lingui/core/macro'
import { Card } from '@calibra-facil/ui/card'
import {
  ProgressRing,
  progressRingFraction,
} from '@calibra-facil/ui/progress-ring'
import { Skeleton } from '@calibra-facil/ui/skeleton'
import { StatusBadge } from '@calibra-facil/ui/status-badge'

import {
  healthGlyph,
  progressText,
  requestHealth,
  sinceText,
} from '@/features/dashboard/home-insights'
import { requestProgressQueryOptions } from '@/features/dashboard/home-queries'

export function RequestProgressSection({
  organizationId,
  enabled,
}: {
  organizationId: string
  enabled: boolean
}) {
  const result = useQuery({
    ...requestProgressQueryOptions(organizationId),
    enabled,
  })
  const headingId = 'home-request-progress'
  const data = result.data
  const title = t`Solicitações em andamento`

  if (data && data.requests.length === 0) {
    return (
      <section aria-labelledby={headingId}>
        <p className="flex min-h-8 items-center text-sm text-muted-foreground">
          <span>
            <span id={headingId}>{title}</span>:{' '}
            {t`nenhuma solicitação com calibrações em aberto.`}
          </span>
        </p>
      </section>
    )
  }

  const hidden = data ? data.total - data.requests.length : 0
  return (
    <section aria-labelledby={headingId} className="flex flex-col gap-2">
      <h2
        id={headingId}
        className="flex min-h-8 items-center text-sm font-semibold"
      >
        {title}
      </h2>
      {result.isError && !data ? (
        <p className="text-sm text-muted-foreground">
          {t`Não foi possível carregar esta fila agora.`}
        </p>
      ) : !data ? (
        <Card size="sm" aria-busy="true" className="overflow-hidden">
          <ul className="divide-y">
            {[0, 1].map((key) => (
              <li
                key={key}
                className="flex min-h-14 items-center gap-3 px-4 py-2.5"
              >
                <Skeleton className="size-5 rounded-full" />
                <div className="flex-1 space-y-1.5">
                  <Skeleton className="h-4 w-2/3" />
                  <Skeleton className="h-3 w-1/2" />
                </div>
              </li>
            ))}
          </ul>
        </Card>
      ) : (
        <Card size="sm" className="overflow-hidden">
          <ul className="divide-y">
            {data.requests.map((request) => {
              const health = requestHealth(request, data.today)
              const sinceValue = sinceText(request.lastActivityAt)
              const since = sinceValue ? t`movimentada ${sinceValue}` : null
              const progress = progressText(request.done, request.total)
              const requestId = request.id
              const inReview = request.inReview
              const facts = [
                t`Solicitação #${requestId}`,
                inReview > 0
                  ? plural(inReview, {
                      0: '0 em revisão',
                      one: '# em revisão',
                      other: '# em revisão',
                    })
                  : null,
              ]
                .filter(Boolean)
                .join(' · ')
              return (
                <li key={request.id}>
                  <Link
                    to="/dashboard/requests/$id"
                    params={{ id: String(request.id) }}
                    preload="intent"
                    className="grid min-h-14 grid-cols-[auto_minmax(0,1fr)] items-center gap-x-3 gap-y-1.5 px-4 py-2.5 outline-none sm:grid-cols-[auto_minmax(0,1fr)_auto] transition-colors hover:bg-accent/50 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
                  >
                    <span className="flex w-16 shrink-0 items-center gap-1.5">
                      <ProgressRing
                        value={progressRingFraction(
                          request.done,
                          request.total,
                        )}
                        size={18}
                        tone={
                          health.tone === 'neutral' ? 'primary' : health.tone
                        }
                      />
                      <span className="text-xs tabular-nums text-muted-foreground">
                        {progress}
                      </span>
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-medium">
                        {request.customerName}
                      </span>
                      <span className="mt-0.5 block truncate text-xs text-muted-foreground">
                        {facts}
                      </span>
                    </span>
                    <span className="col-span-2 flex min-w-0 items-center gap-2 ps-[4.75rem] sm:col-span-1 sm:flex-col sm:items-end sm:gap-0.5 sm:ps-0">
                      <StatusBadge
                        tone={health.tone}
                        glyph={healthGlyph(health.tone)}
                        description={t`Calculado pelos prazos: atrasada quando uma calibração passou do prazo ou o prazo do cliente passou; em risco quando o prazo mais próximo é em até 2 dias.`}
                      >
                        {health.label}
                      </StatusBadge>
                      <span className="min-w-0 truncate text-xs text-muted-foreground sm:max-w-64 sm:text-end lg:max-w-80">
                        {since ? `${health.reason} · ${since}` : health.reason}
                      </span>
                    </span>
                  </Link>
                </li>
              )
            })}
          </ul>
          {hidden > 0 ? (
            <p className="border-t px-4 py-2 text-xs text-muted-foreground">
              {plural(hidden, {
                0: 'Mais 0 solicitações em andamento.',
                one: 'Mais # solicitação em andamento.',
                other: 'Mais # solicitações em andamento.',
              })}
            </p>
          ) : null}
        </Card>
      )}
    </section>
  )
}
