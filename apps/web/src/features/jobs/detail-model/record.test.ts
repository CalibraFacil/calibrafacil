import { buildJobDetail } from '@calibra-facil/contracts/fixtures'
import { JobStatusSchema, type JobStatus } from '@calibra-facil/schemas'
import { describe, expect, it } from 'vitest'

import {
  buildJobStageTabs,
  certificateLifecycleOf,
  defaultJobRecordTab,
  jobRecordEvents,
  jobStageOf,
} from './record'

function tabs(status: JobStatus) {
  return buildJobStageTabs({ status }).map((tab) => [
    tab.value,
    tab.state,
    tab.caption,
    tab.current,
  ])
}

describe('calibration record stage tabs', () => {
  it('a draft: execution is current, review and certificate are blocked with what unlocks them', () => {
    expect(tabs('DRAFT')).toEqual([
      ['execution', 'current', 'Não iniciada', true],
      ['review', 'blocked', 'Após o envio', false],
      ['certificate', 'blocked', 'Após a aprovação', false],
    ])
    const [, review, certificate] = buildJobStageTabs({ status: 'DRAFT' })
    expect(review?.reason).toBe(
      'Disponível quando a execução for enviada para revisão.',
    )
    expect(certificate?.reason).toContain('depois da aprovação')
  })

  it('a job in work counts the points recorded so far in its caption', () => {
    expect(
      buildJobStageTabs({ status: 'IN_PROGRESS', pointsRecorded: 1 })[0]
        ?.caption,
    ).toBe('Em andamento · 1 ponto')
    expect(
      buildJobStageTabs({ status: 'IN_PROGRESS', pointsRecorded: 3 })[0]
        ?.caption,
    ).toBe('Em andamento · 3 pontos')
    expect(buildJobStageTabs({ status: 'IN_PROGRESS' })[0]?.caption).toBe(
      'Em andamento',
    )
  })

  it('a returned job is back in execution, review blocked again', () => {
    expect(tabs('REJECTED')[0]).toEqual([
      'execution',
      'current',
      'Devolvida ao técnico',
      true,
    ])
    expect(tabs('REJECTED')[1]?.[1]).toBe('blocked')
  })

  it('in review: execution done, review current and waiting for an approver', () => {
    expect(tabs('REVIEW')).toEqual([
      ['execution', 'done', 'Concluída', false],
      ['review', 'current', 'Aguardando aprovação', true],
      ['certificate', 'blocked', 'Após a aprovação', false],
    ])
  })

  it('after the approval the review reads "Aprovada"; rendering and a failed render are the certificate stage', () => {
    expect(tabs('GENERATING_PDF')[1]).toEqual([
      'review',
      'done',
      'Aprovada',
      false,
    ])
    expect(tabs('GENERATING_PDF')[2]).toEqual([
      'certificate',
      'current',
      'Emitindo',
      true,
    ])
    expect(tabs('RENDER_FAILED')[2]?.[2]).toBe('Falha na emissão')
  })

  it('an issued certificate is the resting stage: every stage done, the certificate current', () => {
    expect(tabs('APPROVED')).toEqual([
      ['execution', 'done', 'Concluída', false],
      ['review', 'done', 'Aprovada', false],
      ['certificate', 'done', 'Emitido', true],
    ])
    expect(tabs('SUPERSEDED')[2]?.[2]).toBe('Substituído')
    expect(
      buildJobStageTabs({
        status: 'APPROVED',
        certificateLifecycle: {
          status: 'WITHDRAWN',
          changedAt: null,
          reason: null,
        },
      })[2]?.caption,
    ).toBe('Retirado')
  })

  it('a cancelled job reached no stage and blocks none', () => {
    expect(tabs('CANCELED').map((tab) => tab[1])).toEqual([
      'skipped',
      'skipped',
      'skipped',
    ])
  })

  it.each(JobStatusSchema.options)(
    '%s opens on the stage it is in, with exactly one current stage',
    (status) => {
      const stages = buildJobStageTabs({ status })
      expect(stages.filter((stage) => stage.current)).toHaveLength(1)
      expect(defaultJobRecordTab(status)).toBe(
        jobStageOf(status) ?? 'execution',
      )
      const open = stages.find(
        (stage) => stage.value === defaultJobRecordTab(status),
      )
      expect(open?.state).not.toBe('blocked')
    },
  )
})

describe('certificate lifecycle', () => {
  it('withdrawn wins, then superseded, else issued', () => {
    expect(certificateLifecycleOf({ status: 'APPROVED' })).toBe('ISSUED')
    expect(certificateLifecycleOf({ status: 'SUPERSEDED' })).toBe('SUPERSEDED')
    expect(
      certificateLifecycleOf({
        status: 'APPROVED',
        certificateLifecycle: { status: 'WITHDRAWN' },
      }),
    ).toBe('WITHDRAWN')
  })
})

describe('calibration record history', () => {
  it('lists the job timestamps newest first, with the withdrawal and the amendment', () => {
    const events = jobRecordEvents(
      buildJobDetail({
        status: 'APPROVED',
        createdAt: '2026-05-01T10:00:00.000Z',
        performedAt: '2026-05-02T10:00:00.000Z',
        approvedAt: '2026-05-03T10:00:00.000Z',
        approverName: 'Ana',
        supersedesId: 3,
        amendmentNumber: 2,
        amendmentReason: 'Erro de digitação no endereço',
        certificateLifecycle: {
          status: 'WITHDRAWN',
          changedAt: '2026-05-04T10:00:00.000Z',
          reason: 'Padrão recolhido',
        },
      }),
    )
    expect(events.map((event) => event.id)).toEqual([
      'withdrawn',
      'approved',
      'performed',
      'created',
      'amendment',
    ])
    expect(events[0]?.meta).toBe('Padrão recolhido')
    expect(events.find((event) => event.id === 'amendment')?.title).toBe(
      'Retificação v2 aberta',
    )
  })

  it('names both ends of a return: the reviewer hands the job back to its technician', () => {
    const events = jobRecordEvents(
      buildJobDetail({
        status: 'REJECTED',
        createdAt: '2026-05-01T10:00:00.000Z',
        rejectedAt: '2026-05-02T10:00:00.000Z',
        rejectorName: 'Rui Revisor',
        rejectionReason: 'Leitura 3 fora do padrão',
        technicianName: 'Tina Técnica',
      }),
    )
    const rejected = events.find((event) => event.id === 'rejected')
    expect(rejected?.actor).toBe('Rui Revisor')
    expect(rejected?.handoffTo).toBe('Tina Técnica')
    expect(events.find((event) => event.id === 'created')?.handoffTo).toBe(
      undefined,
    )
  })
})
