import { afterEach, describe, expect, it } from 'vitest'

import {
  labTimeZone,
  setLabTimeZone,
} from '@calibra-facil/shared/calendar-date'
import { formatInstant } from '@calibra-facil/shared/format'

import { applyLabTimeZone } from '@/features/dashboard/lab-time-zone'
import {
  buildOrganizationIsoPayload,
  createOrganizationIsoDraft,
  dateInputToIso,
  timeZoneChanged,
  timeZoneOptions,
} from './organization-model'

afterEach(() => {
  setLabTimeZone(null)
})

describe('the laboratory time zone setting', () => {
  it('REQ-TZ-WEB-1: a laboratory that never chose reads America/Sao_Paulo', () => {
    expect(createOrganizationIsoDraft({}).timeZone).toBe('America/Sao_Paulo')
    expect(createOrganizationIsoDraft({ timeZone: null }).timeZone).toBe(
      'America/Sao_Paulo',
    )
    expect(
      createOrganizationIsoDraft({ timeZone: 'America/Toronto' }).timeZone,
    ).toBe('America/Toronto')
  })

  it('REQ-TZ-WEB-2: the profile payload carries the chosen zone, never an empty one', () => {
    const draft = createOrganizationIsoDraft({ timeZone: 'America/Toronto' })
    expect(buildOrganizationIsoPayload(draft)).toMatchObject({
      timeZone: 'America/Toronto',
    })
    expect(
      buildOrganizationIsoPayload({ ...draft, timeZone: '' }).timeZone,
    ).toBeUndefined()
  })

  it('REQ-TZ-WEB-3: offers the supported zones with their offset today, the stored one included', () => {
    const january = new Date('2026-01-15T12:00:00.000Z')
    const options = timeZoneOptions('America/Toronto', january)
    const values = options.map((option) => option.value)

    expect(values).toContain('America/Toronto')
    expect(values).toContain('America/Sao_Paulo')
    expect(values).toContain('UTC')
    expect(new Set(values).size).toBe(values.length)
    expect(
      options.find((option) => option.value === 'America/Toronto'),
    ).toEqual({
      value: 'America/Toronto',
      label: 'America/Toronto (UTC−05:00)',
    })
    expect(
      options.find((option) => option.value === 'America/Sao_Paulo')?.label,
    ).toBe('America/Sao Paulo (UTC−03:00)')
    // An alias the browser lists under another name stays selectable.
    expect(
      timeZoneOptions('America/Montreal', january).map((o) => o.value),
    ).toContain('America/Montreal')
  })

  it('REQ-TZ-WEB-4: tells a change of zone apart from an unchanged one', () => {
    const baseline = createOrganizationIsoDraft({})
    expect(timeZoneChanged(baseline, baseline)).toBe(false)
    expect(
      timeZoneChanged({ ...baseline, timeZone: 'America/Toronto' }, baseline),
    ).toBe(true)
  })

  it("REQ-TZ-WEB-5: the dashboard shows every date in the active laboratory's zone", () => {
    const instant = '2026-10-03T01:30:00.000Z'
    expect(applyLabTimeZone(undefined)).toBe('America/Sao_Paulo')
    expect(formatInstant(instant, 'date-time')).toBe('02/10/2026, 22:30')

    expect(applyLabTimeZone({ timeZone: 'America/Toronto' })).toBe(
      'America/Toronto',
    )
    expect(labTimeZone()).toBe('America/Toronto')
    expect(formatInstant(instant, 'date-time')).toBe('02/10/2026, 21:30')
    // The vigência bounds the settings page saves are anchored at the
    // laboratory's own midnight.
    expect(dateInputToIso('2027-03-01', 'start')).toBe(
      '2027-03-01T05:00:00.000Z',
    )

    // Another laboratory without a valid zone: back to the default.
    expect(applyLabTimeZone({ timeZone: 'not/a-zone' })).toBe(
      'America/Sao_Paulo',
    )
  })
})
