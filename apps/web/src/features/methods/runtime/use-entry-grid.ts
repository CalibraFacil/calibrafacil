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

const CELL_SELECTOR = '[data-entry-cell]'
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

type EntryGridPointWindow = {
  start: number
  visibleCount: number
  total: number
  reveal: (index: number) => void
}

type EntryGridHiddenRows = {
  rows: ReadonlyArray<number>
  reveal: () => void
}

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

export function useEntryGrid({
  fieldKey,
  onActivePoint,
  onEscape,
  pointWindow,
  hiddenRows,
}: {
  fieldKey: string
  onActivePoint: (point: BenchActivePoint) => void
  onEscape?: (input: HTMLInputElement) => boolean
  pointWindow?: EntryGridPointWindow | null
  hiddenRows?: EntryGridHiddenRows | null
}) {
  const editingRef = useRef<HTMLElement | null>(null)
  const pointerRef = useRef(false)
  const activePointRef = useRef<number | null>(null)
  const goalColRef = useRef<number | null>(null)
  const verticalMoveRef = useRef(false)

  const onRootFocus = (event: FocusEvent<HTMLElement>) => {
    const target = event.target
    if (!event.currentTarget.contains(target)) return
    const host = target.closest('[data-entry-point]')
    const rowIndex = Number(host?.getAttribute('data-entry-point'))
    if (!host || !Number.isInteger(rowIndex)) return
    if (rowIndex === activePointRef.current) return
    activePointRef.current = rowIndex
    onActivePoint({ fieldKey, rowIndex })
  }

  const onRootBlur = (event: FocusEvent<HTMLElement>) => {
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

  const findTarget = (
    table: HTMLElement,
    from: EntryGridPosition,
    move: EntryGridMove,
    goal: number,
  ): EntryGridPosition | null => {
    let target = findEntryGridTarget(collectCells(table), from, move, goal)
    if (!target && pointWindow) {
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
      if (vertical && target.row < from.row && move === 'enterDown') {
        goalColRef.current = target.col
      }
      return
    }
    if ((move === 'enterDown' || move === 'enterUp') && origin.isConnected) {
      origin.blur()
      origin.focus()
    }
  }

  const tabAcrossWindow = (
    table: HTMLElement,
    cell: Element,
    target: HTMLElement,
    back: boolean,
  ): boolean => {
    if (!pointWindow) return false
    const from = readPosition(cell)
    if (!from) return false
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
        } catch {}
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
    rootProps: { onFocus: onRootFocus, onBlur: onRootBlur },
    tableProps: {
      onKeyDown: onTableKeyDown,
      onFocus: onTableFocus,
      onPointerDown: onTablePointerDown,
    },
  }
}
