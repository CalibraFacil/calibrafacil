/**
 * How a readings grid fits the width it has, so it never scrolls sideways
 * (spec §3.3: at 1280 px with the bench rails, ≈ 720 px for the grid).
 *
 * - The worksheet grid (one row per quantity, one column per point) shows a
 *   window of consecutive points; the rest are a pager step away and the
 *   keyboard moves the window with the active cell.
 * - The point table (one row per point, one column per quantity) keeps the
 *   leading columns that fit; the rest collapse into a sub-row under each point.
 *
 * Widths are CSS pixels. Without a measured width (server render, jsdom) every
 * plan is "show everything", which is the layout before measuring existed.
 */

/**
 * A point column: 9–10 tabular mono digits in a 32 px input (the stock
 * `min-w-32`), or a shorter value beside the certified-value picker.
 */
export const ENTRY_POINT_COLUMN_MIN = 128
/** Points do not stretch past this: wide inputs read as free-text fields. */
export const ENTRY_POINT_COLUMN_MAX = 176
/** A column whose cells have the certified-value picker beside the input. */
export const ENTRY_PICKER_COLUMN_MIN = 160

/** Geist Mono's advance is 0.6 em; the entry inputs set 14 px text. */
const MONO_CHAR_WIDTH = 8.4
/**
 * Around the digits: the input's padding (2 × 11 px) and borders (2 × 1 px),
 * the cell's `px-1` (2 × 4 px) and room for the caret.
 */
const VALUE_CHROME = 24 + 8 + 4
/** The picker beside the input: a 32 px button and a 4 px gap. */
const PICKER_WIDTH = 32 + 4

/**
 * Width a number column needs so its longest value shows whole (readings are
 * tabular mono, so the width follows the character count), never under the
 * floor (`ENTRY_POINT_COLUMN_MIN`, or `ENTRY_PICKER_COLUMN_MIN` beside a
 * picker). Rounded up to 8 px, so typing a digit rarely moves the layout.
 */
export function entryValueColumnWidth({
  texts,
  hasPicker = false,
}: {
  /** The values as the cells show them ("2000,00024"). */
  texts: Iterable<string>
  hasPicker?: boolean
}): number {
  let longest = 0
  for (const text of texts) longest = Math.max(longest, text.length)
  const floor = hasPicker ? ENTRY_PICKER_COLUMN_MIN : ENTRY_POINT_COLUMN_MIN
  if (longest === 0) return floor
  const need =
    Math.ceil(longest * MONO_CHAR_WIDTH) +
    VALUE_CHROME +
    (hasPicker ? PICKER_WIDTH : 0)
  return Math.max(floor, Math.ceil(need / 8) * 8)
}
/** The worksheet grid's quantity-name column (truncates, full name in a tooltip). */
function entryLabelColumnWidth(availableWidth: number): number {
  return availableWidth < 640 ? 160 : 208
}

type PointWindowPlan = {
  /** How many points are on screen at once. */
  visibleCount: number
  /** Width of each point column. */
  pointWidth: number
  labelWidth: number
}

/**
 * The worksheet grid: how many point columns fit next to the quantity names.
 * `pointMinWidth` is what the widest quantity needs in a point column
 * (`entryValueColumnWidth`: its longest value, a picker); a point column is
 * never narrower, so a reading is never cut.
 */
export function planPointWindow({
  availableWidth,
  pointCount,
  pointMinWidth = ENTRY_POINT_COLUMN_MIN,
}: {
  availableWidth: number | null
  pointCount: number
  pointMinWidth?: number
}): PointWindowPlan | null {
  if (availableWidth == null || availableWidth <= 0 || pointCount === 0) {
    return null
  }
  const minWidth = Math.max(ENTRY_POINT_COLUMN_MIN, pointMinWidth)
  const labelWidth = entryLabelColumnWidth(availableWidth)
  const room = availableWidth - labelWidth
  const fit = Math.max(1, Math.floor(room / minWidth))
  const visibleCount = Math.min(pointCount, fit)
  const pointWidth = Math.max(
    minWidth,
    Math.min(ENTRY_POINT_COLUMN_MAX, Math.floor(room / visibleCount)),
  )
  return { visibleCount, pointWidth, labelWidth }
}

/**
 * The first visible point: inside `[0, total - visibleCount]`, and moved just
 * enough that `keepVisible` (the active point) is on screen.
 */
export function clampPointWindowStart(
  start: number,
  visibleCount: number,
  total: number,
  keepVisible?: number | null,
): number {
  const maxStart = Math.max(0, total - visibleCount)
  let next = Math.min(Math.max(0, start), maxStart)
  if (keepVisible != null && keepVisible >= 0 && keepVisible < total) {
    if (keepVisible < next) next = keepVisible
    else if (keepVisible >= next + visibleCount) {
      next = keepVisible - visibleCount + 1
    }
  }
  return Math.min(Math.max(0, next), maxStart)
}

/** Width a point-table column needs for its control. */
export function entryColumnWidth(column: {
  type: string
  role?: string | null
  hasPicker?: boolean
}): number {
  if (column.role === 'mass_standard_composition') return 200
  if (column.type !== 'number') return 160
  return column.hasPicker ? ENTRY_PICKER_COLUMN_MIN : ENTRY_POINT_COLUMN_MIN
}

/** The point table: the "#" column plus the row-actions column. */
export const ENTRY_TABLE_FIXED_WIDTH = 48 + 48

/**
 * How many leading columns of the point table fit; the rest collapse into the
 * sub-row. At least one column always stays in the row.
 */
export function planColumnFit({
  availableWidth,
  columnWidths,
  fixedWidth = ENTRY_TABLE_FIXED_WIDTH,
}: {
  availableWidth: number | null
  columnWidths: ReadonlyArray<number>
  fixedWidth?: number
}): number {
  if (availableWidth == null || availableWidth <= 0) return columnWidths.length
  let used = fixedWidth
  let count = 0
  for (const width of columnWidths) {
    if (used + width > availableWidth) break
    used += width
    count += 1
  }
  return Math.max(1, count)
}

/** Below this width the point table becomes one card per point (a phone). */
export const ENTRY_CARDS_BELOW = 400
