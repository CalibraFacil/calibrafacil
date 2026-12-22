import { describe, expect, it } from 'vitest'

import {
  completeCurveFit,
  curveFitForEditing,
  newCurveFit,
} from './curve-fit-forms'

describe('the fitted curves of the method editor', () => {
  it('starts a new curve with no degree, no choice of how y enters and no choice of the constant term, so none is chosen silently, and does not save it until they are chosen', () => {
    const fresh = newCurveFit(
      [],
      [{ key: 'pontos', label: 'Pontos', type: 'table', required: true }],
    )
    expect(fresh).toMatchObject({
      key: 'curva_1',
      tableKey: 'pontos',
      degree: '',
      uncertainty: null,
      intercept: null,
    })
    expect(completeCurveFit(fresh)).toBeNull()
    expect(
      completeCurveFit({
        ...fresh,
        x: { kind: 'column', columnKey: 'indicacao' },
        y: { kind: 'model', key: 'erro_indicacao' },
        uncertainty: 'stated',
        degree: '1',
        intercept: false,
        evaluateAt: '10; 20',
        sharedQuantities: ['m_ref'],
      }),
    ).toEqual({
      key: 'curva_1',
      label: '',
      tableKey: 'pontos',
      x: { kind: 'column', columnKey: 'indicacao' },
      y: { kind: 'model', key: 'erro_indicacao' },
      uncertainty: 'stated',
      degree: 1,
      intercept: false,
      evaluateAt: ['10', '20'],
      coverageProbability: '0.9545',
      degreesOfFreedomRule: 'truncated',
      sharedQuantities: ['m_ref'],
      reporting: { includeInCertificate: true },
    })
  })

  it('reads a stored curve back as it was saved', () => {
    const stored = {
      key: 'aproximacao_erro',
      label: 'Erro aproximado',
      tableKey: 'pontos_pesagem',
      x: { kind: 'column' as const, columnKey: 'indicacao' },
      y: { kind: 'model' as const, key: 'erro_indicacao' },
      uncertainty: 'stated' as const,
      degree: 1,
      intercept: false,
      coverageProbability: '0.9545',
      degreesOfFreedomRule: 'truncated' as const,
      sharedQuantities: ['m_ref', 'dm_B'],
      xUnit: 'g',
      outputUnit: 'g',
      reporting: { includeInCertificate: true },
    }
    expect(completeCurveFit(curveFitForEditing(stored))).toEqual(stored)
  })
})
