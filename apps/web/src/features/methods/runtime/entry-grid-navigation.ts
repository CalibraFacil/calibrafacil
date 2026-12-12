/**
 * Keyboard movement in a readings entry grid, as plain data so it can be tested
 * without a DOM. A cell is a position (`row`, `col`) and whether it can take
 * focus (a calculated or not-applicable cell is disabled, and moves skip it).
 *
 * The model follows the W3C APG grid and spreadsheet grids
 * (tables research §16): arrows move one cell and stay put at an edge,
 * Home/End go to the row's ends, Ctrl+Home/End to the grid's, Enter moves down
 * and, from the last row, to the top of the next column.
 */

export type EntryGridPosition = { row: number; col: number }

export type EntryGridCell = EntryGridPosition & { enabled: boolean }

export type EntryGridMove =
  | 'up'
  | 'down'
  | 'left'
  | 'right'
  | 'rowStart'
  | 'rowEnd'
  | 'gridStart'
  | 'gridEnd'
  /** Enter: down, wrapping from the last row to the next column's top. */
  | 'enterDown'
  /** Shift+Enter: up, no wrap. */
  | 'enterUp'

function rowsOf(cells: ReadonlyArray<EntryGridCell>) {
  const rows = new Map<number, EntryGridCell[]>()
  for (const cell of cells) {
    const list = rows.get(cell.row)
    if (list) list.push(cell)
    else rows.set(cell.row, [cell])
  }
  for (const list of rows.values()) list.sort((a, b) => a.col - b.col)
  const order = [...rows.keys()].sort((a, b) => a - b)
  return { rows, order }
}

/**
 * A vertical move keeps a *goal column* (as a text editor keeps the goal x):
 * it lands on the goal column in the next row that has it enabled, skipping a
 * row shaped differently (a "Leituras" sub-row) or a disabled cell, so Enter
 * and ↓ down "Leitura 1" stay in "Leitura 1". Only when no row in that
 * direction has the goal column does an arrow take the adjacent row's nearest
 * enabled cell (a row that has the column, disabled, is an edge instead);
 * the caller keeps the goal, so the next move comes back to it.
 */
function verticalTarget(
  rows: Map<number, EntryGridCell[]>,
  order: ReadonlyArray<number>,
  rowIndex: number,
  step: 1 | -1,
  goal: number,
  /** Arrows only: Enter keeps to its column and wraps instead. */
  nearest: boolean,
): EntryGridCell | null {
  let hasGoal = false
  for (
    let index = rowIndex + step;
    index >= 0 && index < order.length;
    index += step
  ) {
    const same = rows.get(order[index] ?? -1)?.find((cell) => cell.col === goal)
    if (same?.enabled) return same
    // The column is there but calculated (disabled) all the way: an edge.
    if (same) hasGoal = true
  }
  if (hasGoal || !nearest) return null
  for (
    let index = rowIndex + step;
    index >= 0 && index < order.length;
    index += step
  ) {
    let best: EntryGridCell | null = null
    for (const cell of rows.get(order[index] ?? -1) ?? []) {
      if (!cell.enabled) continue
      if (
        best === null ||
        Math.abs(cell.col - goal) < Math.abs(best.col - goal) ||
        (Math.abs(cell.col - goal) === Math.abs(best.col - goal) &&
          cell.col < best.col)
      ) {
        best = cell
      }
    }
    if (best) return best
  }
  return null
}

/**
 * A row that continues another one: every column it holds lies past that
 * row's last (`after`) or before its first (`!after`). The point table's
 * "Leituras" sub-row continues its point's row, so → from the row's last cell
 * goes on into it, and ← from its first comes back.
 */
function continuationRow(
  rows: Map<number, EntryGridCell[]>,
  order: ReadonlyArray<number>,
  rowIndex: number,
  after: boolean,
): EntryGridCell[] | null {
  const current = rows.get(order[rowIndex] ?? -1) ?? []
  const next = rows.get(order[rowIndex + (after ? 1 : -1)] ?? -1)
  if (!next || next.length === 0 || current.length === 0) return null
  const continues = after
    ? (next[0]?.col ?? -1) > (current[current.length - 1]?.col ?? Infinity)
    : (next[next.length - 1]?.col ?? Infinity) < (current[0]?.col ?? -1)
  return continues ? next : null
}

function firstEnabled(row: ReadonlyArray<EntryGridCell> | undefined) {
  return row?.find((cell) => cell.enabled) ?? null
}

function lastEnabled(row: ReadonlyArray<EntryGridCell> | undefined) {
  if (!row) return null
  for (let index = row.length - 1; index >= 0; index -= 1) {
    const cell = row[index]
    if (cell?.enabled) return cell
  }
  return null
}

function toPosition(cell: EntryGridCell | null): EntryGridPosition | null {
  return cell ? { row: cell.row, col: cell.col } : null
}

/**
 * Where `move` goes from `from`, or `null` when it stays put (an edge, or
 * nothing enabled in that direction).
 */
export function findEntryGridTarget(
  cells: ReadonlyArray<EntryGridCell>,
  from: EntryGridPosition,
  move: EntryGridMove,
  /** The column vertical moves aim for; defaults to `from.col`. */
  goalCol: number = from.col,
): EntryGridPosition | null {
  const { rows, order } = rowsOf(cells)
  const rowIndex = order.indexOf(from.row)
  const current = rows.get(from.row) ?? []

  switch (move) {
    case 'up':
    case 'enterUp':
    case 'down':
    case 'enterDown': {
      const step = move === 'up' || move === 'enterUp' ? -1 : 1
      const target = verticalTarget(
        rows,
        order,
        rowIndex,
        step,
        goalCol,
        move === 'up' || move === 'down',
      )
      if (target) return toPosition(target)
      if (move !== 'enterDown') return null
      // From the last row, Enter goes on to the top of the next column (the
      // next point, or as-found → as-left), never out of the grid.
      const nextCols = cells
        .filter((cell) => cell.enabled && cell.col > from.col)
        .map((cell) => cell.col)
      if (nextCols.length === 0) return null
      const nextCol = Math.min(...nextCols)
      for (const row of order) {
        const cell = rows.get(row)?.find((c) => c.col === nextCol && c.enabled)
        if (cell) return toPosition(cell)
      }
      return null
    }
    case 'left': {
      for (let index = current.length - 1; index >= 0; index -= 1) {
        const cell = current[index]
        if (cell && cell.enabled && cell.col < from.col) return toPosition(cell)
      }
      return toPosition(
        lastEnabled(continuationRow(rows, order, rowIndex, false) ?? undefined),
      )
    }
    case 'right':
      return toPosition(
        current.find((cell) => cell.enabled && cell.col > from.col) ??
          firstEnabled(
            continuationRow(rows, order, rowIndex, true) ?? undefined,
          ),
      )
    case 'rowStart': {
      const cell = firstEnabled(current)
      return cell && cell.col !== from.col ? toPosition(cell) : null
    }
    case 'rowEnd': {
      const cell = lastEnabled(current)
      return cell && cell.col !== from.col ? toPosition(cell) : null
    }
    case 'gridStart': {
      for (const row of order) {
        const cell = firstEnabled(rows.get(row))
        if (cell) return toPosition(cell)
      }
      return null
    }
    case 'gridEnd': {
      for (let index = order.length - 1; index >= 0; index -= 1) {
        const cell = lastEnabled(rows.get(order[index] ?? -1))
        if (cell) return toPosition(cell)
      }
      return null
    }
  }
}

/** The move a key press asks for, or `null` for a key the grid leaves alone. */
export function entryGridMoveForKey(
  event: Pick<KeyboardEvent, 'key' | 'shiftKey' | 'ctrlKey' | 'metaKey'>,
  editing: boolean,
): EntryGridMove | null {
  const mod = event.ctrlKey || event.metaKey
  switch (event.key) {
    case 'ArrowUp':
      return mod ? null : 'up'
    case 'ArrowDown':
      return mod ? null : 'down'
    // While editing, left/right move the caret inside the value.
    case 'ArrowLeft':
      return mod || editing ? null : 'left'
    case 'ArrowRight':
      return mod || editing ? null : 'right'
    case 'Home':
      if (editing) return null
      return mod ? 'gridStart' : 'rowStart'
    case 'End':
      if (editing) return null
      return mod ? 'gridEnd' : 'rowEnd'
    case 'Enter':
      return mod ? null : event.shiftKey ? 'enterUp' : 'enterDown'
    default:
      return null
  }
}
