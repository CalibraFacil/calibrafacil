import { buildOrganizationUnit } from '@calibra-facil/contracts/fixtures'
import { describe, expect, it } from 'vitest'

import type {
  GovernanceActivityEntry,
  GovernanceMember,
  OrganizationMember,
  OrganizationUnit,
} from '@/features/settings/types'
import {
  accreditationStatusBadge,
  accreditationMissing,
  accreditationNumberError,
  withAccreditationBody,
  buildOrganizationIdentityPayload,
  buildOrganizationIsoPayload,
  buildDraftAssignmentsForMember,
  canDeleteOrganization,
  createAssignmentDrafts,
  createOrganizationIdentityDraft,
  createOrganizationIsoDraft,
  createUnitNameDrafts,
  dateInputToIso,
  describeInvitationCounts,
  describeRoleChange,
  roleChangeNeedsConfirmation,
  formatInvitationTimeRemaining,
  getGovernanceActivityDescription,
  getGovernanceActivityLabel,
  getAccreditationPreviewStatus,
  getInviterName,
  getOrganizationRoleLabel,
  getPersistedAssignmentsForMember,
  getUnitAssignmentRoleLabel,
  hasAssignmentChanges,
  isEditableUnitAssignmentRole,
  isGlobalMemberRole,
  mergeUnitNameDrafts,
  organizationAssignmentQueryKeys,
  organizationInvitationsQueryKey,
  organizationMembersQueryKey,
  organizationRoleGovernanceQueryKeys,
  organizationUnitGovernanceQueryKeys,
  updateAssignmentDraftOverride,
} from './organization-model'

const units: OrganizationUnit[] = [
  buildOrganizationUnit({
    id: 2,
    name: 'Laboratório Sul',
    slug: 'lab-sul',
    isDefault: false,
  }),
  buildOrganizationUnit({ id: 1, name: 'Matriz', slug: 'matriz' }),
]

function createGovernanceMember(): GovernanceMember {
  return {
    id: 'member-1',
    userId: 'user-1',
    role: 'technician',
    name: 'Ana',
    email: 'ana@example.com',
    createdAt: '2026-01-01T00:00:00.000Z',
    assignments: [
      {
        unitId: 2,
        unitName: 'Laboratório Sul',
        role: 'technician',
      },
    ],
  }
}

function createActivity(
  overrides: Partial<GovernanceActivityEntry>,
): GovernanceActivityEntry {
  return {
    id: 1,
    action: 'unit.created',
    entityType: 'organization_unit',
    entityId: '1',
    createdAt: '2026-01-01T00:00:00.000Z',
    details: null,
    unit: null,
    actorUser: null,
    ...overrides,
  }
}

describe('organization-model', () => {
  it('maps global and unit roles to user-facing labels', () => {
    expect(isGlobalMemberRole('admin')).toBe(true)
    expect(isGlobalMemberRole('owner')).toBe(false)
    expect(isEditableUnitAssignmentRole('unit_admin')).toBe(true)
    expect(isEditableUnitAssignmentRole('owner')).toBe(false)
    expect(getOrganizationRoleLabel('owner')).toBe('Proprietário')
    expect(getOrganizationRoleLabel('client_user')).toBe('Cliente')
    expect(getUnitAssignmentRoleLabel('unit_admin')).toBe('Admin. da unidade')
  })

  it('describes governance activity records', () => {
    expect(
      getGovernanceActivityLabel(
        createActivity({ action: 'unit.assignments.updated' }),
      ),
    ).toBe('Atribuições por unidade atualizadas')
    expect(
      getGovernanceActivityDescription(
        createActivity({
          action: 'unit.assignments.updated',
          details: {
            after: [{ unitId: 1, role: 'member' }],
            scopedUnitIds: [1, 2],
          },
        }),
      ),
    ).toBe('1 atribuição ativa em 2 unidades.')
    expect(
      getGovernanceActivityDescription(
        createActivity({
          action: 'member.role.updated',
          details: { after: { role: 'admin' } },
        }),
      ),
    ).toBe('Papel global definido como Administrador.')
    expect(
      getGovernanceActivityDescription(
        createActivity({ unit: { id: 1, name: 'Matriz' } }),
      ),
    ).toBe('Escopo afetado: Matriz.')
  })

  it('creates and normalizes assignment drafts', () => {
    const member = createGovernanceMember()
    const baseDrafts = createAssignmentDrafts([member], units)
    const draft = buildDraftAssignmentsForMember({
      memberId: member.id,
      units,
      baseDrafts,
      overrides: {
        [member.id]: {
          1: 'unit_admin',
          2: 'none',
          99: 'member',
        },
      },
    })

    expect(baseDrafts[member.id]).toEqual({ 1: 'none', 2: 'technician' })
    expect(draft).toEqual([{ unitId: 1, role: 'unit_admin' }])
    expect(getPersistedAssignmentsForMember(member)).toEqual([
      { unitId: 2, role: 'technician' },
    ])
    expect(hasAssignmentChanges(member, draft)).toBe(true)
    expect(
      hasAssignmentChanges(member, getPersistedAssignmentsForMember(member)),
    ).toBe(false)
    expect(
      updateAssignmentDraftOverride({
        current: {},
        memberId: member.id,
        unitId: 1,
        role: 'member',
      }),
    ).toEqual({ [member.id]: { 1: 'member' } })
  })

  it('builds organization profile and ISO drafts and payloads', () => {
    expect(
      createOrganizationIdentityDraft({
        name: 'Lab',
        slug: null,
      }),
    ).toEqual({ name: 'Lab', slug: '' })
    expect(
      buildOrganizationIdentityPayload({
        name: ' Lab  ',
        slug: '  ',
      }),
    ).toEqual({ name: 'Lab', slug: undefined })

    const isoDraft = createOrganizationIsoDraft({
      cnpj: '123',
      accreditationNumber: null,
      city: 'Curitiba',
      technicalManagerName: 'Ana',
    })
    expect(isoDraft).toMatchObject({
      cnpj: '123',
      accreditationNumber: '',
      city: 'Curitiba',
      technicalManagerName: 'Ana',
    })
    expect(
      buildOrganizationIsoPayload({
        ...isoDraft,
        cnpj: ' 123 ',
        city: ' ',
      }),
    ).toMatchObject({
      cnpj: '123',
      city: undefined,
      technicalManagerName: 'Ana',
    })

    // Vigência travels as an ISO string (Better Auth rejects Date-typed
    // fields on JSON bodies), start-of-day / end-of-day anchored in the
    // laboratory's zone (America/Sao_Paulo, -03:00). Empty stays
    // "" so the server clears the stored date (undefined would be skipped by
    // the partial update).
    expect(
      buildOrganizationIsoPayload({
        ...isoDraft,
        accreditationValidFrom: '2027-03-01',
        accreditationValidUntil: '2027-03-05',
      }),
    ).toMatchObject({
      accreditationValidFrom: '2027-03-01T03:00:00.000Z',
      accreditationValidUntil: '2027-03-06T02:59:59.999Z',
    })
    expect(buildOrganizationIsoPayload(isoDraft)).toMatchObject({
      accreditationValidFrom: '',
      accreditationValidUntil: '',
    })
  })

  it('REQ-RET-3: only the owner can delete the organization', () => {
    expect(canDeleteOrganization('owner')).toBe(true)
    for (const role of ['admin', 'operator', 'technician', 'member']) {
      expect(canDeleteOrganization(role), role).toBe(false)
    }
  })

  it('builds unit name drafts from units and local overrides', () => {
    const baseDrafts = createUnitNameDrafts(units)
    expect(baseDrafts).toEqual({ 1: 'Matriz', 2: 'Laboratório Sul' })
    expect(mergeUnitNameDrafts(baseDrafts, { 2: 'Sul atualizado' })).toEqual({
      1: 'Matriz',
      2: 'Sul atualizado',
    })
  })

  it('centralizes organization settings query invalidation keys', () => {
    expect(organizationUnitGovernanceQueryKeys('org-1')).toEqual([
      ['organization-units', 'org-1'],
      ['organization-governance-members', 'org-1'],
      ['organization-governance-activity', 'org-1'],
      ['dashboard-units', 'org-1'],
    ])
    expect(organizationAssignmentQueryKeys('org-1')).toEqual([
      ['organization-governance-members', 'org-1'],
      ['organization-governance-activity', 'org-1'],
      ['dashboard-units', 'org-1'],
    ])
    expect(organizationRoleGovernanceQueryKeys('org-1')).toEqual([
      ['organization-members', 'org-1'],
      ['organization-governance-members', 'org-1'],
      ['organization-governance-activity', 'org-1'],
    ])
    expect(organizationInvitationsQueryKey('org-1')).toEqual([
      'organization-invitations',
      'org-1',
    ])
    expect(organizationMembersQueryKey('org-1')).toEqual([
      'organization-members',
      'org-1',
    ])
  })

  it('formats invitation state and inviter names', () => {
    const now = new Date('2026-01-01T12:00:00.000Z')
    expect(
      formatInvitationTimeRemaining(new Date('2026-01-03T12:00:00Z'), now),
    ).toBe('2 dias')
    expect(
      formatInvitationTimeRemaining(new Date('2026-01-01T15:00:00Z'), now),
    ).toBe('3 horas')
    expect(
      formatInvitationTimeRemaining(new Date('2026-01-01T12:20:00Z'), now),
    ).toBe('20 minutos')
    expect(
      formatInvitationTimeRemaining(new Date('2026-01-01T11:00:00Z'), now),
    ).toBe('expirado')

    const members: OrganizationMember[] = [
      {
        id: 'member-1',
        userId: 'user-1',
        role: 'admin',
        createdAt: new Date('2026-01-01T00:00:00Z'),
        user: {
          id: 'user-1',
          name: 'Ana',
          email: 'ana@example.com',
        },
      },
    ]
    expect(getInviterName(members, 'user-1')).toBe('Ana')
    expect(getInviterName(members, 'missing')).toBeUndefined()
  })
})

describe('accreditation window as laboratory calendar days', () => {
  it('hydrates the date fields from new and legacy stored bounds', () => {
    // Written by the lab-day anchor (00:00 / 23:59:59.999 -03:00).
    expect(
      createOrganizationIsoDraft({
        accreditationValidFrom: '2027-03-01T03:00:00.000Z',
        accreditationValidUntil: '2027-03-06T02:59:59.999Z',
      }),
    ).toMatchObject({
      accreditationValidFrom: '2027-03-01',
      accreditationValidUntil: '2027-03-05',
    })
    // Legacy UTC anchor: exact UTC midnight start, UTC 23:59:59.999 end.
    expect(
      createOrganizationIsoDraft({
        accreditationValidFrom: new Date('2027-03-01T00:00:00.000Z'),
        accreditationValidUntil: new Date('2027-03-05T23:59:59.999Z'),
      }),
    ).toMatchObject({
      accreditationValidFrom: '2027-03-01',
      accreditationValidUntil: '2027-03-05',
    })
  })

  it('round-trips a typed day through the payload and back', () => {
    const draft = createOrganizationIsoDraft({
      accreditationValidFrom: '2027-03-01T03:00:00.000Z',
      accreditationValidUntil: '2027-03-06T02:59:59.999Z',
    })
    const payload = buildOrganizationIsoPayload(draft)
    expect(
      createOrganizationIsoDraft({
        accreditationValidFrom: payload.accreditationValidFrom,
        accreditationValidUntil: payload.accreditationValidUntil,
      }),
    ).toMatchObject({
      accreditationValidFrom: '2027-03-01',
      accreditationValidUntil: '2027-03-05',
    })
  })

  it('rejects days that are not on the calendar', () => {
    expect(dateInputToIso('2027-02-30', 'end')).toBe('')
    expect(dateInputToIso('01/03/2027', 'start')).toBe('')
    expect(dateInputToIso('  ', 'start')).toBe('')
  })

  it('previews the seal as active at 23:30 -03:00 on the last day and expired after', () => {
    const draft = {
      accreditationActive: true,
      accreditationNumber: '0123',
      accreditationBodyCode: 'cgcre' as const,
      accreditationBody: '',
      accreditationValidFrom: '2027-03-01',
      accreditationValidUntil: '2027-03-05',
    }
    expect(
      getAccreditationPreviewStatus(
        draft,
        new Date('2027-03-05T23:30:00-03:00'),
      ),
    ).toBe('active')
    expect(
      getAccreditationPreviewStatus(
        draft,
        new Date('2027-03-06T00:30:00-03:00'),
      ),
    ).toBe('expired')
  })
})

describe('describeInvitationCounts', () => {
  it('uses the real singular and plural for pending and sent', () => {
    expect(describeInvitationCounts(1, 1)).toBe('1 convite pendente')
    expect(describeInvitationCounts(2, 2)).toBe('2 convites pendentes')
    expect(describeInvitationCounts(1, 3)).toBe(
      '1 pendente de 3 convites enviados',
    )
    expect(describeInvitationCounts(2, 3)).toBe(
      '2 pendentes de 3 convites enviados',
    )
    expect(describeInvitationCounts(0, 1)).toBe(
      'Nenhum convite pendente (1 enviado)',
    )
    expect(describeInvitationCounts(0, 4)).toBe(
      'Nenhum convite pendente (4 enviados)',
    )
  })
})

describe('role changes', () => {
  it('confirms a change to or from the administrator role, not the others', () => {
    expect(roleChangeNeedsConfirmation('member', 'admin')).toBe(true)
    expect(roleChangeNeedsConfirmation('admin', 'technician')).toBe(true)
    expect(roleChangeNeedsConfirmation('member', 'technician')).toBe(false)
    expect(roleChangeNeedsConfirmation('operator', 'member')).toBe(false)
    expect(roleChangeNeedsConfirmation('admin', 'admin')).toBe(false)
  })

  it('says what the person gains or loses', () => {
    expect(describeRoleChange('Ana', 'member', 'admin')).toContain(
      'poderá alterar as configurações',
    )
    expect(describeRoleChange('Ana', 'admin', 'member')).toContain(
      'perde o acesso administrativo',
    )
  })
})

// Discussion #416: the accrediting body, and the number exactly as typed.
describe('accrediting body in the settings form', () => {
  const a2la = createOrganizationIsoDraft({
    accreditationActive: true,
    accreditationBodyCode: 'a2la',
    accreditationNumber: '7486.01',
  })

  it('REGRESSION #416: an A2LA number loads and saves as 7486.01, never 748601', () => {
    expect(a2la.accreditationNumber).toBe('7486.01')
    expect(a2la.accreditationBodyCode).toBe('a2la')
    expect(buildOrganizationIsoPayload(a2la)).toMatchObject({
      accreditationBodyCode: 'a2la',
      accreditationNumber: '7486.01',
    })
  })

  it('keeps a Cgcre number as digits, as before', () => {
    const cgcre = createOrganizationIsoDraft({
      accreditationBodyCode: 'cgcre',
      accreditationNumber: 'RBC 0123',
    })
    expect(cgcre.accreditationNumber).toBe('0123')
    expect(buildOrganizationIsoPayload(cgcre)).toMatchObject({
      accreditationBodyCode: 'cgcre',
      accreditationNumber: '0123',
    })
  })

  it('sends the free-text name only for another body', () => {
    expect(
      buildOrganizationIsoPayload({
        ...a2la,
        accreditationBody: 'stale',
      }).accreditationBody,
    ).toBeUndefined()
    expect(
      buildOrganizationIsoPayload({
        ...a2la,
        accreditationBodyCode: 'other',
        accreditationBody: ' Organismo Exemplo ',
      }).accreditationBody,
    ).toBe('Organismo Exemplo')
    const unchosen = createOrganizationIsoDraft({})
    expect(unchosen.accreditationBodyCode).toBe('')
    expect(buildOrganizationIsoPayload(unchosen).accreditationBodyCode).toBe(
      undefined,
    )
  })

  it('moving to Cgcre keeps only the digits; moving away keeps the number as typed', () => {
    expect(withAccreditationBody(a2la, 'cgcre').accreditationNumber).toBe(
      '748601',
    )
    expect(withAccreditationBody(a2la, 'ukas').accreditationNumber).toBe(
      '7486.01',
    )
    expect(withAccreditationBody(a2la, 'inmetro')).toBe(a2la)
  })

  it('says what is missing, and validates only length and characters', () => {
    expect(accreditationMissing(createOrganizationIsoDraft({}))).toBe('body')
    expect(
      accreditationMissing({ ...a2la, accreditationBodyCode: 'other' }),
    ).toBe('body_name')
    expect(accreditationMissing({ ...a2la, accreditationNumber: ' ' })).toBe(
      'number',
    )
    expect(accreditationMissing(a2la)).toBeNull()

    expect(accreditationNumberError(a2la)).toBeNull()
    expect(
      accreditationNumberError({ ...a2la, accreditationNumber: '<b>1</b>' }),
    ).not.toBeNull()
    expect(
      accreditationNumberError({
        ...a2la,
        accreditationNumber: '1'.repeat(65),
      }),
    ).not.toBeNull()
  })

  it('previews an A2LA accreditation as active, and one without a body as incomplete', () => {
    expect(getAccreditationPreviewStatus(a2la)).toBe('active')
    expect(
      getAccreditationPreviewStatus({ ...a2la, accreditationBodyCode: '' }),
    ).toBe('incomplete')
  })
})

// #416: the badge speaks of the seal only for Cgcre, which has one.
describe('accreditation status badge per body', () => {
  it('Cgcre (and a lab that has not chosen) keeps the seal', () => {
    const badge = accreditationStatusBadge(true)
    expect(badge.active.label).toBe('Selo ativo')
    expect(badge.inactive.label).toBe('Selo desativado')
  })

  it('any other body reads of the accreditation, never of a seal', () => {
    const badge = accreditationStatusBadge(false)
    expect(badge.active).toEqual({ label: 'Acreditação em vigor', tone: 'ok' })
    expect(badge.inactive).toEqual({
      label: 'Acreditação desativada',
      tone: 'neutral',
    })
    for (const state of Object.values(badge)) {
      expect(state.label).not.toMatch(/Selo/)
    }
  })
})
