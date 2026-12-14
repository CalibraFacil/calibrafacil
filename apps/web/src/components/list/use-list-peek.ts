import { useState, type KeyboardEvent } from 'react'
import { parseAsString, useQueryState } from 'nuqs'

import type { DataTableRowProps } from '@calibra-facil/ui/data-table'
import { useListNavigation } from '@calibra-facil/ui/split-view'
import { useSingleKeyShortcuts } from '@/app/shell/shell-preferences'

import { matchesListShortcut } from './list-shortcuts'
import { PEEK_PARAM, peekIdFrom } from './peek-search'

function listStateOf(search: string): string {
  const params = new URLSearchParams(search)
  params.delete(PEEK_PARAM)
  params.sort()
  return `${window.location.pathname}?${params.toString()}`
}

export type ListPeekOptions<TRow> = {
  rows: ReadonlyArray<TRow>
  getId: (row: TRow) => string
  label: string
  onOpenRecord: (id: string) => void
  prefetch?: (id: string) => void
  onToggleSelect?: (id: string) => void
}

export type ListPeek<TRow = unknown> = {
  peekId: string | null
  shownId: string | null
  openPeek: (id: string) => void
  closePeek: () => void
  bindList: (element: HTMLElement | null) => void
  getRowProps: (row: TRow) => DataTableRowProps
  peekProps: {
    open: boolean
    onOpenChange: (open: boolean) => void
    onNavigate: (direction: 1 | -1) => void
    onOpenRecord: () => void
    returnFocus: () => HTMLElement | null
  }
}

export function useListPeek<TRow>({
  rows,
  getId,
  label,
  onOpenRecord,
  prefetch,
  onToggleSelect,
}: ListPeekOptions<TRow>): ListPeek<TRow> {
  const singleKeyShortcuts = useSingleKeyShortcuts()
  const [rawPeek, setPeekParam] = useQueryState(PEEK_PARAM, parseAsString)
  const peekId = peekIdFrom(rawPeek) ?? null
  const [cursor, setCursor] = useState<string | null>(null)
  const [lastPeekId, setLastPeekId] = useState(peekId)
  if (peekId !== null && peekId !== lastPeekId) setLastPeekId(peekId)
  const [pushedEntry, setPushedEntry] = useState<string | null>(null)
  if (peekId === null && pushedEntry !== null) setPushedEntry(null)
  const [rowElements] = useState(() => new Map<string, HTMLElement>())
  const ids = rows.map(getId)
  const selectedId = peekId ?? cursor

  const openPeek = (id: string) => {
    setCursor(id)
    prefetch?.(id)
    if (id === peekId) return
    if (peekId === null) {
      setPushedEntry(listStateOf(window.location.search))
      void setPeekParam(id, { history: 'push' })
    } else {
      void setPeekParam(id, { history: 'replace' })
    }
  }
  const closePeek = () => {
    const unchanged =
      pushedEntry !== null &&
      pushedEntry === listStateOf(window.location.search)
    setPushedEntry(null)
    if (unchanged) {
      window.history.back()
      return
    }
    void setPeekParam(null, { history: 'replace' })
  }

  const navigation = useListNavigation({
    ids,
    selectedId,
    onSelect: (id) => {
      setCursor(id)
      if (peekId !== null) {
        prefetch?.(id)
        void setPeekParam(id, { history: 'replace' })
      }
    },
    onActivate: onOpenRecord,
    onPeek: (id) => {
      if (id === peekId) closePeek()
      else openPeek(id)
    },
    label,
    global: singleKeyShortcuts,
  })

  const getRowProps = (row: TRow): DataTableRowProps => {
    const id = getId(row)
    const item = navigation.getItemProps(id)
    const selected = id === selectedId
    return {
      ref: (element: HTMLTableRowElement | null) => {
        item.ref(element)
        if (element) rowElements.set(id, element)
        else rowElements.delete(id)
      },
      id: item.id,
      tabIndex: item.tabIndex,
      'aria-current': selected ? 'true' : undefined,
      onClick: () => openPeek(id),
      onKeyDown: (event: KeyboardEvent<HTMLTableRowElement>) => {
        if (
          onToggleSelect &&
          event.target === event.currentTarget &&
          matchesListShortcut(event, 'select')
        ) {
          event.preventDefault()
          onToggleSelect(id)
          return
        }
        if (
          event.target !== event.currentTarget &&
          (event.key === 'Enter' || event.key === ' ')
        )
          return
        navigation.listProps.onKeyDown?.(event)
      },
      onMouseEnter: prefetch ? () => prefetch(id) : undefined,
      onFocus: () => {
        if (peekId === null && id !== cursor) setCursor(id)
        prefetch?.(id)
      },
    }
  }

  return {
    peekId,
    shownId: peekId ?? lastPeekId,
    openPeek,
    closePeek,
    bindList: navigation.listProps.ref,
    getRowProps,
    peekProps: {
      open: peekId !== null,
      onOpenChange: (open) => {
        if (!open) closePeek()
      },
      onNavigate: (direction) => navigation.move(direction),
      onOpenRecord: () => {
        if (peekId !== null) onOpenRecord(peekId)
      },
      returnFocus: () =>
        selectedId === null ? null : (rowElements.get(selectedId) ?? null),
    },
  }
}
