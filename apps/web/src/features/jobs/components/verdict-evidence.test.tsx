// @vitest-environment jsdom

import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, render, screen, within } from '@testing-library/react'
import type { ReactNode } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { buildJobDetail } from '@calibra-facil/contracts/fixtures'

import type { JobVerdict } from '@/features/jobs/detail-model'
import { buildJobReviewModel } from '@/features/jobs/detail-model'

vi.mock('@tanstack/react-router', () => ({
  Link: ({ children }: { children?: ReactNode }) => <a>{children}</a>,
}))

vi.mock('@/features/methods/runtime/math-runtime', () => ({
  normalizeMethodValidations: (validations: unknown) =>
    Array.isArray(validations) ? validations : [],
}))

vi.mock('@/features/review/queries', () => ({
  useLastApprovedCalibration: () => ({
    isLoading: false,
    error: null,
    previous: null,
    previousDetail: null,
  }),
}))

import { CalibrationEvidence } from '@/features/review/components/calibration-evidence'
import { VERDICT_PRESENTATION } from '../verdict-presentation'
import { JobVerdictSummary } from './job-record-evidence'
import { VerdictFacts, VerdictRow, decisionRuleText } from './verdict-evidence'

afterEach(cleanup)

function verdict(overrides: Partial<JobVerdict> = {}): JobVerdict {
  return {
    level: 'conforme',
    pointsTotal: 0,
    pointsWithin: 0,
    pointsOutOfTolerance: 0,
    pointsConditional: 0,
    pointDecisions: [],
    decisionRule: null,
    criteriaTotal: 0,
    criteriaPassed: 0,
    criteriaFailed: 0,
    criteriaWarning: 0,
    environment: 'unknown',
    standardsCount: 0,
    hasData: false,
    hasResults: false,
    expandedUncertainty: null,
    coverageFactor: null,
    ...overrides,
  }
}

function factsOf(container: HTMLElement) {
  const heading = within(container).getByText('Evidência do veredito')
  const section = heading.closest('section')
  if (!section) throw new Error('no facts section')
  return section
}

describe('verdict row (spec §7.1 #9)', () => {
  it('draws the verdict as a status badge and the evidence as plain rows, never tiles', () => {
    const { container } = render(
      <>
        <VerdictRow
          verdict={verdict({
            level: 'nao_conforme',
            expandedUncertainty: '±0,12 g',
            coverageFactor: 'k = 2,00',
          })}
          decisionRule={null}
          headingId="v"
        />
        <VerdictFacts
          verdict={verdict({
            pointsTotal: 5,
            pointsWithin: 3,
            pointsOutOfTolerance: 2,
            criteriaTotal: 2,
            criteriaPassed: 1,
            criteriaFailed: 1,
            environment: 'out',
          })}
          environment="21,4 °C · 48 %UR"
        />
      </>,
    )
    const row = screen.getByRole('region', { name: 'Veredito de conformidade' })
    expect(within(row).getByText('Não conforme')).toBeTruthy()
    expect(within(row).getByText('±0,12 g')).toBeTruthy()
    expect(within(row).getByText('k = 2,00')).toBeTruthy()
    expect(row.textContent).toContain('vale a aceitação simples')

    const facts = factsOf(container)
    expect(facts.textContent).toContain('3/5')
    expect(facts.textContent).toContain('2 fora da tolerância')
    expect(facts.textContent).toContain('1 reprovado')
    expect(facts.textContent).toContain('Fora dos limites')
    expect(facts.textContent).toContain('21,4 °C · 48 %UR')
    expect(facts.textContent).toContain('Nenhum padrão rastreável')
    // The tile strip this replaces: no stat tile, no tinted surface.
    expect(container.querySelector('[data-slot="signal-tile"]')).toBeNull()
    expect(container.querySelector('[class*="bg-status-"]')).toBeNull()
  })

  it("names the rule: the method's statement, else the declared kind, else none", () => {
    const withStatement = buildJobDetail()
    withStatement.methodSnapshot = {
      ...withStatement.methodSnapshot,
      certificateContent: {
        ...withStatement.methodSnapshot.certificateContent,
        decisionRuleStatement: '  Aceitação com banda de guarda w = U.  ',
      },
    }
    expect(
      decisionRuleText(withStatement, { decisionRule: 'simple_acceptance' }),
    ).toBe('Aceitação com banda de guarda w = U.')

    const bare = buildJobDetail()
    bare.methodSnapshot = {
      ...bare.methodSnapshot,
      certificateContent: undefined,
    }
    expect(decisionRuleText(bare, { decisionRule: null })).toBeNull()
    expect(
      decisionRuleText(bare, { decisionRule: 'simple_acceptance' }),
    ).not.toBeNull()
  })

  it('shows the same verdict in Decisões and on the record', () => {
    const job = buildJobDetail({ status: 'REVIEW' })
    const review = buildJobReviewModel(job)
    const client = new QueryClient()
    const presentation = VERDICT_PRESENTATION[review.verdict.level]

    const decisoes = render(
      <QueryClientProvider client={client}>
        <CalibrationEvidence job={job} review={review} organizationId="org-1" />
      </QueryClientProvider>,
    )
    const decisoesRow = within(decisoes.container).getByRole('region', {
      name: 'Veredito de conformidade',
    })
    // Decisões keeps its unboxed facts list: rows and hairlines, no card.
    const decisoesList = factsOf(decisoes.container).querySelector(
      'dl',
    )?.className
    expect(decisoesList).toContain('border-0')
    expect(decisoesList).toContain('shadow-none')
    const decisoesText = decisoesRow.textContent ?? ''
    expect(decisoesText).toContain(presentation.label)
    decisoes.unmount()

    // The record draws the same verdict (one model, `decidePoint` under the
    // method's rule) as its badge, sentence and hero readout.
    const record = render(
      <JobVerdictSummary
        job={job}
        verdict={review.verdict}
        pointResults={null}
      />,
    )
    const recordRow = within(record.container).getByRole('region', {
      name: 'Veredito de conformidade',
    })
    expect(within(recordRow).getByText(presentation.label)).toBeTruthy()
    if (review.verdict.expandedUncertainty) {
      const [value] = review.verdict.expandedUncertainty.split(' ')
      expect(recordRow.textContent).toContain(value)
      expect(decisoesText).toContain(value)
    }
    if (review.verdict.coverageFactor) {
      expect(recordRow.textContent).toContain(review.verdict.coverageFactor)
    }
  })
})
