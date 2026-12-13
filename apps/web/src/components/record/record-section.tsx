import { t } from '@lingui/core/macro'
import { useId, type ReactNode } from 'react'

import { Card } from '@calibra-facil/ui/card'
import { Timeline, type TimelineEvent } from '@calibra-facil/ui/record-timeline'
import { cn } from '@calibra-facil/ui/utils'

/**
 * A flat section of a record's evidence column (direction B, principle 8):
 * a 15 px title, an optional one-line description and an optional action on
 * the right, then the content. No card of its own: sections sit 32 px apart
 * and only tables and framed lists get a frame.
 *
 * Directly under a stage tab, leave `title` out when it would repeat the
 * tab's label (the tab is the heading): the description, if any, leads.
 */
export function RecordSection({
  title,
  description,
  action,
  children,
  className,
}: {
  title?: ReactNode
  description?: ReactNode
  action?: ReactNode
  children: ReactNode
  className?: string
}) {
  const titleId = useId()
  const hasHead = Boolean(title || description || action)
  return (
    <section
      aria-labelledby={title ? titleId : undefined}
      className={cn('flex min-w-0 flex-col gap-3', className)}
      data-slot="record-section"
    >
      {hasHead ? (
        <div className="flex min-w-0 items-end justify-between gap-3">
          <div className="flex min-w-0 flex-col gap-0.5">
            {title ? (
              <h2
                id={titleId}
                className="font-semibold text-[0.9375rem] text-foreground leading-6"
              >
                {title}
              </h2>
            ) : null}
            {description ? (
              <p className="text-pretty text-muted-foreground text-sm">
                {description}
              </p>
            ) : null}
          </div>
          {action ? <div className="shrink-0">{action}</div> : null}
        </div>
      ) : null}
      {children}
    </section>
  )
}

/**
 * A framed list of linked facts (Rastreabilidade: the standards, the
 * environment, the specifications): one card, rows split by hairlines, each
 * row an icon, a title and a muted detail line.
 */
export function RecordItemList({
  label,
  children,
}: {
  /** Accessible name of the list. */
  label: string
  children: ReactNode
}) {
  return (
    <Card
      render={<ul aria-label={label} />}
      className="divide-y px-5 py-0.5"
      data-slot="record-item-list"
    >
      {children}
    </Card>
  )
}

export function RecordItem({
  icon,
  title,
  detail,
  trailing,
}: {
  icon?: ReactNode
  title: ReactNode
  detail?: ReactNode
  trailing?: ReactNode
}) {
  return (
    <li className="relative flex min-w-0 items-start gap-3 py-3.5">
      {icon ? (
        <span
          aria-hidden
          className="mt-0.5 flex size-4 shrink-0 text-muted-foreground [&_svg]:size-4"
        >
          {icon}
        </span>
      ) : null}
      <div className="min-w-0 flex-1 text-sm">
        <div className="min-w-0 break-words font-medium text-foreground">
          {title}
        </div>
        {detail ? (
          <div className="min-w-0 text-pretty break-words text-[0.8125rem] text-muted-foreground">
            {detail}
          </div>
        ) : null}
      </div>
      {trailing ? <div className="shrink-0">{trailing}</div> : null}
    </li>
  )
}

/**
 * The record's history as the LAST section of the evidence column, never a
 * tab: one compact line per event, newest first.
 */
export function RecordActivity({
  label,
  events,
}: {
  /** Accessible name of the event list ("Atividade da calibração"). */
  label: string
  events: ReadonlyArray<TimelineEvent>
}) {
  return (
    <RecordSection title={t`Atividade`}>
      <Timeline label={label} events={events} density="rows" />
    </RecordSection>
  )
}
