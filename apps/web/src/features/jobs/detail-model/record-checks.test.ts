import { describe, expect, it } from 'vitest'

import {
  buildRecordChecks,
  engineDiagnosticsCount,
  standardValidity,
} from './record-checks'
import type { ReviewStandardSnapshot } from './types'

const NOW = new Date('2026-12-11T15:00:00.000Z')

const STANDARD: ReviewStandardSnapshot = {
  id: 1,
  name: 'Jogo de Pesos Padrão E2',
  certificateNumber: 'LRM-0412/26',
  calibrationDate: '2026-08-13T00:00:00.000Z',
  nextCalibrationDate: '2027-08-13T00:00:00.000Z',
  uncertainty: null,
  uncertaintyUnit: null,
  coverageFactor: 2,
}

describe('standard validity', () => {
  it('judges a performed calibration at its date, not today', () => {
    expect(
      standardValidity(
        { nextCalibrationDate: '2026-12-21T00:00:00.000Z' },
        { performedAt: '2026-12-04T15:30:00.000Z', now: NOW },
      ),
    ).toEqual({ label: 'válido até 21/12/2026', tone: 'neutral', valid: true })
    expect(
      standardValidity(
        { nextCalibrationDate: '2026-12-01T00:00:00.000Z' },
        { performedAt: '2026-12-04T15:30:00.000Z', now: NOW },
      ),
    ).toMatchObject({ tone: 'critical', valid: false })
  })

  it('flags a standard that expires soon on a job not yet performed (the draft signal)', () => {
    expect(
      standardValidity(
        { nextCalibrationDate: '2026-12-21T00:00:00.000Z' },
        { now: NOW },
      ),
    ).toEqual({
      label: 'vence em 21/12/2026 (10 dias)',
      tone: 'warning',
      valid: true,
    })
    expect(
      standardValidity(
        { nextCalibrationDate: '2026-12-10T00:00:00.000Z' },
        { now: NOW },
      ),
    ).toMatchObject({ tone: 'critical', valid: false })
    expect(
      standardValidity(
        { nextCalibrationDate: '2027-08-13T00:00:00.000Z' },
        { now: NOW },
      ),
    ).toMatchObject({ tone: 'neutral', valid: true })
  })

  it('never assumes a standard without an expiry is valid', () => {
    expect(standardValidity({ nextCalibrationDate: null })).toMatchObject({
      valid: false,
      label: 'sem validade registrada',
    })
  })
})

describe('the checks the decision card summarizes', () => {
  const base = {
    hasData: true,
    hasResults: true,
    pointsCount: 5,
    formulasCount: 12,
    engineVersion: '0.6.0',
    diagnosticsCount: 0,
    standards: [STANDARD],
    performedAt: '2026-12-08T19:30:00.000Z',
    environment: 'within' as const,
    environmentText: '22,0 °C · 53 %UR · 1.014 hPa',
    acceptanceItems: [],
    scopeWarnings: [],
  }

  it('the review record: four checks, all ok', () => {
    const checks = buildRecordChecks(base)
    expect(checks.map((check) => [check.id, check.tone])).toEqual([
      ['readings', 'ok'],
      ['results', 'ok'],
      ['standards', 'ok'],
      ['environment', 'ok'],
    ])
    expect(checks[1]?.detail).toBe(
      '12 fórmulas · Motor GUM 0.6.0 · sem diagnósticos',
    )
    expect(checks[2]?.detail).toBe('LRM-0412/26 · válido até 13/08/2027')
  })

  it('a finding is never summarized as ok', () => {
    const checks = buildRecordChecks({
      ...base,
      diagnosticsCount: 2,
      standards: [],
      environment: 'out',
      acceptanceItems: [
        {
          key: 'c1',
          message: 'Erro máximo excedido',
          severity: 'error',
          status: 'error',
        },
      ],
      scopeWarnings: [
        {
          key: 'scope-compliance',
          message: 'Ponto fora do escopo acreditado (CMC).',
          severity: 'warning',
          status: 'warning',
        },
      ],
    })
    expect(checks.map((check) => [check.id, check.tone])).toEqual([
      ['readings', 'ok'],
      ['results', 'warning'],
      ['standards', 'critical'],
      ['environment', 'warning'],
      ['criteria', 'critical'],
      ['scope', 'warning'],
    ])
  })

  it('reads the engine diagnostics stored with the results', () => {
    expect(
      engineDiagnosticsCount({
        __compiledExecution: { diagnostics: [{ code: 'x' }] },
      }),
    ).toBe(1)
    expect(engineDiagnosticsCount({})).toBe(0)
    expect(engineDiagnosticsCount(null)).toBe(0)
  })
})
