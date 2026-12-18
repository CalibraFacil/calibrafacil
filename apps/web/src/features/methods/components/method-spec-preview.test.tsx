// @vitest-environment jsdom

import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'

import { MethodSpecPreview, type MethodSpec } from './method-spec-preview'

afterEach(cleanup)

const formulaSpec: MethodSpec = {
  dataFields: [
    {
      key: 'm_ref',
      label: 'Massa de referência',
      type: 'number',
      unit: 'g',
      required: true,
    },
  ],
  formulas: [
    {
      outputKey: 'erro',
      label: 'Erro de indicação',
      expression: 'indicacao - m_ref',
      unit: 'g',
      reporting: { role: 'primary_result' },
    },
  ],
  validations: [
    {
      leftExpression: 'abs(erro)',
      operator: '<=',
      rightExpression: 'tolerancia',
      message: 'Fora da tolerância',
      severity: 'error',
    },
  ],
  uncertaintyParams: [
    {
      name: 'u_resolucao',
      value: 0.01,
      distribution: 'rectangular',
      degreesOfFreedom: 50,
    },
  ],
  certificateContent: {
    procedureCode: 'POP-001',
    referenceStandards: ['EURAMET cg-18'],
    sections: [{ kind: 'bullets', items: ['nota'] }],
  },
}

const emptySpec: MethodSpec = {
  dataFields: [],
  formulas: [],
  validations: [],
  uncertaintyParams: [],
  certificateContent: null,
}

const measurementModelSpec: MethodSpec = {
  dataFields: [
    { key: 'I_L', label: 'Pesagem cheia', type: 'number', unit: 'g' },
  ],
  formulas: [],
  measurementModels: [
    {
      key: 'volume_v0',
      label: 'Volume a 20 °C (V₀)',
      measurand: 'V0',
      expression: '(I_L - I_E) / (rho_w - rho_a)',
      outputUnit: 'mL',
    },
  ],
  validations: [],
  uncertaintyParams: [],
  certificateContent: null,
}

describe('MethodSpecPreview', () => {
  it('renders a formula-based spec: fields, formulas, criteria, uncertainty, certificate', () => {
    render(<MethodSpecPreview method={formulaSpec} />)

    expect(screen.getByText('Campos de entrada')).toBeTruthy()
    expect(screen.getAllByText('Massa de referência').length).toBeGreaterThan(0)
    expect(screen.getByText('Fórmulas')).toBeTruthy()
    expect(screen.getAllByText('Erro de indicação').length).toBeGreaterThan(0)
    expect(screen.getByText(/Resultado:/)).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Ver fórmulas' })).toBeTruthy()
    const expressions = [...document.querySelectorAll('code')].map(
      (code) => code.textContent,
    )
    expect(expressions).toContain('indicacao - Massa de referência')
    expect(expressions.join(' ')).not.toContain('m_ref')
    expect(expressions).toContain('abs(Erro de indicação) ≤ tolerancia')
    expect(screen.queryByText('Chave')).toBeNull()
    expect(document.querySelectorAll('[data-slot="badge"]')).toHaveLength(1)
    expect(screen.getByText('Critérios de aceitação')).toBeTruthy()
    expect(screen.getByText('Componentes de incerteza (tipo B)')).toBeTruthy()
    expect(screen.getByText('Conteúdo do certificado')).toBeTruthy()
    expect(screen.getByText('POP-001')).toBeTruthy()
    expect(screen.queryByText('Modelo de medição (GUM)')).toBeNull()
  })

  it('renders a truly empty spec gracefully (empty notes, no GUM block, no certificate panel)', () => {
    render(<MethodSpecPreview method={emptySpec} />)

    expect(screen.getByText('Nenhum campo de entrada definido.')).toBeTruthy()
    expect(screen.getByText('Nenhuma fórmula definida.')).toBeTruthy()
    expect(screen.getByText('Nenhum critério definido.')).toBeTruthy()
    expect(screen.queryByText('Componentes de incerteza (tipo B)')).toBeNull()
    expect(screen.queryByText('Modelo de medição (GUM)')).toBeNull()
    expect(screen.queryByText('Conteúdo do certificado')).toBeNull()
  })

  it('renders a GUM measurementModel as its own block (not "Nenhuma fórmula definida")', () => {
    render(<MethodSpecPreview method={measurementModelSpec} />)

    expect(screen.getByText('Modelo de medição (GUM)')).toBeTruthy()
    expect(screen.getByText('Volume a 20 °C (V₀)')).toBeTruthy()
    expect(document.querySelector('code')?.textContent).toBe(
      '(Pesagem cheia - I_E) / (rho_w - rho_a)',
    )
    expect(screen.queryByText('Nenhuma fórmula definida.')).toBeNull()
    expect(
      screen.getByText(
        'Sem fórmulas explícitas — resultado via modelo de medição (GUM) abaixo.',
      ),
    ).toBeTruthy()
  })

  it('shows a field symbol defined in its label, never the field key', () => {
    render(
      <MethodSpecPreview
        method={{
          ...emptySpec,
          dataFields: [
            {
              key: 'massa_convencional',
              label: 'Konventioneller Wägewert (m_ref)',
              type: 'number',
            },
          ],
          formulas: [
            {
              outputKey: 'erro',
              label: 'Messabweichung (E)',
              expression: 'indicacao - massa_convencional',
            },
          ],
        }}
      />,
    )

    expect(screen.getAllByText('Konventioneller Wägewert').length).toBe(2)
    expect(screen.queryByText('massa_convencional')).toBeNull()
    expect(document.querySelector('code')?.textContent).toBe('indicacao - mref')
    expect(screen.getByLabelText('Símbolos da fórmula').textContent).toContain(
      'Konventioneller Wägewert',
    )
  })

  it('shows a verification marker as a badge in the reader language', () => {
    render(
      <MethodSpecPreview
        method={{
          ...emptySpec,
          certificateContent: { procedureCode: '[PRÜFEN]' },
        }}
      />,
    )

    expect(screen.getByText('A verificar')).toBeTruthy()
    expect(screen.queryByText('[PRÜFEN]')).toBeNull()
  })
})
