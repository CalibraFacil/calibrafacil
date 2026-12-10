import { isValidElement, type ReactNode } from 'react'
import { HugeiconsIcon, type IconSvgElement } from '@hugeicons/react'
import { ArrowRight01Icon } from '@hugeicons/core-free-icons'

import { Skeleton } from '@calibra-facil/ui/skeleton'
import { cn } from '@calibra-facil/ui/utils'

/**
 * The phone layout of a list: a card of stacked rows, one whole-row link each.
 * Lists render it below `md` (`md:hidden`) next to their `DataTable`
 * (`hidden md:block`), so a phone reads a title, a subtitle and two or three
 * facts per row instead of scrolling a six-column table sideways.
 */
export function StackedRows({
  label,
  className,
  children,
}: {
  /** Accessible name of the list ("Clientes"). */
  label: string
  className?: string
  children: ReactNode
}) {
  return (
    <ul
      aria-label={label}
      data-slot="stacked-rows"
      className={cn(
        'divide-y overflow-hidden rounded-xl border bg-card shadow-xs/5',
        className,
      )}
    >
      {children}
    </ul>
  )
}

type RowLinkProps = { className: string; children: ReactNode }

/**
 * A stable key for each fact, so a row whose facts change or reorder keeps the
 * right DOM node: the text of a string or number, a React element's own `key`,
 * else its position. A repeated fact gets its n-th occurrence appended.
 */
function factKeys(facts: ReadonlyArray<ReactNode>): Array<[string, ReactNode]> {
  const seen = new Map<string, number>()
  return facts.map((fact, position) => {
    const identity =
      typeof fact === 'string' || typeof fact === 'number'
        ? `text:${fact}`
        : isValidElement(fact) && fact.key !== null
          ? `key:${fact.key}`
          : `position:${position}`
    const occurrence = (seen.get(identity) ?? 0) + 1
    seen.set(identity, occurrence)
    return [`${identity}#${occurrence}`, fact]
  })
}

/** What renders nothing: a number, even 0, is a fact; these are not. */
function hasContent(fact: ReactNode): boolean {
  return (
    fact !== null &&
    fact !== undefined &&
    typeof fact !== 'boolean' &&
    fact !== ''
  )
}

export function StackedRow({
  link,
  icon,
  title,
  subtitle,
  badge,
  facts,
}: {
  /**
   * Renders the row's link: `link={(p) => <Link to="…" params={…} {...p} />}`.
   * It receives the row's className and content.
   */
  link: (props: RowLinkProps) => ReactNode
  icon?: IconSvgElement
  title: ReactNode
  subtitle?: ReactNode
  /** Right of the title: a `StatusBadge`. */
  badge?: ReactNode
  /** Small muted facts under the subtitle. Empty ones are skipped; 0 is not empty. */
  facts?: ReadonlyArray<ReactNode>
}) {
  const shownFacts = facts?.filter(hasContent) ?? []
  return (
    <li data-slot="stacked-row">
      {link({
        className:
          'flex items-start gap-3 px-3.5 py-3 outline-none hover:bg-accent/48 focus-visible:bg-accent focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset',
        children: (
          <>
            {icon ? (
              <span className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-lg bg-muted text-muted-foreground">
                <HugeiconsIcon icon={icon} aria-hidden className="size-4.5" />
              </span>
            ) : null}
            <span className="flex min-w-0 flex-1 flex-col gap-0.5">
              <span className="flex min-w-0 items-start justify-between gap-2">
                <span className="min-w-0 font-medium text-sm">{title}</span>
                {badge ? <span className="shrink-0">{badge}</span> : null}
              </span>
              {subtitle ? (
                <span className="truncate text-muted-foreground text-sm">
                  {subtitle}
                </span>
              ) : null}
              {shownFacts.length > 0 ? (
                <span className="mt-0.5 flex flex-wrap gap-x-3 gap-y-0.5 text-muted-foreground text-xs tabular-nums">
                  {factKeys(shownFacts).map(([key, fact]) => (
                    <span key={key}>{fact}</span>
                  ))}
                </span>
              ) : null}
            </span>
            <HugeiconsIcon
              icon={ArrowRight01Icon}
              aria-hidden
              className="mt-2 size-4 shrink-0 text-muted-foreground/60"
            />
          </>
        ),
      })}
    </li>
  )
}

/** Placeholder rows while a phone list loads. */
export function StackedRowsSkeleton({
  rows = 4,
  label = 'Carregando',
}: {
  rows?: number
  /** Accessible name of the loading list ("Carregando clientes"). */
  label?: string
}) {
  return (
    <div
      role="status"
      aria-busy="true"
      aria-label={label}
      className="divide-y overflow-hidden rounded-xl border bg-card"
    >
      {/* Placeholders have no identity and never reorder: a slot name is the key. */}
      {Array.from({ length: rows }, (_row, slot) => `slot-${slot}`).map(
        (key) => (
          <div key={key} className="flex items-start gap-3 px-3.5 py-3">
            <Skeleton className="size-8 rounded-lg" />
            <div className="flex flex-1 flex-col gap-2">
              <Skeleton className="h-4 w-2/3" />
              <Skeleton className="h-3.5 w-1/2" />
            </div>
          </div>
        ),
      )}
    </div>
  )
}
