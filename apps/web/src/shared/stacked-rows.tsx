import { t } from '@lingui/core/macro'
import { isValidElement, type ReactNode } from 'react'
import { ChevronRightIcon, type LucideIcon } from 'lucide-react'

import { Skeleton } from '@calibra-facil/ui/skeleton'
import { cn } from '@calibra-facil/ui/utils'

export function StackedRows({
  label,
  className,
  children,
}: {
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
  icon: Icon,
  title,
  subtitle,
  badge,
  facts,
}: {
  link: (props: RowLinkProps) => ReactNode
  icon?: LucideIcon
  title: ReactNode
  subtitle?: ReactNode
  badge?: ReactNode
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
            {Icon ? (
              <span className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-lg bg-muted text-muted-foreground">
                <Icon aria-hidden className="size-4.5" />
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
            <ChevronRightIcon
              aria-hidden
              className="mt-2 size-4 shrink-0 text-muted-foreground/60"
            />
          </>
        ),
      })}
    </li>
  )
}

export function StackedRowsSkeleton({
  rows = 4,
  label,
}: {
  rows?: number
  label?: string
}) {
  return (
    <div
      role="status"
      aria-busy="true"
      aria-label={label ?? t`Carregando`}
      className="divide-y overflow-hidden rounded-xl border bg-card"
    >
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
