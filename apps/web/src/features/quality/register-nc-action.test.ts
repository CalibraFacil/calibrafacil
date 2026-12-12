import { describe, expect, it, vi } from 'vitest'

import { roleCan } from '@/components/list/peek-access'

import { registerNcAction } from './register-nc-action'

describe('registerNcAction (spec §3.7 "Registrar NC" from a source)', () => {
  it('opens the NC form pre-filled from the job', () => {
    const navigate = vi.fn()
    const action = registerNcAction(
      { kind: 'job', id: 41, code: 'CAL-2026-0041' },
      { navigate, can: roleCan('technician') },
    )
    expect(action).toMatchObject({
      label: 'Registrar NC',
      section: 'Qualidade',
    })
    expect(action.disabledReason).toBeUndefined()
    action.onSelect()
    expect(navigate).toHaveBeenCalledWith({
      to: '/dashboard/nc/new',
      search: { jobId: 41, jobCode: 'CAL-2026-0041' },
    })
  })

  it('names the standard and stays listed, disabled with the reason, for a role that cannot create', () => {
    const navigate = vi.fn()
    const action = registerNcAction(
      { kind: 'standard', id: 5 },
      { navigate, can: roleCan('member') },
    )
    expect(action.disabledReason).toBe(
      'Seu papel não permite registrar não conformidades.',
    )
    expect(
      registerNcAction(
        { kind: 'standard', id: 5 },
        { navigate, can: roleCan('admin') },
      ).disabledReason,
    ).toBeUndefined()
  })

  it('opens the NC form naming the service order', () => {
    const navigate = vi.fn()
    registerNcAction(
      { kind: 'service_order', id: 9, code: 'OS-0009' },
      { navigate, can: roleCan('technician') },
    ).onSelect()
    expect(navigate).toHaveBeenCalledWith({
      to: '/dashboard/nc/new',
      search: { serviceOrderId: 9, serviceOrderCode: 'OS-0009' },
    })
  })

  it('opens the NC form naming the instrument, as an instrument NC', () => {
    const navigate = vi.fn()
    registerNcAction(
      { kind: 'asset', id: 3, code: 'LCB-BAL-005' },
      { navigate, can: roleCan('technician') },
    ).onSelect()
    expect(navigate).toHaveBeenCalledWith({
      to: '/dashboard/nc/new',
      search: { assetId: 3, assetCode: 'LCB-BAL-005', type: 'equipment' },
    })
  })
})
