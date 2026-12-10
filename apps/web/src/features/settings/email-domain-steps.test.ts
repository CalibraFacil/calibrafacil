import { describe, expect, it } from 'vitest'

import { setupSteps } from './email-domain-page'

describe('email domain setupSteps', () => {
  it.each([
    ['not_configured', 'domain'],
    ['waiting_verification', 'dns'],
    ['verified', 'activate'],
  ] as const)('has exactly one current step while %s', (status, current) => {
    const steps = setupSteps(status)
    const currents = steps.filter((step) => step.state === 'current')

    expect(currents.map((step) => step.id)).toEqual([current])
  })

  it('has every step done once the sending is active', () => {
    expect(setupSteps('active').every((step) => step.state === 'done')).toBe(
      true,
    )
  })

  it('never puts a pending step before a finished one', () => {
    for (const status of [
      'not_configured',
      'waiting_verification',
      'verified',
      'active',
    ] as const) {
      const states = setupSteps(status).map((step) => step.state)
      expect(states).toEqual(
        [...states].sort(
          (a, b) =>
            ['done', 'current', 'todo'].indexOf(a) -
            ['done', 'current', 'todo'].indexOf(b),
        ),
      )
    }
  })
})
