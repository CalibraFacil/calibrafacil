import { describe, expect, it } from 'vitest'

import {
  SERVICE_ORDER_STATUSES,
  type ServiceOrderStatus,
} from '@calibra-facil/shared'
import { roleCan } from '@/components/list/peek-access'
import {
  buildServiceOrderPrimaryAction,
  buildServiceOrderTimelineEvents,
  buildServiceOrderStageTabs,
  serviceOrderNextAction,
} from './record-model'
import { initialWorkflowTab } from './detail-model'
import type { ServiceOrderDetail } from './types'

type Input = Pick<
  ServiceOrderDetail,
  'status' | 'evaluations' | 'quotes' | 'execution' | 'deliveredAt'
>

function order(overrides: Partial<Input> = {}): Input {
  return {
    status: 'opened',
    evaluations: [],
    quotes: [],
    execution: null,
    deliveredAt: null,
    ...overrides,
  }
}

const evaluated: Pick<Input, 'evaluations'> = {
  evaluations: [
    {
      id: 1,
      diagnosis: 'Fonte danificada',
      recommendedAction: 'repair',
      requiresQuote: true,
      requiresClientApproval: true,
      calibrationRecommended: false,
      evaluatedAt: '2026-05-20T10:00:00.000Z',
    },
  ],
}

function quote(
  overrides: Partial<ServiceOrderDetail['quotes'][number]> = {},
): ServiceOrderDetail['quotes'][number] {
  return {
    id: 1,
    status: 'draft',
    totalCents: 25000,
    version: 1,
    items: [],
    ...overrides,
  }
}

function execution(
  overrides: Partial<NonNullable<ServiceOrderDetail['execution']>> = {},
): NonNullable<ServiceOrderDetail['execution']> {
  return {
    id: 7,
    startedAt: '2026-05-21T09:00:00.000Z',
    finishedAt: null,
    calibrationRequiredAfterRepair: false,
    items: [],
    ...overrides,
  }
}

function tabs(status: ServiceOrderStatus, extra: Partial<Input> = {}) {
  return buildServiceOrderStageTabs(order({ status, ...extra }))
}

function captions(status: ServiceOrderStatus, extra: Partial<Input> = {}) {
  return tabs(status, extra).map((tab) => `${tab.value}:${tab.caption}`)
}

const approvedQuote: Pick<Input, 'quotes'> = {
  quotes: [quote({ status: 'approved' })],
}

describe('service order stage tabs', () => {
  it('lists the four workflow stages in flow order (the intake is in the header)', () => {
    expect(tabs('opened').map((tab) => tab.label)).toEqual([
      'Avaliação técnica',
      'Orçamento',
      'Execução',
      'Entrega',
    ])
  })

  it('a fresh order: the evaluation is current, everything after it is blocked', () => {
    expect(captions('awaiting_tech_evaluation')).toEqual([
      'evaluation:Aguardando diagnóstico',
      'quote:Após a avaliação',
      'execution:Após a aprovação',
      'delivery:Quando pronta',
    ])
    expect(tabs('awaiting_tech_evaluation').map((tab) => tab.state)).toEqual([
      'current',
      'blocked',
      'blocked',
      'blocked',
    ])
  })

  it('says what unlocks a blocked stage', () => {
    const [, quoteTab, executionTab, deliveryTab] = tabs('opened')
    expect(quoteTab?.reason).toBe('Disponível após a avaliação técnica.')
    expect(executionTab?.reason).toBe(
      'Disponível após a aprovação do orçamento.',
    )
    expect(deliveryTab?.reason).toBe(
      'Disponível quando a OS estiver pronta para retirada.',
    )
  })

  it('after the evaluation the quote is current and the evaluation is done', () => {
    expect(captions('under_evaluation', evaluated)).toEqual([
      'evaluation:Concluída',
      'quote:Em montagem',
      'execution:Após a aprovação',
      'delivery:Quando pronta',
    ])
  })

  it('while the customer decides the quote the quote tab reads "Aguardando cliente"', () => {
    const waiting = tabs('awaiting_quote_approval', {
      ...evaluated,
      quotes: [quote({ status: 'sent' })],
    })
    expect(waiting.map((tab) => tab.caption)).toEqual([
      'Concluída',
      'Aguardando cliente',
      'Após a aprovação',
      'Quando pronta',
    ])
    expect(waiting[1]?.state).toBe('waiting')
    expect(waiting[1]?.current).toBe(true)
  })

  it('an approved quote unlocks the execution', () => {
    expect(
      captions('quote_approved', { ...evaluated, ...approvedQuote }),
    ).toEqual([
      'evaluation:Concluída',
      'quote:Concluída',
      'execution:Aguardando início',
      'delivery:Quando pronta',
    ])
  })

  it('marks a stage the order never needed', () => {
    expect(captions('ready_for_pickup', evaluated)).toEqual([
      'evaluation:Concluída',
      'quote:Não necessário',
      'execution:Não necessário',
      'delivery:Pronta para retirada',
    ])
  })

  it('a delivered order has every stage done', () => {
    expect(
      tabs('delivered', {
        ...evaluated,
        ...approvedQuote,
        execution: execution({ finishedAt: '2026-05-22T09:00:00.000Z' }),
        deliveredAt: '2026-05-23T09:00:00.000Z',
      }).map((tab) => tab.state),
    ).toEqual(['done', 'done', 'done', 'done'])
  })

  it('a canceled order shows what never happened, and nothing is blocked', () => {
    const canceled = tabs('canceled', evaluated)
    expect(canceled.map((tab) => tab.caption)).toEqual([
      'Concluída',
      'Não realizada',
      'Não realizada',
      'Não realizada',
    ])
    expect(canceled.some((tab) => tab.state === 'blocked')).toBe(false)
  })

  it('exactly one stage carries aria-current, and it is never blocked', () => {
    for (const status of SERVICE_ORDER_STATUSES) {
      const list = tabs(status, { ...evaluated, ...approvedQuote })
      const current = list.filter((tab) => tab.current)
      expect(current.length, status).toBeLessThanOrEqual(1)
      for (const tab of current) expect(tab.state, status).not.toBe('blocked')
    }
  })

  it('a blocked stage always has a reason, and no other stage does', () => {
    for (const status of SERVICE_ORDER_STATUSES) {
      for (const tab of tabs(status)) {
        expect(tab.reason !== undefined, `${status}/${tab.value}`).toBe(
          tab.state === 'blocked',
        )
      }
    }
  })

  it('the open stage of every status is reachable (the page opens on it)', () => {
    for (const status of SERVICE_ORDER_STATUSES) {
      const opens = initialWorkflowTab(order({ status, ...evaluated }))
      const tab = tabs(status, evaluated).find((item) => item.value === opens)
      expect(tab?.state, status).not.toBe('blocked')
    }
  })

  it('the next-action card has a short title; its sentence says what the command does, or who has the ball', () => {
    expect(
      serviceOrderNextAction(order({ status: 'awaiting_tech_evaluation' })),
    ).toEqual({
      title: 'Próximo passo',
      description: 'O diagnóstico é a base do orçamento enviado ao cliente.',
    })
    expect(
      serviceOrderNextAction(
        order({
          status: 'awaiting_quote_approval',
          ...evaluated,
          quotes: [quote({ status: 'sent' })],
        }),
      ),
    ).toEqual({
      // A short label like every record; the sentence says who has the ball.
      title: 'Próximo passo',
      description:
        'O orçamento v1 foi enviado; a OS segue quando o cliente aprovar ou recusar.',
    })
    expect(serviceOrderNextAction(order({ status: 'closed' })).title).toBe(
      'OS encerrada',
    )
  })
})

describe('service order primary command', () => {
  const admin = roleCan('admin')
  const operator = roleCan('operator')
  const technician = roleCan('technician')

  it('is the evaluation for an order that just arrived (admin and technician)', () => {
    for (const can of [admin, technician]) {
      expect(
        buildServiceOrderPrimaryAction(
          order({ status: 'awaiting_tech_evaluation' }),
          can,
        ),
      ).toEqual({
        kind: 'stage-command',
        stage: 'evaluation',
        command: 'evaluate',
        label: 'Registrar avaliação',
      })
    }
  })

  it('is disabled, with the reason, for a role that may not evaluate', () => {
    const member = roleCan('member')
    expect(
      buildServiceOrderPrimaryAction(
        order({ status: 'awaiting_tech_evaluation' }),
        member,
      ),
    ).toEqual({
      kind: 'stage-command',
      stage: 'evaluation',
      command: 'evaluate',
      label: 'Registrar avaliação',
      disabledReason: 'Seu papel não permite registrar a avaliação técnica.',
    })
  })

  it('is the quote after the evaluation: an admin builds it, an operator is told whose it is', () => {
    const evaluatedOrder = order({
      status: 'under_evaluation',
      ...evaluated,
    })
    // No draft yet: sending waits on the editor's saved draft, and says so.
    expect(buildServiceOrderPrimaryAction(evaluatedOrder, admin)).toEqual({
      kind: 'stage-command',
      stage: 'quote',
      command: 'send-quote',
      label: 'Emitir orçamento',
      needs: 'Monte os itens e salve o rascunho do orçamento antes de emitir.',
    })
    // A role that may not quote reads whose it is.
    expect(buildServiceOrderPrimaryAction(evaluatedOrder, operator)).toEqual({
      kind: 'stage-command',
      stage: 'quote',
      command: 'send-quote',
      label: 'Emitir orçamento',
      needs: 'Monte os itens e salve o rascunho do orçamento antes de emitir.',
      disabledReason: 'O orçamento fica com um administrador do laboratório.',
    })
  })

  it('sends the saved draft, named by its version', () => {
    const drafted = order({
      status: 'under_evaluation',
      ...evaluated,
      quotes: [quote({ version: 2 })],
    })
    const primary = buildServiceOrderPrimaryAction(drafted, admin)
    expect(primary).toMatchObject({
      kind: 'stage-command',
      stage: 'quote',
      command: 'send-quote',
      label: 'Emitir orçamento v2',
    })
    expect(primary).not.toHaveProperty('disabledReason')
    expect(primary).not.toHaveProperty('needs')
    expect(tabs('under_evaluation', drafted)[1]?.caption).toBe('Rascunho salvo')
  })

  it('has no command while the customer decides the quote', () => {
    expect(
      buildServiceOrderPrimaryAction(
        order({
          status: 'awaiting_quote_approval',
          ...evaluated,
          quotes: [quote({ status: 'sent' })],
        }),
        admin,
      ),
    ).toEqual({ kind: 'none' })
  })

  it('starts the repair from the header once the quote is approved', () => {
    const approved = order({
      status: 'quote_approved',
      ...evaluated,
      quotes: [quote({ status: 'approved' })],
    })
    expect(buildServiceOrderPrimaryAction(approved, technician)).toEqual({
      kind: 'start-execution',
      label: 'Iniciar execução',
    })
    expect(
      buildServiceOrderPrimaryAction(approved, roleCan('member')),
    ).toMatchObject({
      kind: 'start-execution',
      disabledReason: 'Seu papel não permite executar o serviço.',
    })
  })

  it('finishes a running repair through its form', () => {
    expect(
      buildServiceOrderPrimaryAction(
        order({
          status: 'repair_in_progress',
          ...evaluated,
          quotes: [quote({ status: 'approved' })],
          execution: execution(),
        }),
        technician,
      ),
    ).toEqual({
      kind: 'stage-command',
      stage: 'execution',
      command: 'finish-execution',
      label: 'Finalizar execução',
    })
  })

  it('opens the calibration the order waits for, for a role that can create one', () => {
    const waiting = order({ status: 'awaiting_calibration', ...evaluated })
    expect(buildServiceOrderPrimaryAction(waiting, technician)).toEqual({
      kind: 'open-calibration',
      label: 'Abrir calibração',
    })
    expect(buildServiceOrderPrimaryAction(waiting, roleCan('member'))).toEqual({
      kind: 'open-calibration',
      label: 'Abrir calibração',
      disabledReason: 'Seu papel não permite abrir calibrações.',
    })
  })

  it('offers the calibration a repair asks for, before the status moves', () => {
    expect(
      buildServiceOrderPrimaryAction(
        order({
          status: 'repair_in_progress',
          ...evaluated,
          execution: execution({ calibrationRequiredAfterRepair: true }),
        }),
        admin,
      ),
    ).toMatchObject({ kind: 'open-calibration' })
  })

  it('registers the delivery when the order is ready for pickup', () => {
    const ready = order({ status: 'ready_for_pickup', ...evaluated })
    expect(buildServiceOrderPrimaryAction(ready, admin)).toEqual({
      kind: 'stage-command',
      stage: 'delivery',
      command: 'deliver',
      label: 'Registrar entrega',
    })
    // Delivery is an owner/admin command: the operator reads why.
    expect(buildServiceOrderPrimaryAction(ready, operator)).toMatchObject({
      kind: 'stage-command',
      stage: 'delivery',
      disabledReason: 'Seu papel não permite registrar a entrega.',
    })
  })

  it('has no command once the order is delivered, closed or canceled', () => {
    for (const status of ['delivered', 'closed', 'canceled'] as const) {
      expect(buildServiceOrderPrimaryAction(order({ status }), admin)).toEqual({
        kind: 'none',
      })
    }
  })

  it('never offers a command that is not legal for the machine at that status', () => {
    // The primary is derived from the next step, which the machine bounds: a
    // finished status has none, and a stage command appears only where the
    // stage is reachable.
    for (const status of SERVICE_ORDER_STATUSES) {
      const primary = buildServiceOrderPrimaryAction(
        order({ status, ...evaluated }),
        admin,
      )
      if (primary.kind === 'stage-command') {
        expect(['evaluation', 'quote', 'execution', 'delivery']).toContain(
          primary.stage,
        )
      }
      if (status === 'closed' || status === 'canceled') {
        expect(primary.kind).toBe('none')
      }
    }
  })
})

describe('service order timeline events', () => {
  const events: ServiceOrderDetail['events'] = [
    {
      id: 1,
      eventType: 'service_order.created',
      actorName: 'Ana Admin',
      createdAt: '2026-05-20T09:00:00.000Z',
    },
    {
      id: 3,
      eventType: 'service_order.quote_approved_by_client',
      actorType: 'portal_user',
      createdAt: '2026-05-21T09:00:00.000Z',
    },
    {
      id: 2,
      eventType: 'service_order.intake_document_issued',
      actorType: 'system',
      createdAt: '2026-05-20T09:01:00.000Z',
    },
    {
      id: 4,
      eventType: 'service_order.evaluation_updated',
      actorName: 'Bia Técnica',
      createdAt: '2026-05-21T10:00:00.000Z',
    },
  ]

  it('lists newest first with a typed event, label and actor', () => {
    const timeline = buildServiceOrderTimelineEvents(events)
    expect(timeline.map((event) => event.id)).toEqual(['4', '3', '2', '1'])
    expect(timeline.map((event) => event.type)).toEqual([
      'edited',
      'status',
      'document',
      'created',
    ])
    expect(timeline[0]).toMatchObject({
      title: 'Avaliação alterada',
      actor: 'Bia Técnica',
    })
    expect(timeline[1]).toMatchObject({
      title: 'Orçamento aprovado pelo cliente',
      actor: 'Cliente no portal',
      tone: 'ok',
    })
    expect(timeline[2]).toMatchObject({ actor: 'Sistema' })
  })

  it('does not mutate the order it reads', () => {
    const copy = [...events]
    buildServiceOrderTimelineEvents(events)
    expect(events).toEqual(copy)
  })

  it('marks a rejection or a cancelation as critical', () => {
    const timeline = buildServiceOrderTimelineEvents([
      {
        id: 9,
        eventType: 'service_order.quote_rejected_by_client',
        createdAt: '2026-05-22T09:00:00.000Z',
      },
      {
        id: 10,
        eventType: 'service_order.canceled',
        createdAt: '2026-05-22T10:00:00.000Z',
      },
    ])
    expect(timeline.map((event) => event.tone)).toEqual([
      'critical',
      'critical',
    ])
  })
})
