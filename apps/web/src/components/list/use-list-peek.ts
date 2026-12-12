import { useState, type KeyboardEvent } from 'react'
import { parseAsString, useQueryState } from 'nuqs'

import type { DataTableRowProps } from '@calibra-facil/ui/data-table'
import { useListNavigation } from '@calibra-facil/ui/split-view'
import { useSingleKeyShortcuts } from '@/app/shell/shell-preferences'

import { PEEK_PARAM, peekIdFrom } from './peek-search'

/** The page's URL state without the peek: the list's own filters, search and page. */
function listStateOf(search: string): string {
  const params = new URLSearchParams(search)
  params.delete(PEEK_PARAM)
  params.sort()
  return `${window.location.pathname}?${params.toString()}`
}

export type ListPeekOptions<TRow> = {
  /** The rows on screen, in display order. */
  rows: ReadonlyArray<TRow>
  /** The row's route id: what `?peek=` carries and the record page is keyed by. */
  getId: (row: TRow) => string
  /** Accessible name of the list ("Calibrações"). */
  label: string
  /** Enter on a row, or "Abrir" in the peek: go to the record page. */
  onOpenRecord: (id: string) => void
  /** Warm the record's detail query (hover or focus on a row). */
  prefetch?: (id: string) => void
}

export type ListPeek<TRow = unknown> = {
  /** The previewed record (`?peek=`), or null. */
  peekId: string | null
  /**
   * The record the drawer shows: the peeked one, or the last one while the
   * drawer animates out (so it never empties as it closes).
   */
  shownId: string | null
  openPeek: (id: string) => void
  closePeek: () => void
  /** The `ref` of the element that wraps the table (keyboard focus tracking). */
  bindList: (element: HTMLElement | null) => void
  /** `DataTable` `getRowProps`: selection, roving tab stop, J/K/Enter/Space, click to peek. */
  getRowProps: (row: TRow) => DataTableRowProps
  /** The `Peek` drawer's control props. */
  peekProps: {
    open: boolean
    onOpenChange: (open: boolean) => void
    onNavigate: (direction: 1 | -1) => void
    onOpenRecord: () => void
    returnFocus: () => HTMLElement | null
  }
}

/**
 * List → peek → page (spec §1.10, §2.1): a click or Space on a row opens the
 * record's peek, Enter (or "Abrir" in the peek) opens its page, J/K move the
 * selection (and the peek with it, while open). The previewed record lives in
 * `?peek=<id>`: opening it pushes one history entry, so Back closes it, and the
 * link is shareable. Moving to another row (J/K or a click) replaces that
 * entry instead of piling one up per row, and closing (Esc, ×) pops the entry
 * this list pushed, so no dead Back step is left behind — but only while the
 * rest of the URL is what it was when the peek opened. The list's tabs, search
 * and pager replace the URL without a history entry, so popping after one of
 * them would silently undo it; then closing only drops `?peek=` (replace). A
 * peek that arrived with the URL (a shared link) has no entry of ours: closing
 * it replaces too.
 *
 * J/K also work window-wide (`useListNavigation` `global`) unless the user
 * turned single-key shortcuts off (WCAG 2.1.4); the keys on a focused row or
 * on the open peek are scoped to that element and stay on.
 */
export function useListPeek<TRow>({
  rows,
  getId,
  label,
  onOpenRecord,
  prefetch,
}: ListPeekOptions<TRow>): ListPeek<TRow> {
  const singleKeyShortcuts = useSingleKeyShortcuts()
  const [rawPeek, setPeekParam] = useQueryState(PEEK_PARAM, parseAsString)
  const peekId = peekIdFrom(rawPeek) ?? null
  const [cursor, setCursor] = useState<string | null>(null)
  const [lastPeekId, setLastPeekId] = useState(peekId)
  if (peekId !== null && peekId !== lastPeekId) setLastPeekId(peekId)
  // Whether the open peek's history entry is one this list pushed (and may
  // pop). Forgotten once the peek is gone, whoever closed it (Back included).
  // Holds the list's URL state (without the peek) at the moment this list
  // pushed the entry, so closing can tell whether popping would undo a change.
  const [pushedEntry, setPushedEntry] = useState<string | null>(null)
  if (peekId === null && pushedEntry !== null) setPushedEntry(null)
  // The rendered rows by id, for focus to return to on close. A stable Map
  // (never replaced), written only from ref callbacks.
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
      // Already open: the drawer moves to the row, in the same entry.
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
      // The open peek follows the selection.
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
      // The selected look (the card with the selection tint, the 2 px bar on
      // the first cell, composed with the focus ring) is keyed on this
      // attribute in the table stylesheet (packages/ui tables.css).
      'aria-current': selected ? 'true' : undefined,
      onClick: () => openPeek(id),
      onKeyDown: (event: KeyboardEvent<HTMLTableRowElement>) => {
        // A link or button inside the row keeps its own Enter and Space.
        if (
          event.target !== event.currentTarget &&
          (event.key === 'Enter' || event.key === ' ')
        )
          return
        navigation.listProps.onKeyDown?.(event)
      },
      onMouseEnter: prefetch ? () => prefetch(id) : undefined,
      // The focused row is the selection J/K move from.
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
