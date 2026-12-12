import { describe, expect, it } from 'vitest'

import { roleCan } from '@/components/list/peek-access'
import {
  buildStandardTimelineEvents,
  recallStatusOf,
  recallStepLabel,
  standardPrimaryCommand,
} from '@/features/standards/record-model'

const admin = roleCan('admin')
const technician = roleCan('technician')

describe('standardPrimaryCommand', () => {
  it('asks for the recall review first when the standard is out of tolerance', () => {
    expect(
      standardPrimaryCommand(
        { status: 'OUT_OF_TOLERANCE', recallStatus: undefined },
        admin,
      ),
    ).toEqual({ kind: 'review-recall', label: 'Avaliar impacto e recall' })
    expect(
      standardPrimaryCommand(
        { status: 'OUT_OF_TOLERANCE', recallStatus: 'DRAFT' },
        admin,
      ).kind,
    ).toBe('review-recall')
  })

  it('goes back to renewing once the recall has been sent', () => {
    expect(
      standardPrimaryCommand(
        { status: 'OUT_OF_TOLERANCE', recallStatus: 'SENT' },
        admin,
      ),
    ).toEqual({ kind: 'renew', label: 'Renovar certificado' })
  })

  it('renews an active standard and one sent for calibration', () => {
    for (const status of ['ACTIVE', 'SENT_FOR_CALIBRATION'] as const) {
      expect(
        standardPrimaryCommand({ status, recallStatus: undefined }, admin).kind,
      ).toBe('renew')
    }
  })

  it('offers only editing on an inactive standard', () => {
    expect(
      standardPrimaryCommand(
        { status: 'INACTIVE', recallStatus: undefined },
        admin,
      ).kind,
    ).toBe('edit')
  })

  it('keeps the command and says why when the role cannot run it', () => {
    const command = standardPrimaryCommand(
      { status: 'ACTIVE', recallStatus: undefined },
      technician,
    )
    expect(command.kind).toBe('renew')
    expect(command.disabledReason).toMatch(/não permite/)
  })
})

describe('recall status', () => {
  it('reads the campaign status, or nothing', () => {
    expect(recallStatusOf(undefined)).toBeUndefined()
    expect(recallStatusOf({ data: null })).toBeUndefined()
  })

  it('names the recall step once, the same in the rail card, the ⋯ panel and the recall panel', () => {
    expect(recallStepLabel(undefined)).toBe('Avaliar impacto e recall')
    expect(recallStepLabel('DRAFT')).toBe('Revisar recall')
    expect(
      standardPrimaryCommand(
        { status: 'OUT_OF_TOLERANCE', recallStatus: 'DRAFT' },
        admin,
      ).label,
    ).toBe('Revisar recall')
  })
})

describe('buildStandardTimelineEvents', () => {
  it('orders newest first and types each action', () => {
    const events = buildStandardTimelineEvents([
      {
        id: 1,
        action: 'create',
        performedAt: '2026-01-02T12:00:00.000Z',
        performedByName: 'Ana',
      },
      {
        id: 2,
        action: 'renew',
        performedAt: '2026-06-02T12:00:00.000Z',
        performedByName: 'Bruno',
        reason: 'Recalibração anual',
        changes: {
          nextCalibrationDate: {
            old: '2026-12-01T00:00:00.000Z',
            new: '2027-12-01T00:00:00.000Z',
          },
        },
      },
    ])
    expect(events.map((event) => event.id)).toEqual(['2', '1'])
    expect(events[0]).toMatchObject({
      type: 'status',
      title: 'Certificado renovado',
      actor: 'Bruno',
      tone: 'ok',
      detail: 'Motivo: Recalibração anual',
      changes: [
        {
          field: 'Próxima calibração',
          from: '01/12/2026',
          to: '01/12/2027',
        },
      ],
    })
    expect(events[1]).toMatchObject({ type: 'created', actor: 'Ana' })
  })

  it('marks the move out of tolerance critical and names the status', () => {
    const [event] = buildStandardTimelineEvents([
      {
        id: 3,
        action: 'status_change',
        performedAt: '2026-03-01T10:00:00.000Z',
        changes: { status: { old: 'ACTIVE', new: 'OUT_OF_TOLERANCE' } },
      },
    ])
    expect(event?.tone).toBe('critical')
    expect(event?.changes).toEqual([
      { field: 'Status', from: 'Ativo', to: 'Fora de tolerância' },
    ])
  })

  it('names big fields instead of dumping them, and never shows raw keys', () => {
    const [event] = buildStandardTimelineEvents([
      {
        id: 4,
        action: 'update',
        performedAt: '2026-03-01T10:00:00.000Z',
        changes: {
          certifiedValues: { old: [{ nominal: '1 kg' }], new: [] },
          somethingInternal: { old: 1, new: 2 },
        },
      },
    ])
    expect(event?.changes).toBeUndefined()
    expect(event?.meta).toBe('valores certificados alterados')
  })

  it('keeps an unknown action as a plain event', () => {
    const [event] = buildStandardTimelineEvents([
      { id: 5, action: 'mystery', performedAt: '2026-03-01T10:00:00.000Z' },
    ])
    expect(event).toMatchObject({ type: 'other', title: 'mystery' })
  })
})
