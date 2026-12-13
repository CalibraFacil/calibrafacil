import { t } from '@lingui/core/macro'
import { Trans } from '@lingui/react/macro'

import { navViewHref } from '@/app/router/route-meta'
import { NavAnchor } from '@/app/shell/nav-anchor'
import { useListNavigation } from '@calibra-facil/ui/split-view'
import { Skeleton } from '@calibra-facil/ui/skeleton'
import { StatusBadge } from '@calibra-facil/ui/status-badge'
import { cn } from '@calibra-facil/ui/utils'

import type { ReviewSourceState } from '../queries'
import { daysSinceLabel, type ReviewItem } from '../review-model'

/**
 * The queue (spec §3.4, list 330 px): one listbox over every group of the tab
 * (calibrations: "Em revisão", then "Falha na emissão"), J/K and the arrows
 * move, the selection lives in the URL. Rows are text only (ARIA listbox): the
 * decision is in the panel, never a control in the row. Each group says when
 * its list holds more than its first page, with a link to that list.
 */
export function ReviewQueueList({
  label,
  sources,
  selectedId,
  onSelect,
  keyboard,
  empty,
  now,
}: {
  label: string
  sources: readonly ReviewSourceState[]
  selectedId: string | null
  onSelect: (id: string) => void
  /** Window-wide J/K (off when single-key shortcuts are off). */
  keyboard: boolean
  empty: string
  now: Date
}) {
  const items = sources.flatMap((source) => source.items)
  const ids = items.map((item) => item.id)
  const navigation = useListNavigation({
    ids,
    selectedId,
    onSelect,
    label,
    global: keyboard,
  })
  const loading = sources.some((source) => source.isLoading)
  const failed = sources.find((source) => source.error)

  if (loading && items.length === 0) {
    return (
      <div className="flex flex-col gap-3 p-4" aria-busy="true">
        <Skeleton className="h-16 w-full rounded-lg" />
        <Skeleton className="h-16 w-full rounded-lg" />
        <Skeleton className="h-16 w-full rounded-lg" />
      </div>
    )
  }
  if (failed && items.length === 0) {
    const message = failed.error?.message ?? ''
    return (
      <p className="p-4 text-pretty text-muted-foreground text-sm">
        {t`Não foi possível carregar a fila: ${message}`}
      </p>
    )
  }
  if (items.length === 0) {
    return <p className="p-4 text-muted-foreground text-sm">{empty}</p>
  }

  const shown = sources.filter((source) => source.items.length > 0)
  const overflow = sources.filter(
    (source) =>
      source.total !== undefined && source.total > source.items.length,
  )

  return (
    // `relative`: absolutely placed descendants (screen-reader text) stay
    // inside the scrolling pane instead of stretching the document.
    <div className="relative flex flex-col">
      <div {...navigation.listProps} className="flex flex-col outline-none">
        {shown.map((source) => {
          const headingId = `review-group-${source.sourceId}`
          return (
            <div key={source.sourceId} role="group" aria-labelledby={headingId}>
              <div
                id={headingId}
                className="flex items-center justify-between gap-2 border-b px-4 pt-4 pb-2 text-muted-foreground text-xs"
              >
                <span className="font-medium">{source.group}</span>
                <span className="tabular-nums">
                  {source.total ?? source.items.length}
                </span>
              </div>
              {source.items.map((item) => (
                <QueueRow
                  key={item.id}
                  item={item}
                  selected={item.id === selectedId}
                  now={now}
                  itemProps={navigation.getItemProps(item.id)}
                  className={navigation.itemClassName(item.id === selectedId)}
                />
              ))}
            </div>
          )
        })}
      </div>
      {overflow.length > 0 ? (
        <ul className="flex flex-col gap-1 px-4 py-3 text-muted-foreground text-xs">
          {overflow.map((source) => {
            const group = source.group
            const shownCount = source.items.length
            const total = source.total
            return (
              <li key={source.sourceId}>
                <Trans>
                  {group}: mostrando {shownCount} de {total}.{' '}
                  <NavAnchor
                    href={navViewHref(source.link)}
                    className="text-link underline-offset-2 hover:underline"
                  >
                    Ver na lista
                  </NavAnchor>
                </Trans>
              </li>
            )
          })}
        </ul>
      ) : null}
    </div>
  )
}

function QueueRow({
  item,
  selected,
  now,
  itemProps,
  className,
}: {
  item: ReviewItem
  selected: boolean
  now: Date
  itemProps: ReturnType<ReturnType<typeof useListNavigation>['getItemProps']>
  className: string
}) {
  const failed =
    item.ref.kind === 'job' && item.ref.job.status === 'RENDER_FAILED'
  const age = daysSinceLabel(item.since, now)
  return (
    <div
      {...itemProps}
      className={cn(
        'flex min-w-0 flex-col gap-1 border-b px-4 py-3',
        className,
      )}
      data-review-item={item.id}
    >
      <div className="flex min-w-0 items-center justify-between gap-2">
        <span className="truncate font-mono text-[0.8125rem] text-muted-foreground tabular-nums">
          {item.code}
        </span>
        {failed ? (
          <StatusBadge tone="critical">{item.status.label}</StatusBadge>
        ) : age ? (
          <span className="shrink-0 text-muted-foreground text-xs">
            {item.sinceLabel} {age}
          </span>
        ) : null}
      </div>
      <span
        className={cn(
          'line-clamp-2 text-pretty text-sm',
          selected ? 'font-semibold' : 'font-medium',
        )}
      >
        {item.title}
      </span>
      {item.subtitle ? (
        <span className="truncate text-muted-foreground text-xs">
          {item.subtitle}
        </span>
      ) : null}
    </div>
  )
}
