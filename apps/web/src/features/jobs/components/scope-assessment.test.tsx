// @vitest-environment jsdom

import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'

import {
  ScopeAssessmentPanel,
  scopeAssessmentReasons,
  type ScopeAssessmentView,
} from './scope-assessment'

const outsidePoint = {
  kind: 'out_of_scope',
  pointValue: 2000,
  pointUnit: 'g',
  reportedU: null,
  cmcValue: null,
  cmcUnit: null,
}

const belowCmc = {
  kind: 'u_below_cmc',
  pointValue: 100,
  pointUnit: 'g',
  reportedU: '0.004',
  cmcValue: '0.01',
  cmcUnit: 'g',
}

function view(overrides: Partial<ScopeAssessmentView>): ScopeAssessmentView {
  return {
    verdict: 'inside',
    status: 'PASS',
    findings: [],
    pointsTotal: 3,
    ...overrides,
  }
}

describe('ScopeAssessmentPanel', () => {
  afterEach(cleanup)

  it('says inside, outside or partly outside, and why', () => {
    const { rerender } = render(
      <ScopeAssessmentPanel assessment={view({})} bodyCode="cgcre" />,
    )
    expect(screen.getByText('Dentro do escopo da acreditação')).toBeTruthy()

    rerender(
      <ScopeAssessmentPanel
        assessment={view({
          verdict: 'partly_outside',
          status: 'OUT_OF_SCOPE',
          findings: [outsidePoint],
        })}
        bodyCode="cgcre"
      />,
    )
    expect(
      screen.getByText('Parte dos pontos fora do escopo da acreditação'),
    ).toBeTruthy()
    expect(screen.getByText(/Com a Cgcre/)).toBeTruthy()
    expect(screen.getByText(/nenhuma linha do escopo cobre/)).toBeTruthy()
  })

  it('names the stated uncertainty below the CMC as the reason', () => {
    const [reason] = scopeAssessmentReasons(
      view({ verdict: 'outside', status: 'U_BELOW_CMC', findings: [belowCmc] }),
    )
    expect(reason).toContain('menor que a CMC')
  })

  it('says why a point stated at another probability was not compared', () => {
    const [reason] = scopeAssessmentReasons(
      view({
        verdict: 'unverified',
        status: 'NOT_EVALUATED',
        findings: [
          {
            kind: 'not_evaluated',
            reason: 'coverage_probability',
            coveragePercent: '99',
            pointValue: 100,
            pointUnit: 'g',
            reportedU: null,
            cmcValue: null,
            cmcUnit: null,
          },
        ],
      }),
    )
    expect(reason).toContain('aproximadamente 99 %')
    expect(reason).toContain('aproximadamente 95 %')
  })

  it('tells a laboratory without accreditation that the certificate makes no claim', () => {
    render(
      <ScopeAssessmentPanel
        assessment={view({ verdict: 'not_accredited', status: null })}
        bodyCode={null}
      />,
    )
    expect(screen.getByText('Sem acreditação')).toBeTruthy()
  })

  it('never calls anything "rastreável"', () => {
    const { container } = render(
      <ScopeAssessmentPanel
        assessment={view({
          verdict: 'outside',
          status: 'NO_SCOPE_LINES',
        })}
        bodyCode="cgcre"
      />,
    )
    expect(container.textContent?.toLowerCase()).not.toContain('rastreáv')
  })
})
