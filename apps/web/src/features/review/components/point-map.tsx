import { t } from '@lingui/core/macro'
import { Trans } from '@lingui/react/macro'

import { STATUS_TONE } from '@calibra-facil/ui/status-tone'
import {
  Tooltip,
  TooltipPopup,
  TooltipTrigger,
} from '@calibra-facil/ui/tooltip'
import { cn } from '@calibra-facil/ui/utils'

import type { JobVerdict } from '@/features/jobs/detail-model'

import { buildPointMap, pointMapRows, pointMapSummary } from '../review-model'

/** Above this many points the strip names only the exceptions below it. */
const LISTED_EXCEPTIONS = 6

/**
 * The point map under the verdict (Decisões): one segment per measurement
 * point, coloured by the verdict the record already holds for it, with the
 * summary in words ("5 pontos · 4 conformes · 1 não conforme") and the
 * points that are not plainly conforming named below, so nothing is said by
 * colour alone. The points come from the adjustment summary when the method
 * has one, else from the reading table ("Leituras registradas"); points
 * without a declared tolerance stay neutral, with their recorded error and U,
 * so the reviewer still sees how many points there are and what they hold.
 */
export function PointMap({
  review,
}: {
  review: Parameters<typeof pointMapRows>[0] & {
    verdict: Pick<JobVerdict, 'pointDecisions'>
  }
}) {
  const rows = pointMapRows(review)
  if (rows.length === 0) return null
  const map = buildPointMap(rows, review.verdict.pointDecisions)
  const summary = pointMapSummary(map)
  const exceptions = map.points.filter(
    (point) => point.judged && point.tone !== 'ok',
  )
  const moreExceptions = exceptions.length - LISTED_EXCEPTIONS
  return (
    <section
      aria-labelledby="review-point-map"
      className="flex min-w-0 flex-col gap-2"
    >
      <div className="flex min-w-0 flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <h3
          id="review-point-map"
          className="font-medium text-muted-foreground text-sm"
        >
          <Trans>Pontos de medição</Trans>
        </h3>
        <p className="text-sm tabular-nums">
          {summary.total}
          {summary.parts.map((part) => (
            <span key={part.text}>
              {' · '}
              <span
                className={cn(
                  part.tone === 'neutral'
                    ? 'text-muted-foreground'
                    : cn('font-medium', STATUS_TONE[part.tone].text),
                  part.tone === 'ok' && 'font-normal text-foreground',
                )}
              >
                {part.text}
              </span>
            </span>
          ))}
        </p>
      </div>
      <ol aria-label={t`Veredito por ponto`} className="flex min-w-0 gap-1">
        {map.points.map((point) => (
          <li key={point.key} className="min-w-1 flex-1">
            <Tooltip>
              <TooltipTrigger
                render={
                  <span
                    className={cn(
                      'block h-2 rounded-full',
                      point.judged
                        ? STATUS_TONE[point.tone].dot
                        : STATUS_TONE.neutral.dot,
                    )}
                  />
                }
              />
              <TooltipPopup>{pointText(point)}</TooltipPopup>
            </Tooltip>
            <span className="sr-only">{pointText(point)}</span>
          </li>
        ))}
      </ol>
      {map.judged === 0 ? (
        <p className="text-muted-foreground text-xs">
          <Trans>
            Sem tolerância por ponto: nenhum ponto tem veredito próprio. Se o
            método define critérios de aceitação, eles valem para a calibração
            inteira; o erro e a incerteza de cada ponto estão nos resultados
            calculados.
          </Trans>
        </p>
      ) : null}
      {exceptions.length > 0 ? (
        <ul className="flex flex-col text-sm">
          {exceptions.slice(0, LISTED_EXCEPTIONS).map((point) => (
            <li
              key={point.key}
              className="flex min-h-7 min-w-0 items-center gap-2"
            >
              <span
                aria-hidden
                className={cn(
                  'size-2 shrink-0 rounded-full',
                  STATUS_TONE[point.tone].dot,
                )}
              />
              <span className="min-w-0 truncate tabular-nums">
                {point.label}
              </span>
              <span
                className={cn(
                  'ms-auto shrink-0 font-medium',
                  STATUS_TONE[point.tone].text,
                )}
              >
                {point.verdict}
              </span>
            </li>
          ))}
          {exceptions.length > LISTED_EXCEPTIONS ? (
            <li className="text-muted-foreground text-xs">
              <Trans>E mais {moreExceptions} nas leituras abaixo.</Trans>
            </li>
          ) : null}
        </ul>
      ) : null}
    </section>
  )
}

function pointText(point: {
  label: string
  verdict: string
  detail: string | null
}) {
  return `${point.label}: ${point.verdict}${point.detail ? ` (${point.detail})` : ''}`
}
