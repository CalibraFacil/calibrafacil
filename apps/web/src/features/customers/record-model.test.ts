import { describe, expect, it } from 'vitest'
import type { RoleName } from '@calibra-facil/auth/access'

import { roleCan } from '@/components/list/peek-access'
import {
  CUSTOMER_TABS,
  buildCustomerTimeline,
  customerPrimaryCommand,
  customerSecondaryCommands,
  customerTabFor,
  customerTabOfView,
  customerWorkInProgress,
} from './record-model'

const customer = {
  identifiers: [
    {
      id: 1,
      scheme: 'BR_CNPJ',
      value: '44718903000188',
      display: '44.718.903/0001-88',
      issuingCountry: 'BR',
      isPrimary: true,
      validationState: 'valid' as const,
      verification: null,
    },
  ],
}

describe('customer tabs', () => {
  it('keeps at most four tabs: views never needed together', () => {
    expect(CUSTOMER_TABS.map((tab) => tab.label)).toEqual([
      'Visão geral',
      'Instrumentos',
      'Calibrações',
      'Pedidos',
    ])
  })

  it('lights the parent tab on a sub-view: certificates under calibrations, the qualification under the overview', () => {
    expect(customerTabOfView('certificates')).toBe('calibrations')
    expect(customerTabOfView('compliance')).toBe('overview')
    expect(customerTabOfView('orders')).toBe('orders')
  })

  it('reads the open tab from the path', () => {
    expect(customerTabFor('/dashboard/clients/abc/orders', 'abc')).toBe(
      'orders',
    )
    expect(customerTabFor('/dashboard/clients/abc/certificates', 'abc')).toBe(
      'certificates',
    )
    expect(customerTabFor('/dashboard/clients/abc/users', 'abc')).toBe('users')
    expect(customerTabFor('/dashboard/clients/abc/info', 'abc')).toBe('info')
    expect(customerTabFor('/dashboard/clients/abc', 'abc')).toBe('overview')
    expect(customerTabFor('/dashboard/clients/abc/whatever', 'abc')).toBe(
      'overview',
    )
  })
})

function primaryFor(role: RoleName) {
  return customerPrimaryCommand(roleCan(role), customer)?.id ?? null
}

describe('customerPrimaryCommand (per role)', () => {
  it('is "Nova OS" for the lab roles that may open one', () => {
    for (const role of ['owner', 'admin', 'operator'] as const) {
      expect(primaryFor(role), role).toBe('new-service-order')
    }
  })

  it('is "Nova calibração" for a technician (no service order create)', () => {
    expect(primaryFor('technician')).toBe('new-calibration')
  })

  it('never offers a member a command it cannot run', () => {
    expect(primaryFor('member')).not.toBe('new-calibration')
  })
})

describe('customerSecondaryCommands', () => {
  it('dims what the role cannot do, with the reason', () => {
    const can = roleCan('technician')
    const primary = customerPrimaryCommand(can, customer)
    const commands = customerSecondaryCommands(can, customer, primary)
    expect(commands.map((command) => command.id)).not.toContain(primary?.id)
    expect(commands.find((command) => command.id === 'portal')).toEqual({
      id: 'portal',
      label: 'Gerenciar acesso ao portal',
      disabledReason: 'Seu papel não gerencia o portal do cliente.',
    })
    expect(
      commands.find((command) => command.id === 'copy-tax-id'),
    ).toBeDefined()
  })

  it('has no "Copiar CNPJ" without a CNPJ', () => {
    const can = roleCan('admin')
    const commands = customerSecondaryCommands(can, { identifiers: [] }, null)
    expect(commands.some((command) => command.id === 'copy-tax-id')).toBe(false)
  })
})

describe('customer work and timeline', () => {
  const jobs = [
    {
      id: 1,
      jobId: 'CAL-1',
      status: 'REVIEW' as const,
      createdAt: '2026-12-01T10:00:00.000Z',
      updatedAt: '2026-12-02T10:00:00.000Z',
      assetName: 'Balança',
    },
    {
      id: 2,
      jobId: 'CAL-2',
      status: 'APPROVED' as const,
      channel: 'portal' as const,
      createdAt: '2026-11-01T10:00:00.000Z',
      approvedAt: '2026-11-05T10:00:00.000Z',
      assetName: 'Manômetro',
    },
  ]
  const requests = [
    {
      id: 9,
      publicId: 'req-9',
      status: 'PENDING' as const,
      channel: 'portal' as const,
      observations: null,
      requestedDueDate: null,
      submittedAt: '2026-12-03T10:00:00.000Z',
      reviewedAt: null,
      approvedAt: null,
      rejectedAt: null,
      convertedAt: null,
      customerId: 2,
      customerName: 'Cliente',
      submittedByName: 'Maria',
      itemCount: 2,
    },
    {
      id: 8,
      publicId: 'req-8',
      status: 'CONVERTED' as const,
      channel: 'portal' as const,
      observations: null,
      requestedDueDate: null,
      submittedAt: '2026-10-03T10:00:00.000Z',
      reviewedAt: null,
      approvedAt: null,
      rejectedAt: null,
      convertedAt: null,
      customerId: 2,
      customerName: 'Cliente',
      submittedByName: null,
      itemCount: 1,
    },
  ]

  it('keeps only open work', () => {
    const work = customerWorkInProgress({
      jobs,
      serviceOrders: [],
      requests,
    })
    expect(work.jobs.map((job) => job.id)).toEqual([1])
    expect(work.requests.map((request) => request.id)).toEqual([9])
  })

  it('merges sources newest first', () => {
    const events = buildCustomerTimeline({
      auditLog: [
        {
          id: 1,
          action: 'group_assignment',
          performedAt: '2026-09-01T10:00:00.000Z',
          performedByName: 'Ana',
        },
      ],
      jobs,
      serviceOrders: [],
      requests,
    })
    expect(events.map((event) => event.title)).toEqual([
      'Solicitação nº 9 enviada pelo portal',
      'Calibração CAL-1: em revisão',
      'Calibração CAL-2 aprovada',
      'Solicitação nº 8 enviada pelo portal',
      'Vinculado a um grupo',
    ])
    expect(events[0]?.actor).toBe('Maria')
  })
})
