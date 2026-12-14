import { describe, expect, it } from 'vitest'
import type {
  CustomerOotEvent,
  JobListItem,
  ServiceOrdersListResponse,
} from '@calibra-facil/contracts'
import type { RoleName } from '@calibra-facil/auth/access'

import { roleCan } from '@/components/list/peek-access'
import {
  assetPrimaryCommand,
  assetSecondaryCommands,
  buildAssetTimeline,
  dueDistance,
  filterAssetTimeline,
} from './record-model'

const active = { status: 'ACTIVE' }
const scrapped = { status: 'SCRAPPED' }

function job(overrides: Partial<JobListItem>): JobListItem {
  return {
    id: 1,
    jobId: 'CAL-2026-0001',
    publicId: 'job-1',
    certificateName: null,
    status: 'DRAFT',
    dueDate: null,
    performedAt: null,
    createdAt: '2026-10-01T10:00:00.000Z',
    updatedAt: '2026-10-01T10:00:00.000Z',
    approvedAt: null,
    customerId: 2,
    customerName: 'Cliente',
    customerPublicId: 'customer-2',
    assetId: 7,
    assetName: 'Balança',
    assetPublicId: 'asset-7',
    assetTag: 'BAL-001',
    serviceId: 1,
    serviceName: 'Calibração de balança',
    technicianId: null,
    technicianName: null,
    isOverdue: null,
    daysUntilDue: null,
    ...overrides,
  }
}

type Order = ServiceOrdersListResponse['data'][number]

function order(overrides: Partial<Order>): Order {
  return {
    id: 10,
    publicId: 'so-10',
    serviceOrderNumber: 'OS-2026-0010',
    customerName: 'Cliente',
    assetName: 'Balança',
    assetSerialNumber: null,
    status: 'opened',
    statusLabel: 'Aberta',
    priority: 'normal',
    responsibleTechnicianName: null,
    openedAt: '2026-11-02T10:00:00.000Z',
    quotedAt: null,
    approvedAt: null,
    totalApprovedCents: 0,
    totalQuotedCents: 0,
    unitName: null,
    ...overrides,
  }
}

function primaryFor(role: RoleName, asset = active) {
  return assetPrimaryCommand(roleCan(role), asset)
}

describe('assetPrimaryCommand (the legal next command per role)', () => {
  it('is "Nova calibração" for every role that may open a calibration: the card says when it falls due', () => {
    for (const role of ['owner', 'admin', 'technician'] as const) {
      expect(primaryFor(role)?.id, role).toBe('new-calibration')
    }
  })

  it('keeps "Nova calibração" disabled with the reason on a retired instrument', () => {
    expect(primaryFor('admin', scrapped)).toEqual({
      id: 'new-calibration',
      label: 'Nova calibração',
      disabledReason: 'Instrumento descartado: fora do controle de calibração.',
    })
  })

  it('offers no command the client portal role cannot run', () => {
    const primary = primaryFor('client_user')
    expect(primary?.id).not.toBe('new-service-order')
    expect(primary?.id).not.toBe('new-calibration')
  })
})

describe('assetSecondaryCommands', () => {
  it('lists every other command, with the role reason on unavailable ones', () => {
    const can = roleCan('member')
    const primary = assetPrimaryCommand(can, active)
    const secondary = assetSecondaryCommands(can, active, primary)
    expect(secondary.map((command) => command.id)).not.toContain(primary?.id)
    expect(
      secondary.find((command) => command.id === 'new-calibration'),
    ).toEqual({
      id: 'new-calibration',
      label: 'Nova calibração',
      disabledReason: 'Seu papel não abre calibrações.',
    })
    expect(secondary.find((command) => command.id === 'edit')).toEqual({
      id: 'edit',
      label: 'Editar instrumento',
      disabledReason: 'Seu papel não edita instrumentos.',
    })
  })
})

describe('dueDistance', () => {
  it('says the distance to the next calibration', () => {
    expect(dueDistance(null)).toBeNull()
    expect(dueDistance(0)).toBe('hoje')
    expect(dueDistance(1)).toBe('em 1 dia')
    expect(dueDistance(-3)).toBe('há 3 dias')
  })
})

describe('buildAssetTimeline', () => {
  const oot: CustomerOotEvent = {
    id: 5,
    status: 'OPEN',
    detectedAt: '2026-12-01T09:00:00.000Z',
    assetId: 7,
    assetPublicId: 'asset-7',
    assetTag: 'BAL-001',
    assetName: 'Balança',
    jobId: 3,
    jobPublicId: 'job-3',
    jobIdentifier: 'CAL-2026-0003',
    assessmentDecision: null,
    assessmentCreatedAt: null,
  }
  const entries = buildAssetTimeline({
    assetId: 7,
    auditLog: [
      {
        id: 1,
        action: 'update',
        performedAt: '2026-09-01T10:00:00.000Z',
        performerName: 'Ana',
        changes: { tag: { old: 'A', new: 'B' } },
      },
    ],
    jobs: [
      job({
        id: 3,
        jobId: 'CAL-2026-0003',
        status: 'APPROVED',
        approvedAt: '2026-11-20T10:00:00.000Z',
      }),
    ],
    serviceOrders: [order({})],
    ootEvents: [oot, { ...oot, id: 6, assetId: 99 }],
  })

  it('merges every source newest first, with only this instrument’s OOT events', () => {
    expect(entries.map((entry) => entry.event.title)).toEqual([
      'Fora de tolerância (como encontrado) na calibração CAL-2026-0003',
      'Calibração CAL-2026-0003 aprovada',
      'OS OS-2026-0010 aberta',
      'Calibração CAL-2026-0003 aberta',
      'Dados alterados',
    ])
  })

  it('diffs a known field of an edit', () => {
    const edit = entries.find((entry) => entry.category === 'changes')
    expect(edit?.event.changes).toEqual([{ field: 'Tag', from: 'A', to: 'B' }])
  })

  it('filters by category', () => {
    expect(filterAssetTimeline(entries, 'service-orders')).toHaveLength(1)
    expect(filterAssetTimeline(entries, 'calibrations')).toHaveLength(3)
    expect(filterAssetTimeline(entries, 'all')).toHaveLength(5)
  })
})
