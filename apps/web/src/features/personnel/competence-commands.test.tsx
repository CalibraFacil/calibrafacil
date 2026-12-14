// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { EvaluationDialog } from './competence-commands'

// The calendar disables the days before today: pin the clock (only Date, so
// Base UI's timers and the queue keep running).
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date(2026, 11, 9, 10))
})
afterEach(() => {
  cleanup()
  vi.useRealTimers()
})

/** The calendar's day button, by its date (role queries crawl the whole grid). */
function dayButton(isoDay: string): HTMLButtonElement {
  const button = document.querySelector<HTMLButtonElement>(
    `[data-day="${isoDay}"] button`,
  )
  if (!button) throw new Error(`day ${isoDay} not rendered`)
  return button
}

/** Opens the expiry calendar and picks a day of December 2026. */
function pickExpiry(isoDay: string) {
  fireEvent.click(screen.getByLabelText(/Data de expiração/))
  fireEvent.click(dayButton(isoDay))
}

function evaluation(
  props: Partial<Parameters<typeof EvaluationDialog>[0]> = {},
) {
  return (
    <EvaluationDialog
      mode="evaluate"
      open
      onOpenChange={() => {}}
      pending={false}
      onSubmit={() => {}}
      {...props}
    />
  )
}

describe('EvaluationDialog', () => {
  it('Enter in a field never approves: "Aprovar" and "Reprovar" are both explicit', () => {
    const onSubmit = vi.fn()
    render(evaluation({ onSubmit }))

    // The browser's implicit submission on Enter in the date field.
    fireEvent.submit(screen.getByLabelText(/Data de expiração/))
    expect(onSubmit).not.toHaveBeenCalled()

    fireEvent.click(screen.getByRole('button', { name: /Reprovar/ }))
    expect(onSubmit).toHaveBeenLastCalledWith(
      expect.objectContaining({ passed: false }),
    )
    fireEvent.click(screen.getByRole('button', { name: /Aprovar/ }))
    expect(onSubmit).toHaveBeenLastCalledWith(
      expect.objectContaining({ passed: true }),
    )
    expect(onSubmit).toHaveBeenCalledTimes(2)
  })

  it('a renewal has one outcome and submits on Enter', () => {
    const onSubmit = vi.fn()
    render(evaluation({ mode: 'renew', onSubmit }))
    fireEvent.submit(screen.getByLabelText(/Data de expiração/))
    expect(onSubmit).toHaveBeenCalledWith(
      expect.objectContaining({ passed: true }),
    )
  })

  it('the expiry date goes with "Aprovar" only, and the field says so', () => {
    const onSubmit = vi.fn()
    render(evaluation({ onSubmit }))
    expect(screen.getByText(/Vale só para “Aprovar”/)).toBeTruthy()

    pickExpiry('2026-12-20')
    fireEvent.click(screen.getByRole('button', { name: /Reprovar/ }))
    expect(onSubmit).toHaveBeenLastCalledWith(
      expect.objectContaining({ passed: false, expiresAt: undefined }),
    )
    fireEvent.click(screen.getByRole('button', { name: /Aprovar/ }))
    expect(onSubmit).toHaveBeenLastCalledWith(
      expect.objectContaining({
        passed: true,
        // A calendar day travels as the day picked.
        expiresAt: '2026-12-20',
      }),
    )
  })

  it('does not offer a past expiry date', () => {
    render(evaluation())
    fireEvent.click(screen.getByLabelText(/Data de expiração/))
    expect(dayButton('2026-12-08').disabled).toBe(true)
    expect(dayButton('2026-12-09').disabled).toBe(false)
    expect(dayButton('2026-12-10').disabled).toBe(false)
  })

  it('puts the spinner on the outcome that was clicked, not on "Aprovar"', () => {
    const { rerender } = render(evaluation())
    fireEvent.click(screen.getByRole('button', { name: /Reprovar/ }))
    // The request for "Reprovar" is in flight.
    rerender(evaluation({ pending: true }))
    const reject = screen.getByRole('button', { name: /Reprovar/ })
    const approve = screen.getByRole('button', { name: /Aprovar/ })
    expect(reject.hasAttribute('data-loading')).toBe(true)
    expect(approve.hasAttribute('data-loading')).toBe(false)
    // Both are inert while it runs.
    expect(approve.getAttribute('aria-disabled')).toBe('true')

    // And the other way round, once it settled and "Aprovar" is clicked.
    rerender(evaluation({ pending: false }))
    fireEvent.click(screen.getByRole('button', { name: /Aprovar/ }))
    rerender(evaluation({ pending: true }))
    expect(
      screen
        .getByRole('button', { name: /Aprovar/ })
        .hasAttribute('data-loading'),
    ).toBe(true)
    expect(
      screen
        .getByRole('button', { name: /Reprovar/ })
        .hasAttribute('data-loading'),
    ).toBe(false)
  })
})
