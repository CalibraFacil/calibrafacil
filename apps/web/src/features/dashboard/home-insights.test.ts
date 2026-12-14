import { describe, expect, it } from 'vitest'
import { buildDashboardWorkload } from '@calibra-facil/contracts/fixtures'

import {
  daysBetweenKeys,
  groupByDay,
  requestHealth,
  sinceText,
  waitingOnCustomerAtRisk,
  withoutNearDeadline,
  workloadBars,
} from './home-insights'

const TODAY = '2026-02-10'

const request = (
  overrides: Partial<Parameters<typeof requestHealth>[0]> = {},
) => ({
  total: 5,
  done: 2,
  overdue: 0,
  requestedDueDate: null,
  nextDueDate: null,
  ...overrides,
})

describe('requestHealth', () => {
  it('is late when any calibration of the request is overdue, and says how many', () => {
    const health = requestHealth(
      request({ overdue: 2, requestedDueDate: '2026-03-01' }),
      TODAY,
    )
    expect(health.tone).toBe('critical')
    expect(health.label).toBe('Atrasada')
    expect(health.reason).toBe('2 calibrações atrasadas')
  })

  it("is late once the customer's date has passed with work open", () => {
    const health = requestHealth(
      request({ requestedDueDate: '2026-02-08', nextDueDate: '2026-02-12' }),
      TODAY,
    )
    expect(health.tone).toBe('critical')
    expect(health.reason).toContain('3 em aberto')
  })

  it('is at risk when the nearest deadline is two days away or less', () => {
    expect(
      requestHealth(request({ nextDueDate: '2026-02-12' }), TODAY),
    ).toMatchObject({
      tone: 'warning',
      label: 'Em risco',
      reason: 'próximo prazo em 2 dias, 3 em aberto',
    })
    expect(
      requestHealth(
        request({ requestedDueDate: '2026-02-11', nextDueDate: '2026-02-20' }),
        TODAY,
      ).reason,
    ).toBe('prazo do cliente amanhã, 3 em aberto')
  })

  it("names whichever deadline comes first, the customer's or a calibration's", () => {
    const health = requestHealth(
      request({ requestedDueDate: '2026-02-20', nextDueDate: '2026-02-15' }),
      TODAY,
    )
    expect(health).toMatchObject({
      tone: 'ok',
      label: 'No prazo',
      reason: 'próximo prazo em 5 dias',
    })
  })

  it('says when nothing has a date instead of calling it on track', () => {
    expect(requestHealth(request(), TODAY)).toMatchObject({
      tone: 'neutral',
      label: 'Sem prazo',
    })
  })
})

const row = (jobId: string, dueDate: string | null) => ({
  jobId,
  status: 'IN_PROGRESS',
  dueDate,
})

describe('my calibrations', () => {
  it('groups the rows by due day in date order, today and tomorrow by name', () => {
    const groups = groupByDay(
      [
        row('C', '2026-02-12T00:00:00.000Z'),
        row('A', '2026-02-10T00:00:00.000Z'),
        row('B', '2026-02-11T00:00:00.000Z'),
        row('D', '2026-02-10T00:00:00.000Z'),
      ],
      TODAY,
    )
    expect(groups.map((group) => group.label.toLowerCase())).toEqual([
      'hoje',
      'amanhã',
      expect.stringContaining('12'),
    ])
    expect(groups[0]?.rows.map((entry) => entry.jobId)).toEqual(['A', 'D'])
  })

  it('keeps only the work with no deadline inside the window for the last group', () => {
    const rows = withoutNearDeadline(
      [
        row('in-window', '2026-02-17T00:00:00.000Z'),
        row('after', '2026-02-18T00:00:00.000Z'),
        row('none', null),
      ],
      TODAY,
      8,
    )
    expect(rows.map((entry) => entry.jobId)).toEqual(['after', 'none'])
  })

  it('counts calendar days between date keys', () => {
    expect(daysBetweenKeys('2026-02-28', '2026-03-01')).toBe(1)
    expect(daysBetweenKeys(TODAY, '2026-02-09T00:00:00.000Z')).toBe(-1)
  })
})

describe('workloadBars', () => {
  it('scales every bar and the overdue bar against the same maximum', () => {
    const workload = buildDashboardWorkload({
      today: TODAY,
      overdue: 4,
      days: buildDashboardWorkload({ today: TODAY }).days.map((day, index) => ({
        ...day,
        count: index === 1 ? 8 : 0,
      })),
    })
    const { bars, max, overdueShare } = workloadBars(workload)
    expect(max).toBe(8)
    expect(overdueShare).toBe(0.5)
    expect(bars[0]).toMatchObject({ today: true, share: 0, label: '10' })
    expect(bars[1]).toMatchObject({ share: 1, fullLabel: 'Amanhã' })
  })

  it('never divides by zero on an empty week', () => {
    const { max, bars } = workloadBars(buildDashboardWorkload())
    expect(max).toBe(1)
    expect(bars.every((bar) => bar.share === 0)).toBe(true)
  })
})

describe('sinceText', () => {
  const now = new Date('2026-02-10T12:00:00.000Z')
  it('reads the time since the last movement', () => {
    expect(sinceText('2026-02-10T11:58:00.000Z', now)).toBe('há 2 min')
    expect(sinceText('2026-02-10T09:00:00.000Z', now)).toBe('há 3 h')
    expect(sinceText('2026-02-08T09:00:00.000Z', now)).toBe('há 2 dias')
    expect(sinceText(null, now)).toBeNull()
  })
})

describe('waitingOnCustomerAtRisk', () => {
  it('turns at risk after 5 days without a customer reply, not before', () => {
    expect(waitingOnCustomerAtRisk(4)).toBe(false)
    expect(waitingOnCustomerAtRisk(5)).toBe(true)
    expect(waitingOnCustomerAtRisk(12)).toBe(true)
    expect(waitingOnCustomerAtRisk(null)).toBe(false)
  })
})
