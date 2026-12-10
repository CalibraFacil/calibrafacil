import { describe, expect, it } from 'vitest'

import { jobDueSignal } from './due-signal'

describe('jobDueSignal', () => {
  it('reads an overdue open job in days late, critical', () => {
    expect(
      jobDueSignal({
        status: 'IN_PROGRESS',
        isOverdue: true,
        daysUntilDue: -2,
      }),
    ).toEqual({ label: 'Atrasada há 2 dias', tone: 'critical' })
    expect(
      jobDueSignal({ status: 'DRAFT', isOverdue: true, daysUntilDue: -1 }),
    ).toEqual({ label: 'Atrasada há 1 dia', tone: 'critical' })
  })

  it('warns from three days out and only notes the rest of the week', () => {
    expect(jobDueSignal({ status: 'REVIEW', daysUntilDue: 0 })).toEqual({
      label: 'Vence hoje',
      tone: 'warning',
    })
    expect(jobDueSignal({ status: 'REVIEW', daysUntilDue: 1 })?.label).toBe(
      'Vence amanhã',
    )
    expect(jobDueSignal({ status: 'DRAFT', daysUntilDue: 3 })?.tone).toBe(
      'warning',
    )
    expect(jobDueSignal({ status: 'DRAFT', daysUntilDue: 6 })).toEqual({
      label: 'Vence em 6 dias',
      tone: 'neutral',
    })
    expect(jobDueSignal({ status: 'DRAFT', daysUntilDue: 12 })).toBeNull()
  })

  it('says nothing once the job left the open lifecycle', () => {
    expect(
      jobDueSignal({ status: 'APPROVED', isOverdue: false, daysUntilDue: -4 }),
    ).toBeNull()
    expect(jobDueSignal({ status: 'CANCELED', daysUntilDue: 0 })).toBeNull()
  })
})
