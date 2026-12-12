// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { useMemo, useState } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import {
  BenchActivePointContext,
  useBenchActivePoint,
  useReportBenchActivePoint,
  type BenchActivePoint,
} from './active-point'
import { BenchGateBar } from './bench-gate-bar'
import type { BenchGateSummary } from './bench-model'

afterEach(cleanup)

const summary: BenchGateSummary = {
  progress: { label: 'Pontos', done: 9, total: 11 },
  environment: 'ok',
  standards: 'ok',
  alertCount: 0,
}

function renderBar(
  overrides: Partial<Parameters<typeof BenchGateBar>[0]> = {},
) {
  const props = {
    summary,
    isEditable: true,
    canSubmit: false,
    blockedReason: 'informe o local da calibração.',
    saveDisabled: false,
    isSaving: false,
    isSubmitting: false,
    onSave: vi.fn(),
    onSubmit: vi.fn(),
    onOpenChecklist: vi.fn(),
    pointNav: null,
    onOpenResult: null,
    ...overrides,
  }
  render(<BenchGateBar {...props} />)
  return props
}

describe('BenchGateBar', () => {
  it('keeps the submit closed while the gate fails, and pressing it opens what blocks it', () => {
    const props = renderBar()
    // REQ-P112-2's query: the one button named "Enviar para revisão" is the
    // real submit, disabled.
    const submit = screen.getByRole('button', { name: /enviar para revisão/i })
    expect(submit.hasAttribute('disabled')).toBe(true)
    // Out of the accessibility tree and of hit testing in a browser.
    expect(submit.hasAttribute('inert')).toBe(true)

    // The control over it starts with the visible label (WCAG 2.5.3) and is
    // described by the "Falta: …" line.
    const gaps = screen.getByRole('link', {
      name: 'Enviar para revisão: ver o que falta',
    })
    const description = document.getElementById(
      gaps.getAttribute('aria-describedby') ?? '',
    )
    expect(description?.textContent).toBe(
      'Falta: informe o local da calibração.',
    )
    expect(gaps.getAttribute('aria-haspopup')).toBe('dialog')

    fireEvent.click(gaps)
    expect(props.onOpenChecklist).toHaveBeenCalledTimes(1)
    expect(props.onSubmit).not.toHaveBeenCalled()
  })

  it('names the calibration after the verb, and REQ-P112-2 still finds the one submit (X4)', () => {
    renderBar({ recordCode: 'CAL-2026-0130' })
    const submit = screen.getByRole('button', { name: /enviar para revisão/i })
    expect(submit.textContent).toBe('Enviar para revisão CAL-2026-0130')
    expect(submit.hasAttribute('disabled')).toBe(true)
    // The gated control starts with the verb every width shows.
    expect(
      screen.getByRole('link', {
        name: 'Enviar para revisão: ver o que falta',
      }),
    ).toBeTruthy()
  })

  it('summarises points, environment and standards, and opens the checklist from there', () => {
    const props = renderBar()
    fireEvent.click(
      screen.getByRole('button', {
        name: /pendências do envio: pontos 9 de 11, ambiente registrado, padrões válidos/i,
      }),
    )
    expect(props.onOpenChecklist).toHaveBeenCalledTimes(1)
  })

  it('submits when the gate passes, with no checklist in the way', () => {
    const props = renderBar({ canSubmit: true, blockedReason: null })
    expect(screen.queryByRole('link', { name: /ver o que falta/i })).toBeNull()
    const submit = screen.getByRole('button', { name: /enviar para revisão/i })
    expect(submit.hasAttribute('inert')).toBe(false)
    fireEvent.click(
      screen.getByRole('button', { name: /enviar para revisão/i }),
    )
    expect(props.onSubmit).toHaveBeenCalledTimes(1)
  })

  it('keeps the save and the result in a menu for phones', () => {
    const onOpenResult = vi.fn()
    const props = renderBar({ onOpenResult })
    fireEvent.click(screen.getByRole('button', { name: 'Mais ações' }))
    fireEvent.click(
      screen.getByRole('menuitem', { name: 'Resultado do ponto' }),
    )
    expect(onOpenResult).toHaveBeenCalledTimes(1)
    fireEvent.click(screen.getByRole('button', { name: 'Mais ações' }))
    fireEvent.click(screen.getByRole('menuitem', { name: 'Salvar rascunho' }))
    expect(props.onSave).toHaveBeenCalledTimes(1)
  })

  it('steps through the points', () => {
    const onNext = vi.fn()
    renderBar({ pointNav: { onPrevious: null, onNext } })
    expect(
      screen
        .getByRole('button', { name: 'Ponto anterior' })
        .hasAttribute('disabled'),
    ).toBe(true)
    fireEvent.click(screen.getByRole('button', { name: /próximo ponto/i }))
    expect(onNext).toHaveBeenCalledTimes(1)
  })
})

function FakeGridRow({ rowIndex }: { rowIndex: number }) {
  const report = useReportBenchActivePoint()
  return (
    <input
      aria-label={`Ponto ${rowIndex + 1}`}
      onFocus={() => report({ fieldKey: 'pontos', rowIndex })}
    />
  )
}

function ActiveReadout() {
  const point = useBenchActivePoint()
  return <p>{point ? `ativo ${point.fieldKey}#${point.rowIndex}` : 'nenhum'}</p>
}

function Bench() {
  const [activePoint, setActivePoint] = useState<BenchActivePoint | null>(null)
  const value = useMemo(
    () => ({ activePoint, reportActivePoint: setActivePoint }),
    [activePoint],
  )
  return (
    <BenchActivePointContext.Provider value={value}>
      <FakeGridRow rowIndex={0} />
      <FakeGridRow rowIndex={2} />
      <ActiveReadout />
    </BenchActivePointContext.Provider>
  )
}

describe('the active-point contract', () => {
  it('lets the grid report the focused row to the bench', () => {
    render(<Bench />)
    expect(screen.getByText('nenhum')).toBeTruthy()
    fireEvent.focus(screen.getByLabelText('Ponto 3'))
    expect(screen.getByText('ativo pontos#2')).toBeTruthy()
  })

  it('is a no-op outside the bench', () => {
    render(<FakeGridRow rowIndex={1} />)
    expect(() =>
      fireEvent.focus(screen.getByLabelText('Ponto 2')),
    ).not.toThrow()
  })
})
