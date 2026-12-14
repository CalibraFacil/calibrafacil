import { describe, expect, it } from 'vitest'

import {
  buildJobApprovalInput,
  isJobApprovalBlockedByEnvironment,
} from './approval-model'

describe('job approval model', () => {
  it('builds the certificate issuance approval payload', () => {
    expect(
      buildJobApprovalInput('  Condicoes aceitas pelo responsavel  '),
    ).toEqual({
      reason: 'Aprovado',
      environmentalJustification: 'Condicoes aceitas pelo responsavel',
    })
    expect(buildJobApprovalInput('   ')).toEqual({
      reason: 'Aprovado',
      environmentalJustification: undefined,
    })
  })

  it('requires an environmental justification before approval when limits failed', () => {
    expect(
      isJobApprovalBlockedByEnvironment(
        {
          environmentalSnapshot: {
            withinLimits: false,
            outOfLimitsJustification: null,
          },
        },
        '',
      ),
    ).toBe(true)

    expect(
      isJobApprovalBlockedByEnvironment(
        {
          environmentalSnapshot: {
            withinLimits: false,
            outOfLimitsJustification: null,
          },
        },
        'Aprovado por avaliacao tecnica',
      ),
    ).toBe(false)

    expect(
      isJobApprovalBlockedByEnvironment(
        {
          environmentalSnapshot: {
            withinLimits: false,
            outOfLimitsJustification: 'Justificado na execucao',
          },
        },
        '',
      ),
    ).toBe(false)
  })

  describe('REQ-APPR-001 environment gate blocks/allows correctly', () => {
    it('blocks ONLY when out-of-limits AND no justification anywhere (both directions)', () => {
      expect(
        isJobApprovalBlockedByEnvironment(
          {
            environmentalSnapshot: {
              withinLimits: false,
              outOfLimitsJustification: null,
            },
          },
          '',
        ),
      ).toBe(true)

      expect(
        isJobApprovalBlockedByEnvironment(
          {
            environmentalSnapshot: {
              withinLimits: true,
              outOfLimitsJustification: null,
            },
          },
          '',
        ),
      ).toBe(false)

      expect(
        isJobApprovalBlockedByEnvironment(
          {
            environmentalSnapshot: {
              withinLimits: true,
              outOfLimitsJustification: null,
            },
          },
          'Texto qualquer',
        ),
      ).toBe(false)
    })

    it('treats whitespace-only typed justification as absent (boundary)', () => {
      expect(
        isJobApprovalBlockedByEnvironment(
          {
            environmentalSnapshot: {
              withinLimits: false,
              outOfLimitsJustification: null,
            },
          },
          '   \t  ',
        ),
      ).toBe(true)

      expect(
        isJobApprovalBlockedByEnvironment(
          {
            environmentalSnapshot: {
              withinLimits: false,
              outOfLimitsJustification: null,
            },
          },
          'x',
        ),
      ).toBe(false)
    })

    it('never blocks when there is no environmental snapshot to evaluate', () => {
      expect(isJobApprovalBlockedByEnvironment(null, '')).toBe(false)
      expect(isJobApprovalBlockedByEnvironment({}, '')).toBe(false)
      expect(
        isJobApprovalBlockedByEnvironment({ environmentalSnapshot: null }, ''),
      ).toBe(false)
    })

    it('does not block when withinLimits is unknown (null/undefined snapshot fields)', () => {
      expect(
        isJobApprovalBlockedByEnvironment(
          {
            environmentalSnapshot: {
              withinLimits: null,
              outOfLimitsJustification: 'Justificado',
            },
          },
          '',
        ),
      ).toBe(false)

      expect(
        isJobApprovalBlockedByEnvironment(
          {
            environmentalSnapshot: {
              withinLimits: null,
              outOfLimitsJustification: null,
            },
          },
          '',
        ),
      ).toBe(true)
    })
  })

  describe('REQ-APPR-002 approval payload includes justification only when present', () => {
    it('includes the trimmed justification when the operator typed one', () => {
      expect(
        buildJobApprovalInput('  Ambiente avaliado pelo signatario  '),
      ).toEqual({
        reason: 'Aprovado',
        environmentalJustification: 'Ambiente avaliado pelo signatario',
      })
    })

    it('omits the justification (undefined) for empty / whitespace-only input', () => {
      expect(buildJobApprovalInput('')).toEqual({
        reason: 'Aprovado',
        environmentalJustification: undefined,
      })
      expect(buildJobApprovalInput('   \t ')).toEqual({
        reason: 'Aprovado',
        environmentalJustification: undefined,
      })
      expect(
        buildJobApprovalInput('').environmentalJustification,
      ).toBeUndefined()
    })
  })
})
