import { describe, expect, it, vi } from 'vitest'

import { roleCan } from '@/components/list/peek-access'
import type {
  CalibrationRequestDetail,
  CalibrationRequestItem,
  RequestConversionService,
} from '@/features/requests/types'

import {
  buildApprovePayload,
  buildConvertPayload,
  buildRejectPayload,
  buildReviewPayload,
} from './forms'
import {
  approveThenConvert,
  buildConversionPlan,
  requestCommands,
  type ConversionPlan,
} from './request-commands'

function item(overrides: Partial<CalibrationRequestItem> = {}) {
  return {
    id: 1,
    assetId: 10,
    assetPublicId: 'asset-10',
    assetName: 'Paquímetro',
    assetTag: 'PAQ-0042',
    assetSerialNumber: 'S1',
    assetManufacturer: null,
    assetModel: null,
    assetTypeId: 7,
    assetTypeName: 'Paquímetro',
    assetTypeSlug: 'paquimetro',
    convertedJobId: null,
    convertedJobPublicId: null,
    convertedJobCode: null,
    convertedJobStatus: null,
    convertedServiceName: null,
    ...overrides,
  } satisfies CalibrationRequestItem
}

function service(
  overrides: Partial<RequestConversionService> = {},
): RequestConversionService {
  return {
    id: 100,
    name: 'Calibração de paquímetro',
    assetTypeId: 7,
    methodId: 5,
    methodStatus: 'PUBLISHED',
    ...overrides,
  }
}

const READY: ConversionPlan = {
  ready: true,
  lines: [{ itemId: 1, serviceId: 100 }],
  dueDate: undefined,
}

const commandsOf = (
  status: CalibrationRequestDetail['status'],
  role: Parameters<typeof roleCan>[0],
  plan: ConversionPlan = READY,
) => requestCommands({ status }, roleCan(role), plan)

describe('request commands legal now (machine × RBAC)', () => {
  it('offers triage on a pending request to roles with request.update', () => {
    for (const role of ['owner', 'admin', 'operator', 'technician'] as const) {
      expect(
        commandsOf('PENDING', role).map((state) => [
          state.command,
          state.disabledReason ?? null,
        ]),
        role,
      ).toEqual([
        ['review', null],
        ['approveAndConvert', null],
        ['approve', null],
        ['reject', null],
      ])
    }
  })

  it('keeps every command listed for a member, disabled with the reason', () => {
    const states = commandsOf('PENDING', 'member')
    expect(states.map((state) => state.command)).toEqual([
      'review',
      'approveAndConvert',
      'approve',
      'reject',
    ])
    for (const state of states) {
      expect(state.disabledReason, state.command).toMatch(/Seu papel/)
    }
  })

  it('drops "Marcar em análise" once in analysis', () => {
    expect(commandsOf('UNDER_REVIEW', 'admin').map((s) => s.command)).toEqual([
      'approveAndConvert',
      'approve',
      'reject',
    ])
  })

  it('offers convert (and reject) on an approved request', () => {
    expect(commandsOf('APPROVED', 'operator').map((s) => s.command)).toEqual([
      'convert',
      'reject',
    ])
  })

  it('offers nothing once the request left Entrada', () => {
    expect(commandsOf('REJECTED', 'admin')).toEqual([])
    expect(commandsOf('CONVERTED', 'admin')).toEqual([])
  })

  it('disables convert and the composite with the plan reason when conversion needs a choice', () => {
    const blocked: ConversionPlan = {
      ready: false,
      reason: 'Escolha o serviço',
    }
    const states = commandsOf('PENDING', 'admin', blocked)
    expect(
      states.find((s) => s.command === 'approveAndConvert')?.disabledReason,
    ).toBe('Escolha o serviço')
    expect(
      states.find((s) => s.command === 'approve')?.disabledReason,
    ).toBeUndefined()
  })
})

describe('conversion plan (the request page defaults)', () => {
  const request = {
    items: [item()],
    requestedDueDate: '2026-12-20T00:00:00.000Z',
    preferredVisitDate: null,
  }

  it('is ready when each item has exactly one compatible published service', () => {
    expect(buildConversionPlan(request, [service()])).toEqual({
      ready: true,
      lines: [{ itemId: 1, serviceId: 100 }],
      dueDate: '2026-12-20',
    })
  })

  it('needs the request page when an item has a choice or no service', () => {
    const two = buildConversionPlan(request, [service(), service({ id: 101 })])
    expect(two.ready).toBe(false)
    const none = buildConversionPlan(request, [
      service({ methodStatus: 'DRAFT' }),
      service({ id: 102, assetTypeId: 99 }),
    ])
    expect(none).toMatchObject({ ready: false })
    expect(buildConversionPlan(request, undefined)).toMatchObject({
      ready: false,
    })
  })

  it('skips items already converted', () => {
    const plan = buildConversionPlan(
      {
        ...request,
        items: [
          item({ convertedJobId: 9, convertedJobCode: 'CAL-1' }),
          item({ id: 2 }),
        ],
      },
      [service()],
    )
    expect(plan).toMatchObject({ lines: [{ itemId: 2, serviceId: 100 }] })
  })
})

describe('"Aprovar e converter" composite', () => {
  it('approves, then converts, in that order', async () => {
    const calls: string[] = []
    const result = await approveThenConvert({
      approve: async () => {
        calls.push('approve')
      },
      convert: async () => {
        calls.push('convert')
        return { jobs: [{ jobCode: 'CAL-2026-0001' }] }
      },
    })
    expect(calls).toEqual(['approve', 'convert'])
    expect(result).toEqual({
      outcome: 'converted',
      jobCodes: ['CAL-2026-0001'],
    })
  })

  it('reports a failed conversion without throwing: the approval stands', async () => {
    const result = await approveThenConvert({
      approve: async () => undefined,
      convert: async () => {
        throw new Error('Erro ao converter')
      },
    })
    expect(result.outcome).toBe('approvedOnly')
    if (result.outcome === 'approvedOnly')
      expect(result.error.message).toBe('Erro ao converter')
  })

  it('never converts when the approval fails', async () => {
    const convert = vi.fn()
    await expect(
      approveThenConvert({
        approve: async () => {
          throw new Error('Erro ao aprovar')
        },
        convert,
      }),
    ).rejects.toThrow('Erro ao aprovar')
    expect(convert).not.toHaveBeenCalled()
  })
})

describe('payloads (schema-first)', () => {
  it('requires a rejection reason of at least 3 characters', () => {
    expect(buildRejectPayload({ internalNotes: null }, '  ')).toMatchObject({
      ok: false,
    })
    expect(buildRejectPayload({ internalNotes: null }, 'ok')).toMatchObject({
      ok: false,
    })
    expect(
      buildRejectPayload({ internalNotes: 'nota' }, 'Fora do escopo'),
    ).toEqual({
      ok: true,
      payload: { reason: 'Fora do escopo', internalNotes: 'nota' },
    })
  })

  it('re-sends the existing internal notes (the API overwrites them)', () => {
    expect(buildReviewPayload({ internalNotes: 'confirmar faixa' })).toEqual({
      internalNotes: 'confirmar faixa',
    })
    expect(buildApprovePayload({ internalNotes: 'x' })).toEqual({
      internalNotes: 'x',
    })
    expect(buildApprovePayload({ internalNotes: null })).toEqual({})
  })

  it('converts with the defaults and one visit for an on-site request', () => {
    const lab = buildConvertPayload(
      { deliveryMethod: 'dropoff', preferredVisitDate: null },
      [{ itemId: 1, serviceId: 100 }],
      undefined,
    )
    expect(lab).toEqual({
      items: [{ itemId: 1, serviceId: 100 }],
    })
    const onsite = buildConvertPayload(
      {
        deliveryMethod: 'onsite',
        preferredVisitDate: '2026-12-15T00:00:00.000Z',
      },
      [{ itemId: 1, serviceId: 100 }],
      '2026-12-15',
    )
    expect(onsite.visit).toMatchObject({ technicianId: null })
    expect(onsite.visit?.scheduledAt).toEqual(expect.any(String))
    expect(onsite.items[0]?.dueDate).toEqual(expect.any(String))
  })
})
