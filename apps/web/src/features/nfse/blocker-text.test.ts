import { describe, expect, it } from 'vitest'

import { cannotIssueBlockers, nfseBlockerText } from './blocker-text'

class ApiErrorLike extends Error {
  constructor(readonly payload: unknown) {
    super('A NFS-e não pode ser emitida: resolva as pendências da lista.')
  }
}

describe('NFS-e blockers (QA-042)', () => {
  it('builds the sentence on the client from the code and its values', () => {
    expect(
      nfseBlockerText({ code: 'ibscbs_settings_incomplete', gaps: ['nbs'] }),
    ).toContain('(falta o código NBS, nos códigos fiscais do serviço)')
    expect(
      nfseBlockerText({
        code: 'erp_issues_notes',
        erpName: 'Conta Azul',
        scope: 'unit',
        unitName: 'Filial Sul',
      }),
    ).toMatch(/^As cobranças da unidade Filial Sul vão para o Conta Azul/)
    expect(
      nfseBlockerText({
        code: 'place_municipality_unknown',
        servicePlace: 'customer',
      }),
    ).toMatch(/^O município do cliente não foi reconhecido/)
  })

  it('reads the blockers a refused preparation carries', () => {
    const error = new ApiErrorLike({
      code: 'nfse_cannot_issue',
      details: { blockers: [{ code: 'competence_after_issue' }] },
    })
    expect(cannotIssueBlockers(error)).toEqual([
      { code: 'competence_after_issue' },
    ])
    expect(cannotIssueBlockers(new Error('boom'))).toEqual([])
    expect(
      cannotIssueBlockers(
        new ApiErrorLike({ code: 'nfse_cannot_issue', details: {} }),
      ),
    ).toEqual([])
  })
})
