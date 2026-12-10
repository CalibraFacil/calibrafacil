import type { ReactNode } from 'react'
import type { IconSvgElement } from '@hugeicons/react'
import type { SignalTone } from '@calibra-facil/shared/status-vocabulary'

import { SignalTile, StatStrip } from '@calibra-facil/ui/stat-strip'
import { cn } from '@calibra-facil/ui/utils'

/**
 * Shared building blocks of the customer detail tabs (and the customer-group
 * pages), on the shared page patterns: open sections with a heading row,
 * hairline-separated sub-sections, a `StatStrip` for the numbers that matter.
 */

/** A titled block of a tab: heading row (title, description, action) above its content. */
function ClientPanel({
  title,
  description,
  action,
  children,
  className,
}: {
  title: string
  description?: string
  /** Accepted for older call sites; the heading carries no icon any more. */
  icon?: ReactNode
  action?: ReactNode
  children: ReactNode
  className?: string
}) {
  return (
    <section className={cn('flex min-w-0 flex-col gap-5', className)}>
      <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
        <div className="min-w-0">
          <h2 className="font-heading font-semibold text-base tracking-tight">
            {title}
          </h2>
          {description ? (
            <p className="mt-0.5 max-w-2xl text-pretty text-muted-foreground text-sm">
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

function ClientPanelBody({
  children,
  className,
}: {
  children: ReactNode
  className?: string
}) {
  return <div className={className}>{children}</div>
}

function ClientMetricStrip({
  children,
  columns = 4,
  className,
}: {
  children: ReactNode
  columns?: 2 | 3 | 4 | 5 | 6
  className?: string
}) {
  return (
    <StatStrip columns={columns} className={className}>
      {children}
    </StatStrip>
  )
}

/** A strip tile. `tone` colours it only when its value needs action. */
function ClientMetric({
  icon,
  label,
  value,
  hint,
  tone = 'neutral',
}: {
  icon?: IconSvgElement
  label: string
  value: string
  hint?: ReactNode
  tone?: SignalTone
}) {
  return (
    <SignalTile
      icon={icon}
      label={label}
      value={value}
      hint={hint}
      tone={tone}
    />
  )
}

/** A labelled sub-section: description on the left, content on the right (lg). */
function ClientSection({
  title,
  description,
  children,
  className,
  layout = 'split',
}: {
  icon?: ReactNode
  title: string
  description?: string
  children: ReactNode
  className?: string
  /** `stacked` for a narrow container (a sheet): title above the content. */
  layout?: 'split' | 'stacked'
}) {
  return (
    <section
      className={cn(
        'grid gap-x-10 gap-y-4 border-border py-8 first:pt-0 not-first:border-t',
        layout === 'split' && 'lg:grid-cols-[minmax(0,16rem)_minmax(0,1fr)]',
        className,
      )}
    >
      <div className="min-w-0">
        <h3 className="font-semibold text-base tracking-tight sm:text-sm">
          {title}
        </h3>
        {description ? (
          <p className="mt-1 text-pretty text-muted-foreground text-sm">
            {description}
          </p>
        ) : null}
      </div>
      <div className="min-w-0">{children}</div>
    </section>
  )
}

/** Card surface for a table or list nested in a tab. */
function TableFrame({
  children,
  className,
}: {
  children: ReactNode
  className?: string
}) {
  return (
    <div
      className={cn(
        'overflow-hidden rounded-xl border bg-card shadow-xs/5',
        className,
      )}
    >
      {children}
    </div>
  )
}

export {
  ClientMetric,
  ClientMetricStrip,
  ClientPanel,
  ClientPanelBody,
  ClientSection,
  TableFrame,
}
