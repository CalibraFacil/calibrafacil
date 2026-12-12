import { Children, type ReactNode } from 'react'
import type { LucideIcon } from 'lucide-react'
import type { SignalTone } from '@calibra-facil/shared/status-vocabulary'

import { SignalTile } from '@calibra-facil/ui/stat-strip'
import { cn } from '@calibra-facil/ui/utils'

/**
 * Shared building blocks of the customer detail tabs (and the customer-group
 * pages), on the shared page patterns: open sections with a heading row,
 * hairline-separated sub-sections, separate tiles for the numbers that matter.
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

// Whole class strings, so Tailwind's scanner sees every one. Container
// queries: the tiles follow the tab's own width, not the viewport.
type MetricColumns = 2 | 3 | 4 | 5 | 6

const METRIC_STEPS: ReadonlyArray<MetricColumns> = [2, 3, 4, 5, 6]

const METRIC_COLUMNS_CLASS: Record<MetricColumns, string> = {
  2: '',
  3: '@md:grid-cols-3',
  4: '@3xl:grid-cols-4',
  5: '@md:grid-cols-3 @4xl:grid-cols-5',
  6: '@md:grid-cols-3 @4xl:grid-cols-6',
}

/**
 * The numbers of a tab as separate stock coss tiles (`SignalTile` cards with
 * a gap), never one bordered strip with inner dividers. `columns` is a
 * maximum: fewer tiles use one column each.
 */
function ClientMetricStrip({
  children,
  columns = 4,
  label,
  className,
}: {
  children: ReactNode
  columns?: MetricColumns
  /** Accessible name of the group of tiles ("Situação do cliente"). */
  label?: string
  className?: string
}) {
  const count = Children.toArray(children).length
  const fitting = METRIC_STEPS.filter(
    (step) => step <= Math.min(columns, Math.max(count, 2)),
  )
  const effective = fitting[fitting.length - 1] ?? 2
  return (
    <div
      role={label ? 'group' : undefined}
      aria-label={label}
      className={cn('@container min-w-0', className)}
    >
      <div
        className={cn(
          'grid grid-cols-2 gap-3 *:min-w-0',
          METRIC_COLUMNS_CLASS[effective],
        )}
      >
        {children}
      </div>
    </div>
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
  icon?: LucideIcon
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
        // Side by side from 1280 px: below it the title stacks, so a table
        // in the section gets the full width (no sideways scroll at 1024).
        layout === 'split' && 'xl:grid-cols-[minmax(0,16rem)_minmax(0,1fr)]',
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

/**
 * Card surface for a row list (`ul.divide-y`) nested in a tab. A table uses
 * `TableFrame` from `@calibra-facil/ui/table-frame` instead.
 */
function ClientRowList({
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
  ClientRowList,
  ClientSection,
}
