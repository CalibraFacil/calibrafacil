import { describe, expect, it } from 'vitest'

import { roleCan } from '@/components/list/peek-access'
import {
  buildMethodTimelineEvents,
  methodPrimaryCommand,
  methodStageSentence,
} from '@/features/methods/record-model'

describe('methodPrimaryCommand', () => {
  it('walks the approval machine one legal command at a time', () => {
    expect(methodPrimaryCommand('DRAFT', 'admin', roleCan('admin'))).toEqual({
      kind: 'edit',
      label: 'Editar rascunho',
    })
    expect(
      methodPrimaryCommand('PENDING_APPROVAL', 'admin', roleCan('admin')),
    ).toEqual({ kind: 'technical-review', label: 'Revisar tecnicamente' })
    expect(
      methodPrimaryCommand('TECHNICAL_REVIEWED', 'owner', roleCan('owner')),
    ).toEqual({ kind: 'quality-approve', label: 'Aprovar qualidade' })
    expect(
      methodPrimaryCommand('PUBLISHED', 'owner', roleCan('owner'))?.kind,
    ).toBe('new-version')
  })

  it('offers nothing on an archived method', () => {
    expect(methodPrimaryCommand('ARCHIVED', 'owner', roleCan('owner'))).toBe(
      null,
    )
  })

  it('keeps the review with the administrator and the approval with the owner', () => {
    const review = methodPrimaryCommand(
      'PENDING_APPROVAL',
      'owner',
      roleCan('owner'),
    )
    expect(review?.kind).toBe('technical-review')
    expect(review?.disabledReason).toMatch(/Administrador/)

    const approval = methodPrimaryCommand(
      'TECHNICAL_REVIEWED',
      'admin',
      roleCan('admin'),
    )
    expect(approval?.kind).toBe('quality-approve')
    expect(approval?.disabledReason).toMatch(/proprietário/)
  })

  it('says why a role cannot start a new revision', () => {
    const command = methodPrimaryCommand(
      'PUBLISHED',
      'technician',
      roleCan('technician'),
    )
    expect(command?.kind).toBe('new-version')
    expect(command?.disabledReason).toBeDefined()
  })
})

describe('methodStageSentence', () => {
  it('names the step the approval waits on', () => {
    const base = { publishedAt: null, archivedAt: null, approvedByName: null }
    expect(
      methodStageSentence({ ...base, status: 'PENDING_APPROVAL' }),
    ).toMatch(/revisão técnica/)
    expect(
      methodStageSentence({ ...base, status: 'TECHNICAL_REVIEWED' }),
    ).toMatch(/aprovação da qualidade/)
    expect(
      methodStageSentence({
        ...base,
        status: 'PUBLISHED',
        publishedAt: '2026-03-02T15:00:00.000Z',
        approvedByName: 'Bia',
      }),
    ).toBe('Publicado em 02/03/2026 por Bia.')
  })
})

describe('buildMethodTimelineEvents', () => {
  it('shows a signed step with its actor and a return with its reason', () => {
    const events = buildMethodTimelineEvents([
      {
        id: 1,
        action: 'technical_review',
        performedAt: '2026-03-01T10:00:00.000Z',
        performerName: 'Ana',
      },
      {
        id: 2,
        action: 'return_to_draft',
        performedAt: '2026-03-02T10:00:00.000Z',
        performerName: 'Bia',
        reason: 'Corrigir a fórmula',
      },
    ])
    expect(events.map((event) => event.id)).toEqual(['2', '1'])
    expect(events[0]).toMatchObject({
      type: 'status',
      tone: 'warning',
      detail: 'Motivo: Corrigir a fórmula',
    })
    expect(events[1]).toMatchObject({
      type: 'signed',
      title: 'Revisão técnica registrada',
      actor: 'Ana',
    })
  })
})
