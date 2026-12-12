import { describe, expect, it } from 'vitest'

import { formatReportedReviewValue, reportedResultKinds } from './display'
import type { ReviewFormula } from './types'

/** The budget formulas of CAL-2026-0093's method (NAWI, Welch–Satterthwaite). */
const FORMULAS: ReviewFormula[] = [
  {
    outputKey: 'u_repetibilidade',
    expression: 'desvio_padrao',
    unit: 'g',
    reporting: { role: 'uncertainty_component' },
  },
  {
    outputKey: 'u_combinada',
    expression: 'sqrt(u_repetibilidade ^ 2 + u_res_zero ^ 2)',
    unit: 'g',
    reporting: { role: 'uncertainty_component' },
  },
  {
    outputKey: 'veff',
    expression:
      'if_zero(u_repetibilidade, 1000000000, (u_combinada ^ 4) / ((u_repetibilidade ^ 4) / 4))',
    reporting: { role: 'auxiliary' },
  },
  {
    outputKey: 'fator_k',
    expression:
      'if_zero(u_repetibilidade, 2, student_t_inverse_2t(0.0455, veff))',
    reporting: { role: 'coverage_factor' },
  },
  {
    outputKey: 'u_expandida',
    expression: 'fator_k * u_combinada',
    unit: 'g',
    reporting: { role: 'expanded_uncertainty' },
  },
]

describe('the uncertainty budget as the record lists it', () => {
  const kinds = reportedResultKinds(FORMULAS)

  it('knows U, u_c and ν_eff by the method roles, nothing else', () => {
    expect(Object.fromEntries(kinds)).toEqual({
      u_expandida: 'expanded_uncertainty',
      u_combinada: 'combined_uncertainty',
      veff: 'effective_dof',
    })
  })

  it('prints ν_eff truncated, the ν k was computed with (138, not 138,74 or 139)', () => {
    expect(
      formatReportedReviewValue(
        [
          '138.741287691084',
          '241.0325947404267',
          '40972.10211211111',
          '285944.169545989',
          '10110814.30216711',
        ],
        kinds.get('veff'),
      ),
    ).toBe('138; 241; 40972; 285944; ∞')
  })

  it('prints U at two significant digits with its zeros', () => {
    expect(
      formatReportedReviewValue(
        ['0.00021904478702420659', '0.0008998411255682143'],
        kinds.get('u_expandida'),
        'g',
      ),
    ).toBe('0,00022; 0,00090 g')
  })

  it('prints u_c one digit past U, so k·u_c reproduces U', () => {
    // 2,02 × 0,000109 = 0,000220 → U 0,00022. Three significant digits, the
    // zero kept: the engine-digit list printed "0,00045", one digit short.
    expect(
      formatReportedReviewValue(
        ['0.00010853040664563396', '0.00044990628653828195'],
        kinds.get('u_combinada'),
        'g',
      ),
    ).toBe('0,000109; 0,000450 g')
  })

  it("leaves every other output with the engine's digits", () => {
    expect(kinds.get('fator_k')).toBeUndefined()
    expect(formatReportedReviewValue(['2.01828'], undefined)).toBe('2,01828')
    expect(formatReportedReviewValue(null, kinds.get('veff'))).toBe('-')
  })
})
