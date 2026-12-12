import {
  type FocusEvent,
  type KeyboardEvent,
  useCallback,
  useRef,
  useState,
} from 'react'
import { flushSync } from 'react-dom'

import {
  entryGridMoveForKey,
  findEntryGridTarget,
  type EntryGridCell,
  type EntryGridMove,
  type EntryGridPosition,
} from './entry-grid-navigation'

import type { BenchActivePoint } from '@/features/jobs/bench/active-point'

/** A grid cell: `data-entry-row` / `data-entry-col` give its position. */
const CELL_SELECTOR = '[data-entry-cell]'
/** What takes focus in a cell: its value input, else its button. */
const CONTROL_SELECTOR = 'input:not(:disabled), button:not(:disabled)'

function readPosition(cell: Element): EntryGridPosition | null {
  const row = Number(cell.getAttribute('data-entry-row'))
  const col = Number(cell.getAttribute('data-entry-col'))
  return Number.isInteger(row) && Number.isInteger(col) ? { row, col } : null
}

function collectCells(table: HTMLElement): EntryGridCell[] {
  const cells: EntryGridCell[] = []
  for (const element of table.querySelectorAll(CELL_SELECTOR)) {
    const position = readPosition(element)
    if (!position) continue
    cells.push({
      ...position,
      enabled: element.querySelector(CONTROL_SELECTOR) != null,
    })
  }
  return cells
}

function focusCell(
  table: HTMLElement,
  position: EntryGridPosition,
  /** Shift+Tab lands on a cell's last control (a picker), as the browser does. */
  which: 'first' | 'last' = 'first',
): boolean {
  const cell = table.querySelector(
    `[data-entry-row="${position.row}"][data-entry-col="${position.col}"]`,
  )
  const controls = cell?.querySelectorAll<HTMLElement>(CONTROL_SELECTOR)
  const control =
    which === 'first' ? controls?.[0] : controls?.[controls.length - 1]
  if (!control) return false
  control.focus()
  return true
}

function isVerticalMove(move: EntryGridMove) {
  return (
    move === 'up' ||
    move === 'down' ||
    move === 'enterUp' ||
    move === 'enterDown'
  )
}

/**
 * The worksheet grid's point window: the keyboard reveals a point that is off
 * screen before moving onto it.
 */
type EntryGridPointWindow = {
  start: number
  visibleCount: number
  total: number
  /** Moves the window just enough that point `index` is visible. */
  reveal: (index: number) => void
}

/**
 * Quantity rows a view hides (the as-found or as-left readings while the
 * other is shown alone): a vertical move off the edge of what is shown that
 * would land in them shows them again (`reveal`) and goes on there.
 */
type EntryGridHiddenRows = {
  /** Their `data-entry-row` positions (the grid numbers hidden rows too). */
  rows: ReadonlyArray<number>
  reveal: () => void
}

/** The point a move that found nothing on screen should reveal next. */
function pointToReveal(
  window: EntryGridPointWindow,
  probe: number,
  move: EntryGridMove,
): number | null {
  switch (move) {
    case 'right':
    case 'enterDown':
      return probe + 1 < window.total ? probe + 1 : null
    case 'left':
      return probe - 1 >= 0 ? probe - 1 : null
    case 'rowStart':
    case 'gridStart':
      return window.start > 0 ? 0 : null
    case 'rowEnd':
    case 'gridEnd':
      return window.start + window.visibleCount < window.total
        ? window.total - 1
        : null
    default:
      return null
  }
}

/**
 * Measures the width a grid has (a `ResizeObserver` on a callback ref), so it
 * can fit without scrolling sideways. `null` until measured, and always where
 * there is no `ResizeObserver` (jsdom), which keeps the unmeasured layout.
 */
export function useMeasuredWidth(): [
  number | null,
  (node: HTMLElement | null) => void | (() => void),
] {
  const [width, setWidth] = useState<number | null>(null)
  const ref = useCallback((node: HTMLElement | null) => {
    if (!node || typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver((entries) => {
      const next = entries[0]?.contentRect.width
      if (next != null && next > 0) setWidth(Math.floor(next))
    })
    observer.observe(node)
    return () => observer.disconnect()
  }, [])
  return [width, ref]
}

/**
 * The keyboard model of a readings entry grid (tables research §16), layered
 * on a native `<table>` of inputs: every input stays its own tab stop and the
 * table keeps table semantics (no `role="grid"`), so Tab and Shift+Tab move
 * right and left in reading order, screen readers keep row/column headers,
 * and no value path changes (cells commit exactly as before: per keystroke
 * and on blur).
 *
 * - A cell reached by the keyboard is in *navigation* mode: its text is
 *   selected, so typing replaces it, and every arrow moves to the next cell.
 * - Typing, F2 or a click puts it in *edit* mode: left/right (and Home/End)
 *   move the caret; up/down still move between cells.
 * - Enter commits and moves down (Shift+Enter up); from the last row it goes
 *   to the top of the next column. Esc restores the value the cell had when it
 *   took focus (`onEscape`, or a cell that handles it and calls
 *   `preventDefault`) and stops there, so an Esc meant for the edit never
 *   leaves the page.
 * - Calculated and not-applicable cells are disabled, so moves skip them.
 *
 * - Up/down and Enter keep a goal column (as a text editor keeps the goal x):
 *   going down "Leitura 1" stays in "Leitura 1" past a sub-row shaped
 *   differently (`findEntryGridTarget`).
 * - In a windowed worksheet grid, the keyboard reveals off-screen points:
 *   arrows, Home/End, Enter, and Tab/Shift+Tab at the window's edge.
 * - A view that hides rows (`hiddenRows`): a vertical move off the edge of
 *   what is shown, into them, shows them again.
 *
 * The active point (row) is reported through `onActivePoint` whenever the
 * focus lands in another point (the bench's active-point contract).
 */
export function useEntryGrid({
  fieldKey,
  onActivePoint,
  onEscape,
  pointWindow,
  hiddenRows,
}: {
  fieldKey: string
  onActivePoint: (point: BenchActivePoint) => void
  /** Restores a plain input's value from focus time; `true` when it did. */
  onEscape?: (input: HTMLInputElement) => boolean
  pointWindow?: EntryGridPointWindow | null
  hiddenRows?: EntryGridHiddenRows | null
}) {
  const editingRef = useRef<HTMLElement | null>(null)
  const pointerRef = useRef(false)
  const activePointRef = useRef<number | null>(null)
  // The column vertical moves aim for; set by every focus except a vertical
  // move's own, so a detour (the nearest cell of a shorter row) keeps it.
  const goalColRef = useRef<number | null>(null)
  const verticalMoveRef = useRef(false)

  const onRootFocus = (event: FocusEvent<HTMLElement>) => {
    const target = event.target
    // Dialogs and popovers opened from a cell render in a portal; React still
    // bubbles their focus here.
    if (!event.currentTarget.contains(target)) return
    const host = target.closest('[data-entry-point]')
    const rowIndex = Number(host?.getAttribute('data-entry-point'))
    if (!host || !Number.isInteger(rowIndex)) return
    if (rowIndex === activePointRef.current) return
    activePointRef.current = rowIndex
    onActivePoint({ fieldKey, rowIndex })
  }

  const onRootBlur = (event: FocusEvent<HTMLElement>) => {
    // Leaving the table: coming back to the same point reports it again
    // (another table may have been the active one in between).
    const next = event.relatedTarget
    if (next instanceof Node && event.currentTarget.contains(next)) return
    activePointRef.current = null
  }

  const onTablePointerDown = () => {
    pointerRef.current = true
  }

  const onTableFocus = (event: FocusEvent<HTMLElement>) => {
    const target = event.target
    const fromPointer = pointerRef.current
    pointerRef.current = false
    if (!verticalMoveRef.current && event.currentTarget.contains(target)) {
      const cell = target.closest(CELL_SELECTOR)
      const position = cell ? readPosition(cell) : null
      if (position) goalColRef.current = position.col
    }
    if (
      !(target instanceof HTMLInputElement) ||
      !event.currentTarget.contains(target) ||
      !target.closest(CELL_SELECTOR)
    ) {
      editingRef.current = null
      return
    }
    if (fromPointer) {
      editingRef.current = target
      return
    }
    editingRef.current = null
    target.select()
  }

  /** Where `move` goes, revealing off-screen points or hidden rows on the way. */
  const findTarget = (
    table: HTMLElement,
    from: EntryGridPosition,
    move: EntryGridMove,
    goal: number,
  ): EntryGridPosition | null => {
    let target = findEntryGridTarget(collectCells(table), from, move, goal)
    if (!target && pointWindow) {
      // The next point may be off screen: reveal it and look again.
      let probe = from.col
      let guard = pointWindow.total
      while (!target && guard > 0) {
        guard -= 1
        const reveal = pointToReveal(pointWindow, probe, move)
        if (reveal == null) break
        flushSync(() => pointWindow.reveal(reveal))
        probe = reveal
        target = findEntryGridTarget(collectCells(table), from, move, goal)
      }
    }
    if (!target && hiddenRows && hiddenRows.rows.length > 0) {
      if (!isVerticalMove(move)) return null
      // Off the edge of what is shown: would the move land in hidden rows?
      const cells = collectCells(table)
      const cols = [...new Set(cells.map((cell) => cell.col))]
      const withHidden = [
        ...cells,
        ...hiddenRows.rows.flatMap((row) =>
          cols.map((col) => ({ row, col, enabled: true })),
        ),
      ]
      const hidden = findEntryGridTarget(withHidden, from, move, goal)
      if (hidden && hiddenRows.rows.includes(hidden.row)) {
        flushSync(() => hiddenRows.reveal())
        target = findEntryGridTarget(collectCells(table), from, move, goal)
      }
    }
    return target
  }

  const moveFrom = (
    table: HTMLElement,
    from: EntryGridPosition,
    move: EntryGridMove,
    origin: HTMLElement,
  ) => {
    const vertical = isVerticalMove(move)
    const goal = vertical ? (goalColRef.current ?? from.col) : from.col
    const target = findTarget(table, from, move, goal)
    if (target) {
      verticalMoveRef.current = vertical
      try {
        focusCell(table, target)
      } finally {
        verticalMoveRef.current = false
      }
      // Enter from the last row went on to the next column: a new goal.
      if (vertical && target.row < from.row && move === 'enterDown') {
        goalColRef.current = target.col
      }
      return
    }
    if ((move === 'enterDown' || move === 'enterUp') && origin.isConnected) {
      // The last cell: Enter still commits (the cell commits on blur) and
      // stays, back in navigation mode.
      origin.blur()
      origin.focus()
    }
  }

  /**
   * Tab / Shift+Tab at the window's edge: the next (previous) point is off
   * screen, so reveal it, as the arrows do, instead of letting the browser
   * skip to the next quantity's first visible point. From a row's last point
   * Tab goes on to the next row's first point (reading order). `true` when
   * it moved the focus.
   */
  const tabAcrossWindow = (
    table: HTMLElement,
    cell: Element,
    target: HTMLElement,
    back: boolean,
  ): boolean => {
    if (!pointWindow) return false
    const from = readPosition(cell)
    if (!from) return false
    // Tab between an input and its picker stays inside the cell.
    const controls = cell.querySelectorAll<HTMLElement>(CONTROL_SELECTOR)
    const edge = back ? controls[0] : controls[controls.length - 1]
    if (edge !== target) return false
    const first = pointWindow.start
    const last = pointWindow.start + pointWindow.visibleCount - 1
    const total = pointWindow.total

    if (
      back
        ? from.col === first && first > 0
        : from.col === last && last < total - 1
    ) {
      const next = findTarget(table, from, back ? 'left' : 'right', from.col)
      return next ? focusCell(table, next, back ? 'last' : 'first') : false
    }
    if (
      back
        ? from.col === 0 && last < total - 1
        : from.col === total - 1 && first > 0
    ) {
      flushSync(() => pointWindow.reveal(back ? total - 1 : 0))
      const cells = collectCells(table)
      const rows = [...new Set(cells.map((item) => item.row))]
        .filter((row) => (back ? row < from.row : row > from.row))
        .sort((a, b) => (back ? b - a : a - b))
      for (const row of rows) {
        const next = findEntryGridTarget(
          cells,
          { row, col: back ? total : -1 },
          back ? 'left' : 'right',
        )
        if (next) return focusCell(table, next, back ? 'last' : 'first')
      }
    }
    return false
  }

  const onTableKeyDown = (event: KeyboardEvent<HTMLElement>) => {
    pointerRef.current = false
    const target = event.target
    if (!(target instanceof HTMLElement)) return
    if (!event.currentTarget.contains(target) || event.altKey) return
    const cell = target.closest(CELL_SELECTOR)
    if (!cell) return
    const isInput = target instanceof HTMLInputElement
    const editing = editingRef.current === target

    if (event.key === 'Escape') {
      const restored =
        event.defaultPrevented ||
        (target instanceof HTMLInputElement && (onEscape?.(target) ?? false))
      if (restored || editing) {
        event.preventDefault()
        event.stopPropagation()
        editingRef.current = null
        if (target instanceof HTMLInputElement) {
          // After React has written the restored value back.
          queueMicrotask(() => {
            if (document.activeElement === target) target.select()
          })
        }
      }
      return
    }
    if (event.defaultPrevented) return

    if (event.key === 'Tab') {
      if (event.ctrlKey || event.metaKey) return
      if (tabAcrossWindow(event.currentTarget, cell, target, event.shiftKey)) {
        event.preventDefault()
      }
      return
    }

    if (target instanceof HTMLInputElement) {
      if (event.key === 'F2') {
        event.preventDefault()
        editingRef.current = target
        const end = target.value.length
        try {
          target.setSelectionRange(end, end)
        } catch {
          // Inputs without a text selection (date) just enter edit mode.
        }
        return
      }
      const typing =
        !event.ctrlKey &&
        !event.metaKey &&
        (event.key.length === 1 ||
          event.key === 'Backspace' ||
          event.key === 'Delete')
      if (typing) {
        editingRef.current = target
        return
      }
    } else if (
      event.key === 'Enter' ||
      event.key === ' ' ||
      target.getAttribute('aria-expanded') === 'true'
    ) {
      // A button in a cell (the weights composition, a picker) keeps its own
      // Enter and Space.
      return
    }

    const move = entryGridMoveForKey(event, isInput && editing)
    if (!move) return
    const from = readPosition(cell)
    if (!from) return
    event.preventDefault()
    moveFrom(event.currentTarget, from, move, target)
  }

  return {
    /** On the element around the grid or the cards: reports the active point. */
    rootProps: { onFocus: onRootFocus, onBlur: onRootBlur },
    /** On the `<table>`: the keyboard model. */
    tableProps: {
      onKeyDown: onTableKeyDown,
      onFocus: onTableFocus,
      onPointerDown: onTablePointerDown,
    },
  }
}
