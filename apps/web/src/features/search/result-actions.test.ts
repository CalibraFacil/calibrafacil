import { describe, expect, it } from 'vitest'
import {
  roles,
  type PermissionCheck,
  type RoleName,
} from '@calibra-facil/auth/access'

import { resultActions } from './result-actions'
import type { SearchHit } from './types'

function canAs(role: RoleName) {
  return (permission: PermissionCheck) =>
    roles[role].authorize(permission).success
}

const job: SearchHit = {
  key: 'job:1',
  type: 'job',
  title: 'CAL-2026-0125',
  code: 'CAL-2026-0125',
  subtitle: 'Marte · Paquímetro · Em revisão',
  href: '/dashboard/jobs/CAL-2026-0125',
  peekId: 'CAL-2026-0125',
  listPath: '/dashboard/jobs',
  status: 'REVIEW',
  codes: ['CAL-2026-0125'],
  keys: [],
  names: ['Marte'],
}

function ids(hit: SearchHit, role: RoleName) {
  return resultActions(hit, canAs(role)).map((action) => action.id)
}

describe('result actions', () => {
  it('opens first, then the next step, the peek, a new tab and the number', () => {
    expect(ids(job, 'admin')).toEqual([
      'open',
      'next-step',
      'peek',
      'new-tab',
      'copy',
    ])
  })

  it('the peek rides on ?peek= with the record id, and only where a list has one', () => {
    const peek = resultActions(job, canAs('admin')).find((a) => a.id === 'peek')
    expect(peek?.effect).toEqual({
      kind: 'navigate',
      href: '/dashboard/jobs?peek=CAL-2026-0125',
    })
    const method: SearchHit = {
      ...job,
      type: 'method',
      peekId: null,
      listPath: null,
    }
    expect(ids(method, 'admin')).not.toContain('peek')
  })

  it('the review step is for the approver: others see it disabled, with the reason', () => {
    const forAdmin = resultActions(job, canAs('admin')).find(
      (a) => a.id === 'next-step',
    )
    expect(forAdmin?.label).toBe('Abrir para revisão')
    expect(forAdmin?.disabledReason).toBeUndefined()

    const forTechnician = resultActions(job, canAs('technician')).find(
      (a) => a.id === 'next-step',
    )
    expect(forTechnician?.disabledReason).toBe('Exige perfil de aprovador')
    // Still only a navigation to the record.
    expect(forTechnician?.effect).toEqual({ kind: 'navigate', href: job.href })
  })

  it('an execution in progress continues on the execute page, for who executes', () => {
    const running = { ...job, status: 'IN_PROGRESS' }
    const forTechnician = resultActions(running, canAs('technician')).find(
      (a) => a.id === 'next-step',
    )
    expect(forTechnician).toMatchObject({
      label: 'Continuar a execução',
      effect: { kind: 'navigate', href: `${job.href}/execute` },
    })
    expect(forTechnician?.disabledReason).toBeUndefined()
    const forMember = resultActions(running, canAs('member')).find(
      (a) => a.id === 'next-step',
    )
    expect(forMember?.disabledReason).toBeDefined()
  })

  it('has no next step for a settled record', () => {
    expect(ids({ ...job, status: 'APPROVED' }, 'admin')).not.toContain(
      'next-step',
    )
    expect(ids({ ...job, status: null }, 'admin')).not.toContain('next-step')
  })

  it('never runs anything but a navigation, a new tab or a copy', () => {
    const statuses = [
      'DRAFT',
      'IN_PROGRESS',
      'REVIEW',
      'REJECTED',
      'RENDER_FAILED',
      'APPROVED',
    ]
    for (const status of statuses) {
      for (const action of resultActions({ ...job, status }, canAs('admin'))) {
        expect(['navigate', 'new-tab', 'copy']).toContain(action.effect.kind)
      }
    }
  })

  it('copies the number, or the certificate number for a certificate', () => {
    const copy = resultActions(job, canAs('admin')).find((a) => a.id === 'copy')
    expect(copy?.effect).toEqual({
      kind: 'copy',
      text: 'CAL-2026-0125',
      what: 'CAL-2026-0125',
    })
    const certificate: SearchHit = {
      ...job,
      key: 'certificate:1',
      type: 'certificate',
      title: 'Certificado 2026-0142',
      code: null,
      status: 'APPROVED',
    }
    expect(
      resultActions(certificate, canAs('admin')).find((a) => a.id === 'copy')
        ?.label,
    ).toBe('Copiar número do certificado')
    const customer: SearchHit = {
      ...job,
      type: 'customer',
      code: null,
      status: null,
    }
    expect(ids(customer, 'admin')).not.toContain('copy')
  })

  it("an NC awaiting its disposition is the approver's step", () => {
    const nc: SearchHit = {
      ...job,
      key: 'nonConformance:3',
      type: 'nonConformance',
      href: '/dashboard/nc/3',
      status: 'open',
      peekId: null,
      listPath: null,
    }
    const step = resultActions(nc, canAs('admin')).find(
      (a) => a.id === 'next-step',
    )
    expect(step?.label).toBe('Abrir para definir a disposição')
    expect(step?.disabledReason).toBeUndefined()
    expect(
      resultActions(nc, canAs('technician')).find((a) => a.id === 'next-step')
        ?.disabledReason,
    ).toBeDefined()
  })
})
