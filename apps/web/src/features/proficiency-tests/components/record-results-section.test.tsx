// @vitest-environment jsdom

import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import {
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({
  mutate: vi.fn(),
  toastError: vi.fn(),
}))

vi.mock('@/features/proficiency-tests/queries', () => ({
  useRecordPtResults: () => ({ mutate: mocks.mutate, isPending: false }),
}))

vi.mock('@calibra-facil/ui/toast-facade', () => ({
  toast: {
    success: vi.fn(),
    warning: vi.fn(),
    error: mocks.toastError,
  },
}))

import { RecordResultsSection } from './record-results-section'

beforeEach(() => {
  vi.clearAllMocks()
  // The report date is picked from the calendar: pin "today" (only Date).
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date(2026, 11, 9, 10))
})

afterEach(() => {
  cleanup()
  vi.useRealTimers()
})

function renderSection() {
  render(
    <QueryClientProvider client={new QueryClient()}>
      <RecordResultsSection id="7" existingCapaId={null} />
    </QueryClientProvider>,
  )
}

function pickReportDate() {
  fireEvent.click(screen.getByLabelText('Data do relatório do provedor'))
  const day = document.querySelector<HTMLButtonElement>(
    '[data-day="2026-12-09"] button',
  )
  if (!day) throw new Error('calendar day not rendered')
  fireEvent.click(day)
}

describe('RecordResultsSection refusals', () => {
  it('shows a missing report date on its field and above the button, not in a toast', () => {
    renderSection()
    fireEvent.click(
      screen.getByRole('button', { name: 'Registrar resultados' }),
    )

    const date = screen.getByLabelText('Data do relatório do provedor')
    expect(document.activeElement).toBe(date)
    const alerts = screen.getAllByRole('alert')
    expect(alerts.map((alert) => alert.textContent)).toEqual(
      expect.arrayContaining([
        'Informe a data do relatório',
        'Data do relatório do provedor é obrigatória',
      ]),
    )
    expect(mocks.toastError).not.toHaveBeenCalled()
    expect(mocks.mutate).not.toHaveBeenCalled()
  })

  it('marks and focuses the number that failed, and clears the refusal on edit', () => {
    renderSection()
    pickReportDate()
    fireEvent.change(screen.getByLabelText('Ponto de medição'), {
      target: { value: '1 kg nominal' },
    })
    fireEvent.change(screen.getByLabelText('Valor do laboratório'), {
      target: { value: '1000,02' },
    })
    // "1.000" is ambiguous in pt-BR: refused, not read as 1.
    fireEvent.change(screen.getByLabelText('Valor de referência'), {
      target: { value: '1.000' },
    })
    fireEvent.change(screen.getByLabelText('Incerteza do lab. (U)'), {
      target: { value: '0,05' },
    })
    fireEvent.change(screen.getByLabelText('Incerteza da ref. (U)'), {
      target: { value: '0,02' },
    })
    fireEvent.click(
      screen.getByRole('button', { name: 'Registrar resultados' }),
    )

    const reference = screen.getByLabelText('Valor de referência')
    expect(reference.getAttribute('aria-invalid')).toBe('true')
    expect(document.activeElement).toBe(reference)
    const form = reference.closest('form')
    if (!form) throw new Error('form not found')
    expect(within(form).getAllByRole('alert').length).toBeGreaterThanOrEqual(2)
    expect(form.textContent).toContain(
      'Ponto 1 (1 kg nominal): valor de referência “1.000” é ambíguo',
    )
    expect(mocks.toastError).not.toHaveBeenCalled()
    expect(mocks.mutate).not.toHaveBeenCalled()

    fireEvent.change(reference, { target: { value: '1000,00' } })
    expect(within(form).queryAllByRole('alert')).toHaveLength(0)
    expect(reference.getAttribute('aria-invalid')).toBeNull()
  })
})
