import type { ComponentProps, ReactNode } from 'react'
import { useId } from 'react'

import { cn } from '@calibra-facil/ui/utils'

/**
 * A titled block of a record's main column: a card surface with a small
 * heading (and an optional action on the right) over its content. The
 * controlled-record pages (non-conformance, CAPA, competence, proficiency
 * round) stack these instead of nesting cards, so each clause of the record
 * reads as one section.
 */
export function RecordSection({
  title,
  description,
  action,
  className,
  children,
  ...props
}: Omit<ComponentProps<'section'>, 'title'> & {
  title: ReactNode
  description?: ReactNode
  action?: ReactNode
}) {
  const headingId = useId()
  return (
    <section
      aria-labelledby={headingId}
      data-slot="record-section"
      className={cn(
        'flex min-w-0 flex-col gap-3 rounded-xl border bg-card p-4 text-card-foreground shadow-xs/5 not-dark:bg-clip-padding sm:p-5',
        className,
      )}
      {...props}
    >
      <div className="flex min-h-7 flex-wrap items-start justify-between gap-x-3 gap-y-1">
        <div className="min-w-0">
          <h2 id={headingId} className="font-medium text-sm">
            {title}
          </h2>
          {description ? (
            <p className="mt-0.5 text-pretty text-muted-foreground text-xs">
              {description}
            </p>
          ) : null}
        </div>
        {action}
      </div>
      {children}
    </section>
  )
}

/** A labelled free-text value inside a section ("Justificativa", "Causa raiz"). */
export function RecordText({
  label,
  children,
}: {
  label: ReactNode
  children: ReactNode
}) {
  return (
    <div className="flex min-w-0 flex-col gap-1">
      <p className="text-muted-foreground text-xs">{label}</p>
      <div className="whitespace-pre-wrap text-pretty text-sm">{children}</div>
    </div>
  )
}
