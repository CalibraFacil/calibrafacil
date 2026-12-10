import { describe, expect, it } from 'vitest'

import type { ComparisonResponse, ReportUnitOption } from './types'
import {
  fillTrendDays,
  formatReportRange,
  getEffectiveSelectedUnitIds,
  getHealthBadgeVariant,
  getHealthLabel,
  getHealthTone,
  getNextComparisonSort,
  getNextSelectedUnitIds,
  pluralize,
  REPORT_PERIOD_LABELS,
  sortComparisonRows,
} from './model'

const units: ReportUnitOption[] = [
  { id: 1, name: 'Matriz', slug: 'matriz' },
  { id: 2, name: 'Sul', slug: 'sul' },
  { id: 3, name: 'Norte', slug: 'norte' },
]

describe('reports model', () => {
  it('maps report period and health labels', () => {
    expect(REPORT_PERIOD_LABELS['30d']).toBe('30 dias')
    expect(getHealthLabel('critical')).toBe('Crítica')
    expect(getHealthBadgeVariant('critical')).toBe('error')
    expect(getHealthLabel('attention')).toBe('Atenção')
    expect(getHealthBadgeVariant('healthy')).toBe('outline')
    expect(getHealthTone('critical')).toBe('critical')
    expect(getHealthTone('attention')).toBe('warning')
    expect(getHealthTone('healthy')).toBe('ok')
  })

  it('derives effective and next selected unit filters', () => {
    expect(getEffectiveSelectedUnitIds([], units)).toEqual([1, 2, 3])
    expect(getEffectiveSelectedUnitIds([2], units)).toEqual([2])

    expect(
      getNextSelectedUnitIds({
        unitId: 2,
        selectedUnitIds: [],
        availableUnits: units,
      }),
    ).toEqual([1, 3])
    expect(
      getNextSelectedUnitIds({
        unitId: 3,
        selectedUnitIds: [1, 2],
        availableUnits: units,
      }),
    ).toEqual([])
    expect(
      getNextSelectedUnitIds({
        unitId: 1,
        selectedUnitIds: [1],
        availableUnits: units,
      }),
    ).toEqual([1])
  })

  it('sorts comparison rows by strings and numbers', () => {
    const rows: ComparisonResponse['rows'] = [
      comparisonRow({ unitId: 1, unitName: 'Sul', approvalRate: 80 }),
      comparisonRow({ unitId: 2, unitName: 'Matriz', approvalRate: 95 }),
    ]

    expect(
      sortComparisonRows({
        rows,
        sortKey: 'unitName',
        sortDirection: 'asc',
      }).map((row) => row.unitName),
    ).toEqual(['Matriz', 'Sul'])
    expect(
      sortComparisonRows({
        rows,
        sortKey: 'approvalRate',
        sortDirection: 'desc',
      }).map((row) => row.approvalRate),
    ).toEqual([95, 80])
    expect(rows.map((row) => row.unitName)).toEqual(['Sul', 'Matriz'])
  })

  it('derives next sort state and formats report ranges', () => {
    expect(
      getNextComparisonSort({
        currentSortKey: 'approvalRate',
        currentSortDirection: 'desc',
        nextSortKey: 'approvalRate',
      }),
    ).toEqual({ sortKey: 'approvalRate', sortDirection: 'asc' })
    expect(
      getNextComparisonSort({
        currentSortKey: 'approvalRate',
        currentSortDirection: 'asc',
        nextSortKey: 'unitName',
      }),
    ).toEqual({ sortKey: 'unitName', sortDirection: 'asc' })
    expect(formatReportRange(null)).toBe('Período selecionado')
    expect(
      formatReportRange({
        // The API starts the month at midnight at the laboratory (UTC-3).
        startDate: '2026-05-01T03:00:00.000Z',
        endDate: '2026-05-20T15:00:00.000Z',
      }),
    ).toBe('1 de mai. de 2026 até 20 de mai. de 2026')
  })

  it('reads report range days at the laboratory, whatever the browser zone', () => {
    // 01:30 UTC on 1 June is still the evening of 31 May in Sao Paulo.
    expect(
      formatReportRange({
        startDate: '2026-06-01T01:30:00.000Z',
        endDate: '2026-06-01T01:30:00.000Z',
      }),
    ).toBe('31 de mai. de 2026 até 31 de mai. de 2026')
  })
})

function comparisonRow(
  overrides: Partial<ComparisonResponse['rows'][number]>,
): ComparisonResponse['rows'][number] {
  return {
    unitId: 1,
    unitName: 'Matriz',
    unitSlug: 'matriz',
    jobsCreatedInPeriod: 10,
    approvedInPeriod: 8,
    rejectedInPeriod: 1,
    pendingNow: 2,
    overdueNow: 0,
    expiringStandardsSoon: 0,
    approvalRate: 80,
    healthStatus: 'healthy',
    healthReason: 'Sem alertas',
    ...overrides,
  }
}

describe('trend helpers', () => {
  it('fills the quiet days between the first and the last with zeros', () => {
    expect(
      fillTrendDays([
        { date: '2026-03-30', approved: 2, rejected: 0 },
        { date: '2026-04-02', approved: 1, rejected: 1 },
      ]),
    ).toEqual([
      { date: '2026-03-30', approved: 2, rejected: 0 },
      { date: '2026-03-31', approved: 0, rejected: 0 },
      { date: '2026-04-01', approved: 0, rejected: 0 },
      { date: '2026-04-02', approved: 1, rejected: 1 },
    ])
  })

  it('handles no days, one day and an unreadable date', () => {
    expect(fillTrendDays([])).toEqual([])
    expect(
      fillTrendDays([{ date: '2026-03-30', approved: 1, rejected: 0 }]),
    ).toHaveLength(1)
    const odd = [{ date: 'ontem', approved: 1, rejected: 0 }]
    expect(fillTrendDays(odd)).toEqual(odd)
  })

  it('pluralizes by count', () => {
    expect(pluralize(1, 'calibração', 'calibrações')).toBe('1 calibração')
    expect(pluralize(0, 'calibração', 'calibrações')).toBe('0 calibrações')
    expect(pluralize(1234, 'calibração', 'calibrações')).toBe(
      '1.234 calibrações',
    )
  })
})
