// @vitest-environment jsdom

import { cleanup, render, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'

import { BenchResultRail } from './bench-result-rail'
import type { BenchPointReadout } from './bench-model'

afterEach(cleanup)

function renderRail(
  overrides: Partial<Parameters<typeof BenchResultRail>[0]> = {},
) {
  render(
    <BenchResultRail
      readout={null}
      pointCount={3}
      hasPoints
      decisionRule={null}
      criteria={[]}
      standards={[]}
      environment={{ summary: null, warnings: [] }}
      {...overrides}
    />,
  )
}

const pointResult = (
  overrides: Partial<BenchPointReadout> = {},
): BenchPointReadout => ({
  title: 'Ponto 2 · 200 g',
  waiting: false,
  value: { label: 'Erro', text: '+0,004', unit: 'g' },
  uncertainty: { value: '0,012', unit: 'g', k: '2,00' },
  budget: [],
  ...overrides,
})

describe('BenchResultRail', () => {
  it('shows the point, its error, U and k, and the verdict in words', () => {
    renderRail({
      readout: pointResult({
        decision: {
          tone: 'warning',
          label: 'Indeterminado (zona de guarda)',
          detail: 'margem +0,010 g · U 0,012 g',
          source: 'margin',
        },
      }),
      decisionRule: 'Aceitação com banda de guarda w = U',
    })
    const group = screen.getByRole('group', {
      name: 'Ponto 2 · 200 g · prévia',
    })
    expect(within(group).getByText('+0,004')).toBeTruthy()
    expect(within(group).getByText('U = 0,012 g')).toBeTruthy()
    expect(within(group).getByText('k = 2,00')).toBeTruthy()
    expect(
      within(group).getByText('Indeterminado (zona de guarda)'),
    ).toBeTruthy()
    expect(within(group).getByText('margem +0,010 g · U 0,012 g')).toBeTruthy()
    expect(
      within(group).getByText('Aceitação com banda de guarda w = U'),
    ).toBeTruthy()
    expect(
      screen.getByText('Prévia: o resultado oficial é recalculado no envio.'),
    ).toBeTruthy()
  })

  it('keeps a pass/fail verdict when the method has no main value for the point', () => {
    renderRail({
      readout: pointResult({
        value: undefined,
        uncertainty: undefined,
        decision: {
          tone: 'critical',
          label: 'Não conforme',
          source: 'verdict',
        },
      }),
    })
    const group = screen.getByRole('group', {
      name: 'Ponto 2 · 200 g · prévia',
    })
    expect(within(group).getByText('Não conforme')).toBeTruthy()
    expect(
      screen.queryByText('O método não calcula um resultado por ponto.'),
    ).toBeNull()
  })

  it('explains an indeterminate preview in words', () => {
    renderRail({
      readout: pointResult({
        decision: {
          tone: 'warning',
          label: 'Indeterminado',
          note: 'O método informou “Conforme (fora da zona de guarda)”, um veredito que a prévia não interpreta.',
          source: 'verdict',
        },
      }),
    })
    expect(
      screen.getByText(
        /O método informou “Conforme \(fora da zona de guarda\)”/,
      ),
    ).toBeTruthy()
  })

  it('shows each standard with its validity, and says when none is known', () => {
    renderRail({
      standards: [
        {
          id: 1,
          name: 'Massa 1 kg',
          certificateNumber: 'RBC-123',
          validThrough: '2027-03-12',
          problem: null,
        },
        {
          id: 2,
          name: 'Massa 2 kg (arquivada)',
          certificateNumber: '',
          validThrough: null,
          problem: null,
        },
        {
          id: 3,
          name: 'Massa 5 kg',
          certificateNumber: 'RBC-9',
          validThrough: '2026-01-01',
          problem: 'not_accepted',
        },
      ],
    })
    expect(screen.getByText('Válido até 12/03/2027')).toBeTruthy()
    expect(screen.getByText('Validade não informada')).toBeTruthy()
    expect(
      screen.getByText('Não aceito no envio · válido até 01/01/2026'),
    ).toBeTruthy()
    expect(screen.queryByText(/—/)).toBeNull()
  })
})
