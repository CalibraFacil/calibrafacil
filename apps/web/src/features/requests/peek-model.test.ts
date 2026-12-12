import { describe, expect, it } from 'vitest'

import { roleCan } from '@/components/list/peek-access'

import { requestNextStep, requestStages } from './peek-model'

const operator = roleCan('operator')

describe('request peek model', () => {
  it('follows the request machine, current stage marked', () => {
    expect(
      requestStages({ status: 'UNDER_REVIEW', rejectionReason: null }).map(
        (stage) => `${stage.label}:${stage.state}`,
      ),
    ).toEqual([
      'Pendente:done',
      'Em análise:current',
      'Aprovada:todo',
      'Convertida:todo',
    ])
    expect(
      requestStages({ status: 'CONVERTED', rejectionReason: null }).every(
        (stage) => stage.state === 'done',
      ),
    ).toBe(true)
  })

  it('ends a rejection at the decision, with its reason', () => {
    const stages = requestStages({
      status: 'REJECTED',
      rejectionReason: 'Fora do escopo',
    })
    expect(stages[2]).toMatchObject({
      label: 'Recusada',
      state: 'blocked',
      reason: 'Recusada: Fora do escopo',
    })
    expect(stages[3]?.state).toBe('todo')
  })

  it('names the next decision without running it', () => {
    expect(
      requestNextStep({ status: 'APPROVED', items: [] }, operator),
    ).toEqual({
      sentence: 'Próximo: converter os instrumentos em calibrações.',
      actionLabel: 'Converter em calibrações',
    })
    expect(
      requestNextStep({ status: 'REJECTED', items: [] }, operator).actionLabel,
    ).toBeUndefined()
  })

  it('gives a member (read-only) no triage or conversion button, and says why', () => {
    const member = roleCan('member')
    expect(requestNextStep({ status: 'PENDING', items: [] }, member)).toEqual({
      sentence: 'Próximo: analisar o pedido e os instrumentos.',
      blockedReason: 'Seu papel não permite triar solicitações.',
    })
    expect(
      requestNextStep({ status: 'UNDER_REVIEW', items: [] }, member)
        .actionLabel,
    ).toBeUndefined()
    expect(requestNextStep({ status: 'APPROVED', items: [] }, member)).toEqual({
      sentence: 'Próximo: converter os instrumentos em calibrações.',
      blockedReason: 'Seu papel não permite converter solicitações.',
    })
  })
})
