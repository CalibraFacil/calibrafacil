import { useState } from 'react'
import { parseAsString, useQueryStates } from 'nuqs'
import type { ReactNode } from 'react'

import type { DataTableGroup } from '@calibra-facil/ui/data-table'
import { LIST_NO_GROUPING } from '@calibra-facil/ui/list-display-options'

export const LIST_DISPLAY_KEYS = ['grouping', 'hide'] as const

export type ListDisplay<TGroup extends string> = {
  group: TGroup | typeof LIST_NO_GROUPING
  setGroup: (value: string) => void
  hidden: ReadonlySet<string>
  setHidden: (hidden: ReadonlySet<string>) => void
  columnVisibility: Record<string, boolean>
  modified: boolean
  reset: () => void
  collapsed: ReadonlySet<string>
  toggleGroup: (id: string) => void
}

export function useListDisplay<TGroup extends string>({
  groupings,
  defaultGroup,
  properties,
}: {
  groupings: readonly TGroup[]
  defaultGroup?: TGroup
  properties: readonly string[]
}): ListDisplay<TGroup> {
  const [params, setParams] = useQueryStates({
    grouping: parseAsString,
    hide: parseAsString,
    page: parseAsString,
  })
  const [collapsed, setCollapsed] = useState<ReadonlySet<string>>(new Set())
  const fallback = defaultGroup ?? LIST_NO_GROUPING
  const requested = params.grouping
  const group: TGroup | typeof LIST_NO_GROUPING =
    requested === LIST_NO_GROUPING
      ? LIST_NO_GROUPING
      : (groupings.find((value) => value === requested) ?? fallback)
  const hidden = new Set(
    (params.hide ?? '').split(',').filter((id) => properties.includes(id)),
  )
  const columnVisibility = Object.fromEntries(
    [...hidden].map((id) => [id, false]),
  )
  return {
    group,
    setGroup: (value) => {
      setCollapsed(new Set())
      void setParams({
        grouping: value === fallback ? null : value,
        page: null,
      })
    },
    hidden,
    setHidden: (next) => {
      const list = properties.filter((id) => next.has(id))
      void setParams({ hide: list.length > 0 ? list.join(',') : null })
    },
    columnVisibility,
    modified: group !== fallback || hidden.size > 0,
    reset: () => {
      setCollapsed(new Set())
      void setParams({ grouping: null, hide: null, page: null })
    },
    collapsed,
    toggleGroup: (id) =>
      setCollapsed((current) => {
        const next = new Set(current)
        if (next.has(id)) next.delete(id)
        else next.add(id)
        return next
      }),
  }
}

export type ListGroupSpec = {
  id: string
  label: ReactNode
  leading?: ReactNode
  count?: ReactNode
}

export function groupRows<TRow>(
  rows: ReadonlyArray<TRow>,
  keyOf: (row: TRow) => string,
  specs: ReadonlyArray<ListGroupSpec>,
): DataTableGroup<TRow>[] {
  const buckets = new Map<string, TRow[]>()
  for (const row of rows) {
    const key = keyOf(row)
    const bucket = buckets.get(key)
    if (bucket) bucket.push(row)
    else buckets.set(key, [row])
  }
  const groups: DataTableGroup<TRow>[] = []
  for (const spec of specs) {
    const members = buckets.get(spec.id)
    if (!members) continue
    buckets.delete(spec.id)
    groups.push({ ...spec, rows: members })
  }
  for (const [id, members] of buckets) {
    groups.push({ id, label: id, rows: members })
  }
  return groups
}

export function visibleRowsOf<TRow>(
  groups: ReadonlyArray<DataTableGroup<TRow>> | undefined,
  rows: ReadonlyArray<TRow>,
  collapsed: ReadonlySet<string>,
): ReadonlyArray<TRow> {
  if (!groups) return rows
  return groups.flatMap((group) => (collapsed.has(group.id) ? [] : group.rows))
}
