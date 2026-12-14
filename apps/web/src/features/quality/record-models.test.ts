import { describe, expect, it } from 'vitest'

import { roleCan } from '@/components/list/peek-access'

import {
  buildCapaCommands,
  buildCapaStageTabs,
  capaActiveStage,
  buildCapaTimelineEvents,
  capaLegalCommands,
  capaNextAction,
} from './capa-record-model'
import {
  buildNcPanelActions,
  buildNcPrimary,
  buildNcStageTabs,
  buildNcTimelineEvents,
  defaultNcStage,
  ncDescriptionBeyondTitle,
  ncNextAction,
  ncTitle,
  ncRecordBody,
  ncRecordTitle,
} from './nc-record-model'

const admin = roleCan('admin')
const technician = roleCan('technician')
const member = roleCan('member')

describe('NC record', () => {
  it('draws the machine as stage tabs: resolution locked until a disposition exists', () => {
    const open = buildNcStageTabs({ status: 'open', disposition: null })
    expect(open.map((tab) => [tab.value, tab.state, tab.current])).toEqual([
      ['record', 'done', false],
      ['disposition', 'current', true],
      ['resolution', 'blocked', false],
    ])
    expect(open[2]?.reason).toMatch(/depois da disposição/)
    expect(open.map((tab) => tab.caption)).toEqual([
      'Registrada',
      'Aguardando decisão',
      'Após a disposição',
    ])
    expect(defaultNcStage({ status: 'open', disposition: null })).toBe(
      'disposition',
    )

    const review = buildNcStageTabs({
      status: 'under_review',
      disposition: 'rework',
    })
    expect(review.map((tab) => tab.state)).toEqual(['done', 'done', 'current'])
    expect(review.map((tab) => tab.caption)).toEqual([
      'Registrada',
      'Definida',
      'Aguardando correção',
    ])

    const resolved = buildNcStageTabs({
      status: 'resolved',
      disposition: null,
    })
    expect(resolved.map((tab) => tab.state)).toEqual([
      'done',
      'skipped',
      'done',
    ])
  })

  it('says in the next-action card where the NC stands', () => {
    expect(
      ncNextAction({ status: 'open', disposition: null, capaId: null }),
    ).toEqual({
      title: 'Próximo passo',
      description: expect.stringContaining('Defina o que fazer'),
    })
    expect(
      ncNextAction({
        status: 'under_review',
        disposition: 'rework',
        capaId: null,
      }).description,
    ).toContain('Registre a correção')
    expect(
      ncNextAction({ status: 'resolved', disposition: 'rework', capaId: 3 }),
    ).toEqual({
      title: 'Registro fechado',
      description: expect.stringContaining('CAPA vinculada'),
    })
  })

  it('makes the legal next command the primary, disabled with the reason for a role that cannot run it', () => {
    const open = { status: 'open' as const, disposition: null, capaId: null }
    expect(buildNcPrimary(open, technician)).toEqual({
      kind: 'command',
      command: 'disposition',
      label: 'Definir disposição',
    })
    expect(buildNcPrimary(open, member)).toMatchObject({
      command: 'disposition',
      disabledReason: 'Seu papel não permite tratar não conformidades.',
    })
    expect(
      buildNcPrimary(
        { status: 'under_review', disposition: 'scrap', capaId: null },
        admin,
      ),
    ).toMatchObject({ command: 'resolve', label: 'Resolver NC' })
    expect(
      buildNcPrimary(
        { status: 'resolved', disposition: 'scrap', capaId: null },
        admin,
      ),
    ).toEqual({ kind: 'none' })
  })

  it('names the NC in the primary when its number is known (X4)', () => {
    const open = { status: 'open' as const, disposition: null, capaId: null }
    expect(
      buildNcPrimary({ ...open, ncNumber: 'NC-2026-012' }, admin),
    ).toMatchObject({ label: 'Definir disposição da NC-2026-012' })
    expect(
      buildNcPrimary(
        {
          status: 'under_review',
          disposition: 'scrap',
          capaId: null,
          ncNumber: 'NC-2026-012',
        },
        admin,
      ),
    ).toMatchObject({ label: 'Resolver NC-2026-012' })
  })

  it('lists escalation (manager only), the customer acknowledgement and the amendment in the panel', () => {
    const nc = {
      status: 'under_review' as const,
      disposition: 'rework' as const,
      capaId: null,
      job: { status: 'APPROVED' },
    }
    expect(buildNcPanelActions(nc, { status: 'SENT' }, admin)).toEqual([
      { command: 'capa', label: 'Escalar para CAPA', section: 'Qualidade' },
      {
        command: 'acknowledge',
        label: 'Registrar confirmação do cliente',
        section: 'Notificação ao cliente',
      },
      {
        command: 'amend',
        label: 'Retificar certificado',
        section: 'Notificação ao cliente',
      },
    ])
    const forTechnician = buildNcPanelActions(
      nc,
      { status: 'ACKNOWLEDGED' },
      technician,
    )
    expect(forTechnician.map((action) => action.command)).toEqual([
      'capa',
      'amend',
    ])
    expect(forTechnician[0]?.disabledReason).toMatch(/gerente técnico/)
    expect(forTechnician[1]?.disabledReason).toMatch(/aprovador/)
    expect(
      buildNcPanelActions({ ...nc, capaId: 3, job: null }, null, admin),
    ).toEqual([])
  })

  it('maps the audit log to typed timeline events, newest first', () => {
    const events = buildNcTimelineEvents([
      {
        id: 1,
        action: 'create',
        performedAt: '2026-12-01T10:00:00Z',
        reason: null,
      },
      {
        id: 2,
        action: 'disposition',
        performedAt: '2026-12-02T10:00:00Z',
        reason: 'Concessão aprovada',
      },
      {
        id: 3,
        action: 'resolve',
        performedAt: '2026-12-03T10:00:00Z',
        reason: null,
      },
    ])
    expect(events.map((event) => [event.id, event.type])).toEqual([
      ['3', 'status'],
      ['2', 'status'],
      ['1', 'created'],
    ])
    expect(events[1]?.detail).toBe('Motivo: Concessão aprovada')
    expect(events.every((event) => event.actor === undefined)).toBe(true)
  })
})

describe('ncDescriptionBeyondTitle', () => {
  it('is null when the title already says it all (trailing period aside)', () => {
    expect(ncDescriptionBeyondTitle('Leitura fora da faixa.')).toBeNull()
    expect(ncDescriptionBeyondTitle('  Leitura fora da faixa  ')).toBeNull()
    expect(
      ncDescriptionBeyondTitle('Leitura fora da faixa. Repetida duas vezes.'),
    ).toBe('Leitura fora da faixa. Repetida duas vezes.')
  })
})

describe('ncRecordTitle', () => {
  const description =
    'Padrão de referência Jogo E2 (nº de série E2-1, certificado C-1) encontrado fora de tolerância. Recall: avaliar os certificados.'

  it('names an out-of-tolerance NC after its stored standard, and keeps the generated text as the body', () => {
    const nc = {
      type: 'out_of_tolerance',
      description,
      standard: { name: 'Jogo de Pesos Padrão E2' },
    }
    expect(ncRecordTitle(nc)).toBe(
      'Jogo de Pesos Padrão E2 encontrado fora de tolerância',
    )
    expect(ncRecordBody(nc)).toBe(description)
  })

  it('falls back to the first sentence when no standard is stored', () => {
    const nc = { type: 'work', description: 'Leitura errada. Refazer.' }
    expect(ncRecordTitle(nc)).toBe('Leitura errada')
    expect(ncRecordBody(nc)).toBe('Leitura errada. Refazer.')
  })
})

describe('NC stage age', () => {
  it('says how long the disposition has waited', () => {
    const tabs = buildNcStageTabs({
      status: 'open',
      disposition: null,
      ageDays: 5,
    })
    expect(tabs.find((tab) => tab.value === 'disposition')?.caption).toBe(
      'Aguardando decisão · 5 dias',
    )
  })
})

describe('ncTitle', () => {
  it('is the first sentence of the first line; the rest stays in Detalhes and Registro', () => {
    expect(ncTitle('Desvio no peso de 100 g. Padrão em uso restrito.')).toBe(
      'Desvio no peso de 100 g',
    )
    expect(
      ncTitle(
        'Verificação intermediária do jogo de pesos E2 apresentou desvio acima do limite. Padrão mantido em uso restrito até a análise.',
      ),
    ).toBe(
      'Verificação intermediária do jogo de pesos E2 apresentou desvio acima do limite',
    )
    expect(ncTitle('\n  Leitura fora da faixa\nDetalhes na linha 2')).toBe(
      'Leitura fora da faixa',
    )
    expect(ncTitle('Desvio de 0.3 g no ponto 2')).toBe(
      'Desvio de 0.3 g no ponto 2',
    )
  })

  it('cuts a run-on sentence at a word, with an ellipsis', () => {
    const long =
      'Desvio no jogo de pesos E2 durante a verificação intermediária com leituras acima do limite em três pontos consecutivos da faixa de calibração, repetido nas duas séries seguintes e confirmado pelo laboratório de referência'
    const title = ncTitle(long)
    expect(title.endsWith('…')).toBe(true)
    expect(title.length).toBeLessThanOrEqual(161)
    expect(long.startsWith(title.slice(0, -1))).toBe(true)
    expect(title.at(-2)).not.toBe(' ')
  })
})

describe('CAPA record', () => {
  const capa = (
    status:
      | 'OPEN'
      | 'INVESTIGATION'
      | 'IMPLEMENTATION'
      | 'VERIFICATION'
      | 'CLOSED',
    extra: {
      rootCauseAnalysis?: string | null
      implementedAt?: string | null
    } = {},
  ) => ({
    status,
    rootCauseAnalysis: extra.rootCauseAnalysis ?? null,
    implementedAt: extra.implementedAt ?? null,
  })

  it('draws the five machine states as tabs; verification waits on the evidence', () => {
    const open = buildCapaStageTabs(capa('OPEN'))
    expect(open.map((tab) => tab.state)).toEqual([
      'done',
      'current',
      'next',
      'blocked',
      'blocked',
    ])
    expect(capaActiveStage(capa('OPEN'))).toBe('INVESTIGATION')
    expect(open[1]?.current).toBe(true)
    expect(open[2]?.caption).toBe('Após a investigação')
    expect(open.filter((tab) => tab.caption === 'Próxima')).toHaveLength(0)
    const implementing = buildCapaStageTabs(
      capa('IMPLEMENTATION', { rootCauseAnalysis: 'Causa' }),
    )
    expect(implementing.map((tab) => tab.state)).toEqual([
      'done',
      'done',
      'current',
      'blocked',
      'blocked',
    ])
    expect(implementing[3]?.reason).toMatch(/implementação/)
    expect(
      buildCapaStageTabs({
        ...capa('INVESTIGATION', { rootCauseAnalysis: 'Causa' }),
        responsibleName: 'Ana Souza',
      }).map((tab) => tab.caption),
    ).toEqual([
      'Concluída',
      'Concluída',
      'Com Ana',
      'Após a implementação',
      'Após a verificação',
    ])
    const implemented = buildCapaStageTabs(
      capa('IMPLEMENTATION', { implementedAt: '2026-12-01T00:00:00Z' }),
    )
    expect(implemented[1]).toMatchObject({ state: 'skipped' })
    expect(implemented[2]).toMatchObject({ state: 'done' })
    expect(implemented[3]).toMatchObject({
      state: 'current',
      current: true,
      caption: 'Aguardando verificação',
    })
    const closed = buildCapaStageTabs({
      ...capa('CLOSED', { rootCauseAnalysis: 'x' }),
      closedAt: '2026-12-09T15:00:00.000Z',
    })
    expect(closed.every((tab) => tab.state === 'done')).toBe(true)
    expect(closed[4]?.current).toBe(true)
    expect(closed.map((tab) => tab.caption)).toEqual([
      '',
      '',
      '',
      '',
      'Encerrada em 09/12/2026',
    ])
  })

  it('says in the next-action card what the next command does', () => {
    expect(capaNextAction(capa('OPEN')).description).toMatch(/causa raiz/)
    const drafted = capaNextAction(
      capa('OPEN', { rootCauseAnalysis: 'Umidade alta' }),
    ).description
    expect(drafted).not.toMatch(/^Investigue/)
    expect(drafted).toMatch(/registre a investigação/)
    expect(
      capaNextAction({ ...capa('OPEN'), actionPlan: 'Trocar o filtro' })
        .description,
    ).toMatch(/registre a investigação/)
    expect(
      capaNextAction(
        capa('IMPLEMENTATION', { implementedAt: '2026-12-01T00:00:00Z' }),
      ).description,
    ).toMatch(/gerente técnico/)
    expect(capaNextAction(capa('CLOSED')).title).toBe('Registro fechado')
  })

  it('offers the commands the machine allows, in lifecycle order', () => {
    expect(capaLegalCommands(capa('OPEN'))).toEqual([
      'investigate',
      'implement',
    ])
    expect(capaLegalCommands(capa('INVESTIGATION'))).toEqual(['implement'])
    expect(capaLegalCommands(capa('IMPLEMENTATION'))).toEqual(['implement'])
    expect(
      capaLegalCommands(
        capa('IMPLEMENTATION', { implementedAt: '2026-12-01T00:00:00Z' }),
      ),
    ).toEqual(['verify'])
    expect(capaLegalCommands(capa('VERIFICATION'))).toEqual(['close'])
    expect(capaLegalCommands(capa('CLOSED'))).toEqual([])
  })

  it('keeps verification and closing with managers: a technician sees them disabled with the reason', () => {
    const implemented = capa('IMPLEMENTATION', {
      implementedAt: '2026-12-01T00:00:00Z',
    })
    expect(buildCapaCommands(implemented, admin).primary).toEqual({
      command: 'verify',
      label: 'Verificar eficácia',
    })
    expect(buildCapaCommands(implemented, technician).primary).toMatchObject({
      command: 'verify',
      disabledReason: 'Só um gerente técnico verifica a eficácia.',
    })
    expect(
      buildCapaCommands(capa('VERIFICATION'), technician).primary,
    ).toMatchObject({ command: 'close', disabledReason: expect.any(String) })
    const open = buildCapaCommands(capa('OPEN'), technician)
    expect(open.primary).toEqual({
      command: 'investigate',
      label: 'Registrar investigação',
    })
    expect(open.panel).toEqual([
      { command: 'implement', label: 'Registrar implementação' },
    ])
  })

  it('names the actor of each timeline event', () => {
    const [event] = buildCapaTimelineEvents([
      {
        id: 9,
        action: 'verify',
        performedAt: '2026-12-04T10:00:00Z',
        reason: null,
        performedBy: 'u1',
        performedByName: 'Ana Souza',
      },
    ])
    expect(event).toMatchObject({
      type: 'signed',
      title: 'Verificação de eficácia',
      actor: 'Ana Souza',
    })
  })
})
