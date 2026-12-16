// @vitest-environment jsdom

import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'

import { CountryStep } from './country-step'

afterEach(cleanup)

function renderStep() {
  return render(
    <CountryStep
      country="DE"
      suggested="DE"
      onCountryChange={() => {}}
      timeZone="Europe/Berlin"
      onTimeZoneChange={() => {}}
    />,
  )
}

describe('CountryStep at phone width', () => {
  it('lets its column and the country list shrink to the screen, not to their content', () => {
    renderStep()
    const step = screen.getByTestId('onboarding-country-step')
    expect(step.className).toContain('grid-cols-[minmax(0,1fr)]')
    const list = step.querySelector('fieldset')
    expect(list?.className).toContain('min-w-0')
  })

  it('lets the search field shrink beside its counter and draws one focus ring', () => {
    renderStep()
    const search = screen.getByTestId('onboarding-country-search')
    expect(search.className).toContain('min-w-0')
    expect(search.className).toContain('outline-none')
  })
})
