export const ENTRY_POINT_COLUMN_MIN = 128
export const ENTRY_POINT_COLUMN_MAX = 176
export const ENTRY_PICKER_COLUMN_MIN = 160

const MONO_CHAR_WIDTH = 8.4
const VALUE_CHROME = 24 + 8 + 4
const PICKER_WIDTH = 32 + 4

export function entryValueColumnWidth({
  texts,
  hasPicker = false,
}: {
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
function entryLabelColumnWidth(availableWidth: number): number {
  return availableWidth < 640 ? 160 : 208
}

type PointWindowPlan = {
  visibleCount: number
  pointWidth: number
  labelWidth: number
}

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

export function entryColumnWidth(column: {
  type: string
  role?: string | null
  hasPicker?: boolean
}): number {
  if (column.role === 'mass_standard_composition') return 200
  if (column.type !== 'number') return 160
  return column.hasPicker ? ENTRY_PICKER_COLUMN_MIN : ENTRY_POINT_COLUMN_MIN
}

export const ENTRY_TABLE_FIXED_WIDTH = 48 + 48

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

export const ENTRY_CARDS_BELOW = 400
