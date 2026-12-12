import { describe, expect, it } from 'vitest'
import { ENDPOINT_GROUPS } from '@calibra-facil/contracts'
import {
  roles,
  type PermissionCheck,
  type RoleName,
} from '@calibra-facil/auth/access'

import { offlineSearchNotice, resolveSearchScope } from './availability'
import { SEARCH_FETCHERS } from './sources'

function canAs(role: RoleName) {
  return (permission: PermissionCheck) =>
    roles[role].authorize(permission).success
}

describe('what the search asks', () => {
  it('asks only the registers whose list the role may read', () => {
    const everything = resolveSearchScope({ can: () => true, offline: false })
    expect(everything.types).toEqual([
      'job',
      'serviceOrder',
      'request',
      'asset',
      'customer',
      'standard',
      'method',
      'certificate',
      'nonConformance',
      'capa',
    ])

    const denied = new Set(['client', 'non_conformance'])
    const limited = resolveSearchScope({
      can: (permission) =>
        !Object.keys(permission).some((key) => denied.has(key)),
      offline: false,
    })
    expect(limited.types).not.toContain('customer')
    expect(limited.types).not.toContain('nonConformance')
    expect(limited.types).toContain('job')
    expect(limited.unavailable).toEqual(
      expect.arrayContaining([
        { type: 'customer', reason: 'permission' },
        { type: 'nonConformance', reason: 'permission' },
      ]),
    )
  })

  it('follows the real roles: a member reads, nobody is asked what they cannot read', () => {
    for (const role of [
      'owner',
      'admin',
      'technician',
      'operator',
      'member',
    ] as const) {
      const scope = resolveSearchScope({ can: canAs(role), offline: false })
      for (const fetcher of scope.fetchers) {
        expect(roles[role].authorize(fetcher.permission).success).toBe(true)
      }
    }
  })

  it('asks for nothing when the role reads nothing', () => {
    const scope = resolveSearchScope({ can: () => false, offline: false })
    expect(scope.fetchers).toEqual([])
    expect(scope.types).toEqual([])
  })

  it('every register carries the permission of its list endpoint', () => {
    const listPermissions: Record<string, unknown> = {
      jobs: ENDPOINT_GROUPS.jobs.list.permission,
      serviceOrders: ENDPOINT_GROUPS.serviceOrders.list.permission,
      calibrationRequests: ENDPOINT_GROUPS.calibrationRequests.list.permission,
      assets: ENDPOINT_GROUPS.assets.list.permission,
      customers: ENDPOINT_GROUPS.customers.list.permission,
      standards: ENDPOINT_GROUPS.standards.list.permission,
      methods: ENDPOINT_GROUPS.methods.list.permission,
      nonConformances: ENDPOINT_GROUPS.nonConformances.list.permission,
      capas: ENDPOINT_GROUPS.capas.list.permission,
    }
    expect(SEARCH_FETCHERS.map((fetcher) => fetcher.namespace).sort()).toEqual(
      Object.keys(listPermissions).sort(),
    )
    for (const fetcher of SEARCH_FETCHERS) {
      expect(listPermissions[fetcher.namespace]).toEqual(fetcher.permission)
    }
  })
})

describe('offline on the desktop', () => {
  it('leaves out the registers whose list is cloud-only, and says so', () => {
    const scope = resolveSearchScope({ can: () => true, offline: true })
    expect(scope.types).toEqual([
      'job',
      'serviceOrder',
      'asset',
      'customer',
      'standard',
      'method',
      'certificate',
    ])
    expect(
      scope.unavailable
        .filter((entry) => entry.reason === 'offline')
        .map((entry) => entry.type),
    ).toEqual(['request', 'nonConformance', 'capa'])
    expect(offlineSearchNotice(scope)).toBe(
      'Busca offline: calibrações, ordens de serviço, instrumentos, clientes, padrões e métodos no dispositivo. Não pesquisáveis sem conexão: solicitações, não conformidades e CAPA.',
    )
  })

  it('is silent online, and when permission (not the connection) left a type out', () => {
    expect(
      offlineSearchNotice(
        resolveSearchScope({ can: () => true, offline: false }),
      ),
    ).toBeNull()
    const noRequests = resolveSearchScope({
      can: (permission) => !('request' in permission),
      offline: false,
    })
    expect(offlineSearchNotice(noRequests)).toBeNull()
  })
})
