import { describe, expect, it } from 'vitest'

import {
  clampPointWindowStart,
  ENTRY_POINT_COLUMN_MAX,
  ENTRY_PICKER_COLUMN_MIN,
  ENTRY_POINT_COLUMN_MIN,
  ENTRY_TABLE_FIXED_WIDTH,
  entryColumnWidth,
  entryValueColumnWidth,
  planColumnFit,
  planPointWindow,
} from './entry-grid-fit'

describe('planPointWindow', () => {
  it('is "show everything" until measured', () => {
    expect(planPointWindow({ availableWidth: null, pointCount: 11 })).toBeNull()
    expect(planPointWindow({ availableWidth: 0, pointCount: 11 })).toBeNull()
  })

  it('fits the bench centre at 1280 px (≈ 720 px) without scrolling sideways', () => {
    const plan = planPointWindow({ availableWidth: 720, pointCount: 11 })
    expect(plan).not.toBeNull()
    if (!plan) return
    expect(plan.visibleCount).toBeGreaterThanOrEqual(3)
    expect(plan.visibleCount).toBeLessThan(11)
    expect(
      plan.labelWidth + plan.visibleCount * plan.pointWidth,
    ).toBeLessThanOrEqual(720)
    expect(plan.pointWidth).toBeGreaterThanOrEqual(ENTRY_POINT_COLUMN_MIN)
  })

  it('shows every point when they fit, without stretching them past the cap', () => {
    const plan = planPointWindow({ availableWidth: 1200, pointCount: 3 })
    expect(plan?.visibleCount).toBe(3)
    expect(plan?.pointWidth).toBe(ENTRY_POINT_COLUMN_MAX)
  })

  it('always keeps one point on a very narrow screen', () => {
    const plan = planPointWindow({ availableWidth: 200, pointCount: 5 })
    expect(plan?.visibleCount).toBe(1)
  })
})

describe('clampPointWindowStart', () => {
  it('keeps the window inside the points', () => {
    expect(clampPointWindowStart(-2, 4, 11)).toBe(0)
    expect(clampPointWindowStart(9, 4, 11)).toBe(7)
    expect(clampPointWindowStart(3, 4, 2)).toBe(0)
  })

  it('moves just enough to show the active point', () => {
    expect(clampPointWindowStart(0, 4, 11, 4)).toBe(1)
    expect(clampPointWindowStart(0, 4, 11, 10)).toBe(7)
    expect(clampPointWindowStart(5, 4, 11, 2)).toBe(2)
    expect(clampPointWindowStart(2, 4, 11, 3)).toBe(2)
  })
})

describe('planColumnFit', () => {
  const widths = [128, 128, 128, 128, 128]

  it('keeps every column when unmeasured or when they fit', () => {
    expect(planColumnFit({ availableWidth: null, columnWidths: widths })).toBe(
      5,
    )
    expect(
      planColumnFit({
        availableWidth: ENTRY_TABLE_FIXED_WIDTH + 5 * 128,
        columnWidths: widths,
      }),
    ).toBe(5)
  })

  it('moves the trailing columns (the last readings) to the sub-row', () => {
    expect(planColumnFit({ availableWidth: 500, columnWidths: widths })).toBe(3)
  })

  it('never empties the row', () => {
    expect(planColumnFit({ availableWidth: 50, columnWidths: widths })).toBe(1)
  })
})

describe('entryColumnWidth', () => {
  it('sizes a column to its control', () => {
    expect(entryColumnWidth({ type: 'number' })).toBe(128)
    expect(entryColumnWidth({ type: 'number', hasPicker: true })).toBe(160)
    expect(entryColumnWidth({ type: 'text' })).toBe(160)
    expect(
      entryColumnWidth({ type: 'text', role: 'mass_standard_composition' }),
    ).toBe(200)
  })
})

describe('entryValueColumnWidth: a reading is never cut', () => {
  it('a point column beside the picker fits "2000,00024" (was cut at 128 px)', () => {
    const width = entryValueColumnWidth({
      texts: ['100', '2000,00024'],
      hasPicker: true,
    })
    expect(width).toBeGreaterThanOrEqual(ENTRY_PICKER_COLUMN_MIN)
    // Its input: the column less the cell padding and the picker, then the
    // input's own padding and borders; 10 mono characters at 8,4 px fit.
    expect(width - 8 - 36 - 24).toBeGreaterThanOrEqual(10 * 8.4)
  })

  it('keeps the floor for short or no values', () => {
    expect(entryValueColumnWidth({ texts: [] })).toBe(ENTRY_POINT_COLUMN_MIN)
    expect(entryValueColumnWidth({ texts: ['', '1,5'] })).toBe(
      ENTRY_POINT_COLUMN_MIN,
    )
    expect(entryValueColumnWidth({ texts: ['1'], hasPicker: true })).toBe(
      ENTRY_PICKER_COLUMN_MIN,
    )
  })

  it('grows with the longest value, in 8 px steps', () => {
    const width = entryValueColumnWidth({ texts: ['-123456,789012'] })
    expect(width).toBeGreaterThanOrEqual(Math.ceil(14 * 8.4) + 36)
    expect(width % 8).toBe(0)
  })

  it('the point window never makes a column narrower than its values need', () => {
    const need = entryValueColumnWidth({
      texts: ['-1234567,89012345'],
      hasPicker: true,
    })
    expect(need).toBeGreaterThan(ENTRY_POINT_COLUMN_MAX)
    const plan = planPointWindow({
      availableWidth: 720,
      pointCount: 11,
      pointMinWidth: need,
    })
    expect(plan?.pointWidth).toBeGreaterThanOrEqual(need)
    expect(plan?.visibleCount).toBe(Math.floor((720 - 208) / need))
  })
})
