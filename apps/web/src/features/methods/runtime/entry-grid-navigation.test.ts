import { describe, expect, it } from 'vitest'

import {
  entryGridMoveForKey,
  findEntryGridTarget,
  type EntryGridCell,
} from './entry-grid-navigation'

function grid(
  rows: number,
  cols: number,
  disabled: string[] = [],
): EntryGridCell[] {
  const cells: EntryGridCell[] = []
  for (let row = 0; row < rows; row += 1) {
    for (let col = 0; col < cols; col += 1) {
      cells.push({ row, col, enabled: !disabled.includes(`${row}:${col}`) })
    }
  }
  return cells
}

describe('findEntryGridTarget', () => {
  it('moves one cell with the arrows and stays put at the edges', () => {
    const cells = grid(3, 3)
    const at = { row: 1, col: 1 }
    expect(findEntryGridTarget(cells, at, 'up')).toEqual({ row: 0, col: 1 })
    expect(findEntryGridTarget(cells, at, 'down')).toEqual({ row: 2, col: 1 })
    expect(findEntryGridTarget(cells, at, 'left')).toEqual({ row: 1, col: 0 })
    expect(findEntryGridTarget(cells, at, 'right')).toEqual({ row: 1, col: 2 })
    expect(findEntryGridTarget(cells, { row: 0, col: 0 }, 'up')).toBeNull()
    expect(findEntryGridTarget(cells, { row: 0, col: 0 }, 'left')).toBeNull()
    expect(findEntryGridTarget(cells, { row: 2, col: 2 }, 'down')).toBeNull()
    expect(findEntryGridTarget(cells, { row: 2, col: 2 }, 'right')).toBeNull()
  })

  it('skips calculated (disabled) cells in every direction', () => {
    const cells = grid(4, 4, ['1:1', '1:2', '2:1'])
    expect(findEntryGridTarget(cells, { row: 0, col: 1 }, 'down')).toEqual({
      row: 3,
      col: 1,
    })
    expect(findEntryGridTarget(cells, { row: 1, col: 0 }, 'right')).toEqual({
      row: 1,
      col: 3,
    })
    expect(findEntryGridTarget(cells, { row: 1, col: 3 }, 'left')).toEqual({
      row: 1,
      col: 0,
    })
    expect(
      findEntryGridTarget(grid(2, 2, ['1:0']), { row: 0, col: 0 }, 'down'),
    ).toBeNull()
  })

  it('Enter goes down and, from the last row, to the top of the next column', () => {
    const cells = grid(3, 3)
    expect(findEntryGridTarget(cells, { row: 0, col: 0 }, 'enterDown')).toEqual(
      { row: 1, col: 0 },
    )
    expect(findEntryGridTarget(cells, { row: 2, col: 0 }, 'enterDown')).toEqual(
      { row: 0, col: 1 },
    )
    expect(
      findEntryGridTarget(cells, { row: 2, col: 2 }, 'enterDown'),
    ).toBeNull()
    expect(findEntryGridTarget(cells, { row: 1, col: 2 }, 'enterUp')).toEqual({
      row: 0,
      col: 2,
    })
    expect(findEntryGridTarget(cells, { row: 0, col: 2 }, 'enterUp')).toBeNull()
  })

  it('Home/End and Ctrl+Home/End reach the row and grid ends', () => {
    const cells = grid(3, 4, ['0:0', '2:3'])
    const at = { row: 1, col: 2 }
    expect(findEntryGridTarget(cells, at, 'rowStart')).toEqual({
      row: 1,
      col: 0,
    })
    expect(findEntryGridTarget(cells, at, 'rowEnd')).toEqual({ row: 1, col: 3 })
    expect(findEntryGridTarget(cells, at, 'gridStart')).toEqual({
      row: 0,
      col: 1,
    })
    expect(findEntryGridTarget(cells, at, 'gridEnd')).toEqual({
      row: 2,
      col: 2,
    })
  })

  it('a differently shaped row (the "Leituras" sub-row) keeps the goal column', () => {
    const cells: EntryGridCell[] = [
      ...[0, 1, 2].map((col) => ({ row: 0, col, enabled: true })),
      ...[3, 4].map((col) => ({ row: 1, col, enabled: true })),
      ...[0, 1, 2].map((col) => ({ row: 2, col, enabled: true })),
      ...[3, 4].map((col) => ({ row: 3, col, enabled: true })),
      ...[0, 1, 2].map((col) => ({ row: 4, col, enabled: true })),
    ]
    let at = { row: 0, col: 1 }
    for (const row of [2, 4]) {
      const next = findEntryGridTarget(cells, at, 'enterDown')
      expect(next).toEqual({ row, col: 1 })
      if (next) at = next
    }
    expect(findEntryGridTarget(cells, { row: 0, col: 1 }, 'down')).toEqual({
      row: 2,
      col: 1,
    })
    expect(findEntryGridTarget(cells, { row: 1, col: 4 }, 'down')).toEqual({
      row: 3,
      col: 4,
    })
    expect(findEntryGridTarget(cells, { row: 1, col: 3 }, 'up')).toEqual({
      row: 0,
      col: 2,
    })
    expect(findEntryGridTarget(cells, { row: 0, col: 2 }, 'down', 3)).toEqual({
      row: 1,
      col: 3,
    })
    expect(findEntryGridTarget(cells, { row: 1, col: 3 }, 'down', 1)).toEqual({
      row: 2,
      col: 1,
    })
    expect(findEntryGridTarget(cells, { row: 4, col: 1 }, 'down')).toBeNull()
  })

  it('→ from the last cell of a row continues into its sub-row, ← comes back', () => {
    const cells: EntryGridCell[] = [
      ...[0, 1, 2].map((col) => ({ row: 0, col, enabled: true })),
      ...[3, 4].map((col) => ({ row: 1, col, enabled: true })),
      ...[0, 1, 2].map((col) => ({ row: 2, col, enabled: true })),
    ]
    expect(findEntryGridTarget(cells, { row: 0, col: 2 }, 'right')).toEqual({
      row: 1,
      col: 3,
    })
    expect(findEntryGridTarget(cells, { row: 1, col: 3 }, 'left')).toEqual({
      row: 0,
      col: 2,
    })
    expect(findEntryGridTarget(cells, { row: 1, col: 4 }, 'right')).toBeNull()
    expect(findEntryGridTarget(cells, { row: 2, col: 0 }, 'left')).toBeNull()
  })
})

const key = (
  k: string,
  extra: Partial<{
    shiftKey: boolean
    ctrlKey: boolean
    metaKey: boolean
  }> = {},
) => ({ key: k, shiftKey: false, ctrlKey: false, metaKey: false, ...extra })

describe('entryGridMoveForKey', () => {
  it('maps the navigation keys', () => {
    expect(entryGridMoveForKey(key('ArrowUp'), false)).toBe('up')
    expect(entryGridMoveForKey(key('ArrowDown'), false)).toBe('down')
    expect(entryGridMoveForKey(key('ArrowLeft'), false)).toBe('left')
    expect(entryGridMoveForKey(key('ArrowRight'), false)).toBe('right')
    expect(entryGridMoveForKey(key('Home'), false)).toBe('rowStart')
    expect(entryGridMoveForKey(key('End'), false)).toBe('rowEnd')
    expect(entryGridMoveForKey(key('Home', { ctrlKey: true }), false)).toBe(
      'gridStart',
    )
    expect(entryGridMoveForKey(key('End', { metaKey: true }), false)).toBe(
      'gridEnd',
    )
    expect(entryGridMoveForKey(key('Enter'), false)).toBe('enterDown')
    expect(entryGridMoveForKey(key('Enter', { shiftKey: true }), false)).toBe(
      'enterUp',
    )
    expect(entryGridMoveForKey(key('Tab'), false)).toBeNull()
  })

  it('while editing, left/right/Home/End stay with the caret; up/down/Enter still move', () => {
    expect(entryGridMoveForKey(key('ArrowLeft'), true)).toBeNull()
    expect(entryGridMoveForKey(key('ArrowRight'), true)).toBeNull()
    expect(entryGridMoveForKey(key('Home'), true)).toBeNull()
    expect(entryGridMoveForKey(key('End'), true)).toBeNull()
    expect(entryGridMoveForKey(key('ArrowDown'), true)).toBe('down')
    expect(entryGridMoveForKey(key('Enter'), true)).toBe('enterDown')
  })

  it('leaves modified arrows (word jumps, OS shortcuts) alone', () => {
    expect(
      entryGridMoveForKey(key('ArrowRight', { ctrlKey: true }), false),
    ).toBeNull()
    expect(
      entryGridMoveForKey(key('ArrowDown', { metaKey: true }), false),
    ).toBeNull()
    expect(
      entryGridMoveForKey(key('Enter', { ctrlKey: true }), false),
    ).toBeNull()
  })
})
