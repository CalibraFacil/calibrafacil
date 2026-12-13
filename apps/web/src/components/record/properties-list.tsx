import { useId, type ReactNode } from 'react'

import type { SignalTone } from '@calibra-facil/shared/status-vocabulary'
import { STATUS_TONE } from '@calibra-facil/ui/status-tone'
import { t } from '@lingui/core/macro'

import { cn } from '@calibra-facil/ui/utils'

/**
 * A record's properties (direction B, principle 4): the one home of every
 * fact that is not the title, the identity line or the evidence. A 104 px
 * muted label column, the value beside it, 32 px rows, no card and no inner
 * borders. Each fact appears once on the page: what is here is not repeated
 * in the header, the evidence or a relations card.
 */
export function PropertiesList({
  title,
  hideTitle = false,
  children,
  className,
}: {
  title?: string
  /** Keeps the title for assistive tech when the surrounding section already names the list. */
  hideTitle?: boolean
  children: ReactNode
  className?: string
}) {
  const titleId = useId()
  return (
    <section
      aria-labelledby={titleId}
      className={cn('flex min-w-0 flex-col gap-1', className)}
      data-slot="properties-list"
    >
      <h2
        id={titleId}
        className={cn(
          'font-medium text-muted-foreground text-xs',
          hideTitle && 'sr-only',
        )}
      >
        {title ?? t`Propriedades`}
      </h2>
      <dl className="grid min-w-0 grid-cols-[6.5rem_minmax(0,1fr)] gap-x-3 text-sm">
        {children}
      </dl>
    </section>
  )
}

/**
 * One property: label, value, and an optional muted second line ("atrasada
 * há 1 dia", "Motor GUM 0.6.0"). `detailTone` colours that line only for a
 * fact that needs attention (a late deadline). Renders nothing without a
 * value unless `empty` says what is missing.
 */
export function Property({
  label,
  children,
  detail,
  detailTone,
  empty,
}: {
  label: string
  children?: ReactNode
  detail?: ReactNode
  detailTone?: SignalTone
  /** Shown muted when there is no value ("Sem técnico"). */
  empty?: string
}) {
  const hasValue =
    children !== null && children !== undefined && children !== ''
  if (!hasValue && !empty) return null
  return (
    <>
      <dt className="min-h-8 py-1.5 text-muted-foreground">{label}</dt>
      <dd className="min-h-8 min-w-0 break-words py-1.5 text-foreground">
        {hasValue ? (
          children
        ) : (
          <span className="text-muted-foreground">{empty}</span>
        )}
        {detail ? (
          <span
            className={cn(
              'block text-xs',
              detailTone && detailTone !== 'neutral'
                ? STATUS_TONE[detailTone].text
                : 'text-muted-foreground',
            )}
          >
            {detail}
          </span>
        ) : null}
      </dd>
    </>
  )
}
