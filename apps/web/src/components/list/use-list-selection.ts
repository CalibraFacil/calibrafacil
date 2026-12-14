import { useState } from 'react'

import type { DataTableSelection } from '@calibra-facil/ui/data-table'

export type ListSelection<TRow> = {
  selectedIds: ReadonlySet<string>
  selectedRows: ReadonlyArray<TRow>
  count: number
  isSelected: (id: string) => boolean
  toggle: (id: string, options?: { range?: boolean }) => void
  clear: () => void
  keepOnly: (ids: ReadonlyArray<string>) => void
  tableSelection: (rowLabel: (row: TRow) => string) => DataTableSelection<TRow>
}

export function useListSelection<TRow>({
  rows,
  getId,
}: {
  rows: ReadonlyArray<TRow>
  getId: (row: TRow) => string
}): ListSelection<TRow> {
  const [picked, setPicked] = useState<ReadonlySet<string>>(new Set())
  const [anchor, setAnchor] = useState<string | null>(null)
  const ids = rows.map(getId)
  const selectedIds = new Set(ids.filter((id) => picked.has(id)))
  const selectedRows = rows.filter((row) => selectedIds.has(getId(row)))

  const toggle = (id: string, options?: { range?: boolean }) => {
    if (options?.range && anchor !== null && ids.includes(anchor)) {
      const from = ids.indexOf(anchor)
      const to = ids.indexOf(id)
      const [start, end] = from < to ? [from, to] : [to, from]
      const span = ids.slice(start, end + 1)
      setPicked(new Set([...selectedIds, ...span]))
      return
    }
    const next = new Set(selectedIds)
    if (next.has(id)) next.delete(id)
    else next.add(id)
    setPicked(next)
    setAnchor(id)
  }

  const all =
    selectedIds.size === 0
      ? false
      : selectedIds.size === ids.length
        ? true
        : 'indeterminate'

  return {
    selectedIds,
    selectedRows,
    count: selectedIds.size,
    isSelected: (id) => selectedIds.has(id),
    toggle,
    clear: () => {
      setPicked(new Set())
      setAnchor(null)
    },
    keepOnly: (keep) => setPicked(new Set(keep)),
    tableSelection: (rowLabel) => ({
      isSelected: (row) => selectedIds.has(getId(row)),
      onToggle: (row, { range }) => toggle(getId(row), { range }),
      onToggleAll: () => setPicked(all === true ? new Set() : new Set(ids)),
      all,
      rowLabel,
    }),
  }
}
