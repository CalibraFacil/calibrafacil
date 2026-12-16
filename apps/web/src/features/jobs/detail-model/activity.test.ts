import { describe, expect, it } from 'vitest'

import type { JobActivityEntry } from '@calibra-facil/contracts'

import { buildJobActivityItems, jobActivityFactText } from './activity'

function entry(overrides: Partial<JobActivityEntry>): JobActivityEntry {
  return {
    id: 1,
    chainSeq: 4,
    action: 'amendment_started',
    performedAt: '2026-06-10T12:00:00.000Z',
    actor: { id: 'u1', name: 'Ana' },
    reason: 'Erro de digitação no certificado',
    status: null,
    changes: [],
    changedFields: [],
    facts: [{ key: 'amendment_opened', amendmentCode: 'CAL-2026-0055' }],
    channel: null,
    certificateInputSha256: null,
    signed: null,
    commentId: null,
    ...overrides,
  }
}

describe('job activity (QA-042)', () => {
  it('quotes only the person’s reason and renders the server facts on the client', () => {
    const [item] = buildJobActivityItems({
      activity: {
        data: [entry({})],
        chain: { state: 'intact', links: 1, firstBreakSeq: null },
      },
      comments: [],
      job: { status: 'APPROVED' },
    })

    expect(item).toMatchObject({
      kind: 'event',
      quote: 'Erro de digitação no certificado',
      note: 'Retificação CAL-2026-0055 aberta: o certificado original segue válido até a emissão da retificação',
    })
  })

  it('names every submission fact', () => {
    expect(
      [
        jobActivityFactText({ key: 'environment_out_of_limits' }),
        jobActivityFactText({
          key: 'submitted_scope',
          verdict: 'outside',
          belowCmc: true,
        }),
        jobActivityFactText({ key: 'backdated', days: 1 }),
        jobActivityFactText({ key: 'backdated', days: 10 }),
        jobActivityFactText({
          key: 'render_abandoned',
          trigger: 'stuck-render',
          minutes: 15,
        }),
      ],
    ).toEqual([
      'Enviado com condições ambientais fora dos limites',
      'Enviado com incerteza menor que a CMC: fora do escopo da acreditação',
      'Registro retroativo (1 dia)',
      'Registro retroativo (10 dias)',
      'A geração não foi concluída em 15 min e não há trabalho de geração pendente na fila. Envie o certificado para aprovação novamente.',
    ])
  })
})
