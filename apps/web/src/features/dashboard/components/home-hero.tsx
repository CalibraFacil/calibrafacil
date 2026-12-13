import type { ReactNode } from 'react'
import { ChevronRightIcon, InfoIcon } from 'lucide-react'
import { t } from '@lingui/core/macro'
import { Button } from '@calibra-facil/ui/button'
import { buttonVariants } from '@calibra-facil/ui/button-variants'
import { Card } from '@calibra-facil/ui/card'
import { Skeleton } from '@calibra-facil/ui/skeleton'
import { STATUS_TONE } from '@calibra-facil/ui/status-tone'
import {
  Tooltip,
  TooltipPopup,
  TooltipTrigger,
} from '@calibra-facil/ui/tooltip'
import { cn } from '@calibra-facil/ui/utils'

import { navViewHref } from '@/app/router/route-meta'
import { NavAnchor } from '@/app/shell/nav-anchor'
import type { HomeLink, HomeQueueLink } from '@/features/dashboard/home-model'

export type HeroFigure = {
  id: string
  label: string
  value: ReactNode
  link?: HomeLink
  tone?: 'critical' | 'warning'
  /** One muted fact under the value, only one the data really has. */
  caption?: ReactNode
}

/** One part of the open work, for the composition bar under the strip. */
export type HeroSegment = {
  id: string
  label: string
  count: number
  /** The bar colour (`bg-*`); the legend repeats it as a dot. */
  className: string
  tone?: 'critical'
}

/**
 * The one number the role opens on (spec §2.4: "Na sua bancada: 6") and the
 * figures it is made of, as one KPI strip: equal cells divided by hairline
 * rules (never boxed), each a muted label, the value and at most one caption
 * the data has (no invented deltas or targets). Optionally the open work by
 * state as one bar with its legend, and a footer naming the basis of the
 * numbers and the doorway to the list behind them.
 */
export function HomeHero({
  label,
  labelHint,
  value,
  loading,
  figures,
  aside,
  composition,
  basis,
  doorway,
}: {
  label: string
  /** What the number does and does not say, behind an info button. */
  labelHint?: string
  value: ReactNode
  loading: boolean
  figures: readonly HeroFigure[]
  /** A short line under the main number (what is late, what is next). */
  aside?: ReactNode
  /** The open work by state (one bar); hidden when everything is zero. */
  composition?: readonly HeroSegment[]
  /** "Base: 19 calibrações abertas". */
  basis?: ReactNode
  /** The list behind the numbers ("Abrir quadro"). */
  doorway?: { href: string; label: string }
}) {
  const compositionTotal =
    composition?.reduce((sum, segment) => sum + segment.count, 0) ?? 0
  return (
    <Card className="gap-0 overflow-hidden py-0">
      {/* Below `lg` the cells wrap in a grid with no rules (spacing only);
          from `lg` they are one row of equal cells, a hairline before each. */}
      <dl className="grid grid-cols-2 py-1 sm:grid-cols-3 lg:flex lg:py-0">
        <div className="col-span-full flex min-w-0 flex-col px-5 pt-3 pb-2 lg:flex-1 lg:py-4">
          <dt className="flex min-h-5 items-center gap-1 text-[0.8125rem] text-muted-foreground">
            {label}
            {labelHint ? (
              <Tooltip>
                <TooltipTrigger
                  render={
                    <Button
                      variant="ghost"
                      size="icon-xs"
                      aria-label={t`Sobre este número: ${labelHint}`}
                      className="text-muted-foreground"
                    />
                  }
                >
                  <InfoIcon aria-hidden />
                </TooltipTrigger>
                <TooltipPopup className="max-w-72">{labelHint}</TooltipPopup>
              </Tooltip>
            ) : null}
          </dt>
          <dd className="mt-auto">
            {loading ? (
              <Skeleton className="mt-1.5 h-8 w-14" />
            ) : (
              <span className="mt-0.5 block font-semibold text-[1.75rem] leading-9 tracking-tight tabular-nums">
                {value}
              </span>
            )}
            {aside && !loading ? (
              <span className="mt-0.5 block text-xs">{aside}</span>
            ) : null}
          </dd>
        </div>
        {figures.map((figure) => (
          <HeroFigureItem key={figure.id} figure={figure} loading={loading} />
        ))}
      </dl>
      {composition && !loading && compositionTotal > 0 ? (
        <div className="flex flex-col gap-2 border-t px-5 py-3">
          <div
            className="flex h-1.5 w-full gap-0.5 overflow-hidden rounded-full bg-muted"
            aria-hidden="true"
          >
            {composition
              .filter((segment) => segment.count > 0)
              .map((segment) => (
                <span
                  key={segment.id}
                  className={cn('h-full', segment.className)}
                  style={{
                    flexBasis: `${(segment.count / compositionTotal) * 100}%`,
                  }}
                />
              ))}
          </div>
          <ul
            aria-label={t`Em aberto por etapa`}
            className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground"
          >
            {composition.map((segment) => (
              <li key={segment.id} className="flex items-center gap-1.5">
                <span
                  aria-hidden
                  className={cn('size-2 rounded-full', segment.className)}
                />
                <span
                  className={cn(
                    segment.tone &&
                      segment.count > 0 &&
                      STATUS_TONE[segment.tone].text,
                  )}
                >
                  {segment.label}
                </span>
                <span
                  className={cn(
                    'font-medium tabular-nums',
                    segment.count > 0 ? 'text-foreground' : undefined,
                  )}
                >
                  {segment.count}
                </span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
      {(basis || doorway) && !loading ? (
        <div className="flex min-h-10 items-center gap-3 border-t px-5 py-1">
          {basis ? (
            <p className="min-w-0 truncate text-xs text-muted-foreground">
              {basis}
            </p>
          ) : null}
          {doorway ? (
            <NavAnchor
              href={doorway.href}
              className={cn(
                buttonVariants({ variant: 'ghost', size: 'sm' }),
                'ms-auto -me-2 text-muted-foreground hover:text-foreground',
              )}
            >
              {doorway.label}
              <ChevronRightIcon aria-hidden />
            </NavAnchor>
          ) : null}
        </div>
      ) : null}
    </Card>
  )
}

function HeroFigureItem({
  figure,
  loading,
}: {
  figure: HeroFigure
  loading: boolean
}) {
  const value = loading ? (
    <Skeleton className="mt-1.5 h-8 w-10" />
  ) : (
    <span
      className={cn(
        'mt-0.5 block font-semibold text-[1.75rem] leading-9 tracking-tight tabular-nums',
        figure.tone && STATUS_TONE[figure.tone].text,
      )}
    >
      {figure.value}
    </span>
  )
  return (
    <div className="flex min-w-0 flex-col px-5 py-2 lg:flex-1 lg:border-l lg:py-4">
      <dt className="text-balance text-[0.8125rem] text-muted-foreground leading-5">
        {figure.label}
      </dt>
      <dd className="mt-auto">
        {figure.link && !loading ? (
          <NavAnchor
            href={navViewHref(figure.link)}
            className="inline-block rounded-sm outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring"
          >
            {value}
          </NavAnchor>
        ) : (
          value
        )}
        {figure.caption && !loading ? (
          <span className="mt-0.5 block truncate text-xs text-muted-foreground">
            {figure.caption}
          </span>
        ) : null}
      </dd>
    </div>
  )
}

/**
 * Queues that are decisions or signals of their own module (NC dispositions,
 * CAPA, competences...): one line each with its count, opening the queue.
 */
export function HomeQueueLinks({
  title,
  queues,
  countOf,
}: {
  title: string
  queues: readonly HomeQueueLink[]
  countOf: (queue: HomeQueueLink) => number | undefined
}) {
  if (queues.length === 0) return null
  const headingId = 'home-queue-links'
  return (
    <section aria-labelledby={headingId} className="flex flex-col gap-2">
      <h2
        id={headingId}
        className="flex min-h-8 items-center text-sm font-semibold"
      >
        {title}
      </h2>
      <Card size="sm" className="overflow-hidden">
        <ul className="divide-y">
          {queues.map((queue) => {
            const count = countOf(queue)
            const tone =
              queue.urgency && count && count > 0 ? queue.urgency : undefined
            return (
              <li key={queue.id}>
                <NavAnchor
                  href={navViewHref(queue.link)}
                  className="flex min-h-11 items-center gap-3 px-4 py-2 text-sm outline-none transition-colors hover:bg-accent/50 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
                >
                  <span className="min-w-0 flex-1 truncate">{queue.label}</span>
                  {count !== undefined ? (
                    <span
                      className={cn(
                        'tabular-nums',
                        tone
                          ? cn('font-medium', STATUS_TONE[tone].text)
                          : 'text-muted-foreground',
                      )}
                    >
                      {count}
                    </span>
                  ) : null}
                  <ChevronRightIcon
                    aria-hidden
                    className="size-4 shrink-0 text-muted-foreground"
                  />
                </NavAnchor>
              </li>
            )
          })}
        </ul>
      </Card>
    </section>
  )
}
