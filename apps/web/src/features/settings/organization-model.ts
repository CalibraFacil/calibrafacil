import { plural, t } from '@lingui/core/macro'

import {
  accreditationBoundDay,
  accreditationDayToInstant,
  accreditationNumberProblem,
  ACCREDITATION_NUMBER_MAX_LENGTH,
  getAccreditationStatus,
  isAccreditationBodyCode,
  normalizeAccreditationNumber,
  type AccreditationBodyCode,
} from '@calibra-facil/shared'

import type {
  EditableUnitAssignmentRole,
  GovernanceActivityEntry,
  GovernanceMember,
  OrganizationMember,
  OrganizationUnit,
  UnitAssignmentRole,
} from '@/features/settings/types'
import type { SignalTone } from '@calibra-facil/shared/status-vocabulary'
import {
  formatInstant,
  formatTimeZoneOffset,
} from '@calibra-facil/shared/format'
import {
  DEFAULT_LAB_TIME_ZONE,
  isSupportedTimeZone,
  supportedTimeZones,
} from '@calibra-facil/shared/calendar-date'
import { sessionKeys } from '@/lib/query-keys'
import { organizationKeys } from './keys'

const GLOBAL_MEMBER_ROLES = [
  'member',
  'operator',
  'technician',
  'admin',
] as const

export type GlobalMemberRole = (typeof GLOBAL_MEMBER_ROLES)[number]

const GLOBAL_MEMBER_ROLE_SET = new Set<string>(GLOBAL_MEMBER_ROLES)

export const getOrganizationAvailableRoles = () =>
  [
    { value: 'member', label: t`Membro` },
    { value: 'operator', label: t`Operador` },
    { value: 'technician', label: t`Técnico` },
    { value: 'admin', label: t`Administrador` },
  ] as const satisfies ReadonlyArray<{
    value: GlobalMemberRole
    label: string
  }>

export const EDITABLE_UNIT_ASSIGNMENT_ROLES = [
  'none',
  'member',
  'technician',
  'unit_admin',
] as const satisfies ReadonlyArray<EditableUnitAssignmentRole>

const EDITABLE_UNIT_ASSIGNMENT_ROLE_SET = new Set<string>(
  EDITABLE_UNIT_ASSIGNMENT_ROLES,
)

export type AssignmentDrafts = Record<
  string,
  Record<number, EditableUnitAssignmentRole>
>

export type DraftUnitAssignment = {
  unitId: number
  role: UnitAssignmentRole
}

export type OrganizationIdentityInput = {
  name?: string | null
  slug?: string | null
}

export type OrganizationIsoInput = {
  cnpj?: string | null
  accreditationNumber?: string | null
  accreditationBodyCode?: string | null
  accreditationBody?: string | null
  accreditationActive?: boolean | null
  accreditationValidFrom?: Date | string | null
  accreditationValidUntil?: Date | string | null
  permissionariaAuthorizationNumber?: string | null
  permissionariaAuthorizationState?: string | null
  street?: string | null
  number?: string | null
  complement?: string | null
  neighbourhood?: string | null
  city?: string | null
  state?: string | null
  cep?: string | null
  phone?: string | null
  email?: string | null
  website?: string | null
  technicalManagerName?: string | null
  technicalManagerTitle?: string | null
  timeZone?: string | null
}

export type OrganizationIdentityDraft = {
  name: string
  slug: string
}

export type OrganizationIsoDraft = {
  cnpj: string
  accreditationNumber: string
  /** '' = not chosen yet. */
  accreditationBodyCode: AccreditationBodyCode | ''
  /** The body's name; used when the body is 'other'. */
  accreditationBody: string
  accreditationActive: boolean
  accreditationValidFrom: string
  accreditationValidUntil: string
  permissionariaAuthorizationNumber: string
  permissionariaAuthorizationState: string
  street: string
  number: string
  complement: string
  neighbourhood: string
  city: string
  state: string
  cep: string
  phone: string
  email: string
  website: string
  technicalManagerName: string
  technicalManagerTitle: string
  timeZone: string
}

export function isGlobalMemberRole(value: string): value is GlobalMemberRole {
  return GLOBAL_MEMBER_ROLE_SET.has(value)
}

export function isEditableUnitAssignmentRole(
  value: string,
): value is EditableUnitAssignmentRole {
  return EDITABLE_UNIT_ASSIGNMENT_ROLE_SET.has(value)
}

export function getOrganizationRoleLabel(role: string) {
  const labels: Record<string, string> = {
    owner: t`Proprietário`,
    admin: t`Administrador`,
    member: t`Membro`,
    operator: t`Operador`,
    technician: t`Técnico`,
    client_user: t`Cliente`,
  }
  return labels[role] || role
}

/**
 * A change to or from the administrator role moves who can change the
 * laboratory's settings, units and members, so it is confirmed before it is
 * saved; the other roles are a routine reassignment and apply on select.
 */
export function roleChangeNeedsConfirmation(
  from: string,
  to: GlobalMemberRole,
): boolean {
  return from !== to && (from === 'admin' || to === 'admin')
}

/** What a confirmed role change means for the person, for the dialog. */
export function describeRoleChange(
  name: string,
  from: string,
  to: GlobalMemberRole,
): string {
  const toLabel = getOrganizationRoleLabel(to)
  if (to === 'admin') {
    return t`${name} passa a ser ${toLabel} e poderá alterar as configurações, as unidades e as funções de todo o laboratório.`
  }
  const fromLabel = getOrganizationRoleLabel(from)
  return t`${name} deixa de ser ${fromLabel}: perde o acesso administrativo ao laboratório e passa a ${toLabel}.`
}

export function getUnitAssignmentRoleLabel(role: EditableUnitAssignmentRole) {
  const labels: Record<EditableUnitAssignmentRole, string> = {
    none: t`Sem acesso`,
    member: t`Membro`,
    technician: t`Técnico`,
    unit_admin: t`Admin. da unidade`,
  }
  return labels[role] || role
}

function optionalTrimmed(value: string) {
  const trimmed = value.trim()
  return trimmed || undefined
}

/** Closing the laboratory down is the owner's call alone (the API enforces it). */
export function canDeleteOrganization(role: string) {
  return role === 'owner'
}

export function createOrganizationIdentityDraft(
  organization: OrganizationIdentityInput,
): OrganizationIdentityDraft {
  return {
    name: organization.name ?? '',
    slug: organization.slug ?? '',
  }
}

export function buildOrganizationIdentityPayload(
  draft: OrganizationIdentityDraft,
) {
  return {
    name: draft.name.trim(),
    slug: optionalTrimmed(draft.slug),
  }
}

/**
 * Hydrate a stored window bound into the <input type="date"> value: the
 * laboratory calendar day it names (legacy UTC-anchored values included).
 */
function toDateInputValue(value: Date | string | null | undefined): string {
  return accreditationBoundDay(value) ?? ''
}

/**
 * Form date ("2027-03-01") → ISO instant for the Better Auth payload;
 * empty stays "" so the field clears (the server transform stores "" as
 * NULL; undefined would be skipped by the partial update, leaving a stale
 * date in place). `validFrom` anchors at 00:00 and `validUntil` at 23:59:59.999
 * of that day in the laboratory's (active) zone, so the final
 * vigência day is inclusive (a certificate emitted at 23:30 -03:00 on the
 * validUntil date is still inside the window).
 */
export function dateInputToIso(value: string, bound: 'start' | 'end'): string {
  const trimmed = value.trim()
  if (!trimmed) return ''
  const date = accreditationDayToInstant(trimmed, bound)
  return date ? date.toISOString() : ''
}

/**
 * The settings seal preview's status for the form as typed: the draft window
 * days anchored exactly as they will be saved (laboratory days).
 */
export function getAccreditationPreviewStatus(
  draft: Pick<
    OrganizationIsoDraft,
    | 'accreditationActive'
    | 'accreditationNumber'
    | 'accreditationBodyCode'
    | 'accreditationBody'
    | 'accreditationValidFrom'
    | 'accreditationValidUntil'
  >,
  now: Date = new Date(),
) {
  return getAccreditationStatus(
    {
      accreditationActive: draft.accreditationActive,
      accreditationNumber: draft.accreditationNumber,
      accreditationBodyCode: draft.accreditationBodyCode || null,
      accreditationBody: draft.accreditationBody,
      accreditationValidFrom:
        dateInputToIso(draft.accreditationValidFrom, 'start') || null,
      accreditationValidUntil:
        dateInputToIso(draft.accreditationValidUntil, 'end') || null,
    },
    now,
  )
}

/**
 * What the accreditation still lacks before the seal (or the text block) can
 * print, for the status badge: the body, the body's name ('other'), the number,
 * or nothing.
 */
export function accreditationMissing(
  draft: Pick<
    OrganizationIsoDraft,
    'accreditationBodyCode' | 'accreditationBody' | 'accreditationNumber'
  >,
): 'body' | 'body_name' | 'number' | null {
  if (!draft.accreditationBodyCode) return 'body'
  if (
    draft.accreditationBodyCode === 'other' &&
    !draft.accreditationBody.trim()
  )
    return 'body_name'
  const number =
    draft.accreditationBodyCode === 'cgcre'
      ? normalizeAccreditationNumber(draft.accreditationNumber)
      : draft.accreditationNumber.trim()
  return number ? null : 'number'
}

/**
 * Choosing the body. A Cgcre number is its digits (the seal prints "CAL"
 * before them), so moving to Cgcre keeps only the digits typed; any other body
 * keeps the number exactly as typed.
 */
export function withAccreditationBody(
  draft: OrganizationIsoDraft,
  code: string,
): OrganizationIsoDraft {
  if (!isAccreditationBodyCode(code)) return draft
  return {
    ...draft,
    accreditationBodyCode: code,
    accreditationNumber:
      code === 'cgcre'
        ? normalizeAccreditationNumber(draft.accreditationNumber)
        : draft.accreditationNumber,
  }
}

/**
 * Why another body's number cannot be saved (length and characters only; the
 * number is never rewritten), or null. A Cgcre number is digits by construction.
 */
export function accreditationNumberError(
  draft: Pick<
    OrganizationIsoDraft,
    'accreditationBodyCode' | 'accreditationNumber'
  >,
): string | null {
  if (draft.accreditationBodyCode === 'cgcre') return null
  switch (accreditationNumberProblem(draft.accreditationNumber)) {
    case 'too_long':
      return t`No máximo ${ACCREDITATION_NUMBER_MAX_LENGTH} caracteres.`
    case 'invalid_characters':
      return t`Use letras, números, espaços e os separadores . , - / ( ) # :`
    case null:
      return null
  }
}

export function createOrganizationIsoDraft(
  organization: OrganizationIsoInput,
): OrganizationIsoDraft {
  const bodyCode = isAccreditationBodyCode(organization.accreditationBodyCode)
    ? organization.accreditationBodyCode
    : ''
  return {
    cnpj: organization.cnpj ?? '',
    // A Cgcre number is its digits (stored values may predate digits-only
    // normalization, "RBC 0123"); any other body's number is exactly as stored
    // ("7486.01" must not become "748601").
    accreditationNumber:
      bodyCode === 'cgcre'
        ? normalizeAccreditationNumber(organization.accreditationNumber ?? '')
        : (organization.accreditationNumber ?? ''),
    accreditationBodyCode: bodyCode,
    accreditationBody: organization.accreditationBody ?? '',
    accreditationActive: organization.accreditationActive ?? false,
    accreditationValidFrom: toDateInputValue(
      organization.accreditationValidFrom,
    ),
    accreditationValidUntil: toDateInputValue(
      organization.accreditationValidUntil,
    ),
    permissionariaAuthorizationNumber:
      organization.permissionariaAuthorizationNumber ?? '',
    permissionariaAuthorizationState:
      organization.permissionariaAuthorizationState ?? '',
    street: organization.street ?? '',
    number: organization.number ?? '',
    complement: organization.complement ?? '',
    neighbourhood: organization.neighbourhood ?? '',
    city: organization.city ?? '',
    state: organization.state ?? '',
    cep: organization.cep ?? '',
    phone: organization.phone ?? '',
    email: organization.email ?? '',
    website: organization.website ?? '',
    technicalManagerName: organization.technicalManagerName ?? '',
    technicalManagerTitle: organization.technicalManagerTitle ?? '',
    timeZone: organization.timeZone || DEFAULT_LAB_TIME_ZONE,
  }
}

export function buildOrganizationIsoPayload(draft: OrganizationIsoDraft) {
  return {
    cnpj: optionalTrimmed(draft.cnpj),
    accreditationNumber:
      draft.accreditationBodyCode === 'cgcre'
        ? normalizeAccreditationNumber(draft.accreditationNumber) || undefined
        : optionalTrimmed(draft.accreditationNumber),
    accreditationBodyCode: draft.accreditationBodyCode || undefined,
    // The free-text name belongs to 'other'; a listed body prints its own name.
    accreditationBody:
      draft.accreditationBodyCode === 'other'
        ? optionalTrimmed(draft.accreditationBody)
        : undefined,
    accreditationActive: draft.accreditationActive,
    // Calendar days travel as the day ("2027-03-01"); "" clears the bound.
    accreditationValidFrom: draft.accreditationValidFrom.trim(),
    accreditationValidUntil: draft.accreditationValidUntil.trim(),
    permissionariaAuthorizationNumber: optionalTrimmed(
      draft.permissionariaAuthorizationNumber,
    ),
    permissionariaAuthorizationState: optionalTrimmed(
      draft.permissionariaAuthorizationState.toUpperCase(),
    ),
    street: optionalTrimmed(draft.street),
    number: optionalTrimmed(draft.number),
    complement: optionalTrimmed(draft.complement),
    neighbourhood: optionalTrimmed(draft.neighbourhood),
    city: optionalTrimmed(draft.city),
    state: optionalTrimmed(draft.state),
    cep: optionalTrimmed(draft.cep),
    phone: optionalTrimmed(draft.phone),
    email: optionalTrimmed(draft.email),
    website: optionalTrimmed(draft.website),
    technicalManagerName: optionalTrimmed(draft.technicalManagerName),
    technicalManagerTitle: optionalTrimmed(draft.technicalManagerTitle),
    // Never cleared: a laboratory always has a zone.
    timeZone: draft.timeZone || undefined,
  }
}

export type TimeZoneOption = { value: string; label: string }

/**
 * The time zones the laboratory can choose, as "America/Toronto (UTC−05:00)":
 * the browser's supported zones (the API refuses any other), with today's
 * offset (DST included). The stored zone stays listed even when this browser
 * does not list it under that name (an alias such as America/Montreal).
 */
export function timeZoneOptions(
  current: string,
  now: Date = new Date(),
): TimeZoneOption[] {
  const zones = new Set(supportedTimeZones())
  if (current && isSupportedTimeZone(current)) zones.add(current)
  return [...zones]
    .sort((a, b) => a.localeCompare(b))
    .map((zone) => ({
      value: zone,
      label: `${zone.replaceAll('_', ' ')} (${formatTimeZoneOffset(zone, now)})`,
    }))
}

/** Whether saving `draft` would move the laboratory to another time zone. */
export function timeZoneChanged(
  draft: Pick<OrganizationIsoDraft, 'timeZone'>,
  baseline: Pick<OrganizationIsoDraft, 'timeZone'>,
): boolean {
  return draft.timeZone !== baseline.timeZone
}

export function createUnitNameDrafts(units: OrganizationUnit[]) {
  return units.reduce<Record<number, string>>((drafts, unit) => {
    drafts[unit.id] = unit.name
    return drafts
  }, {})
}

export function mergeUnitNameDrafts(
  baseDrafts: Record<number, string>,
  overrides: Record<number, string>,
) {
  return { ...baseDrafts, ...overrides }
}

export function updateAssignmentDraftOverride({
  current,
  memberId,
  unitId,
  role,
}: {
  current: AssignmentDrafts
  memberId: string
  unitId: number
  role: EditableUnitAssignmentRole
}): AssignmentDrafts {
  return {
    ...current,
    [memberId]: {
      ...current[memberId],
      [unitId]: role,
    },
  }
}

export function organizationUnitGovernanceQueryKeys(organizationId: string) {
  return [
    organizationKeys.units(organizationId),
    organizationKeys.governanceMembers(organizationId),
    organizationKeys.governanceActivity(organizationId),
    sessionKeys.dashboardUnitsOf(organizationId),
  ] as const
}

export function organizationAssignmentQueryKeys(organizationId: string) {
  return [
    organizationKeys.governanceMembers(organizationId),
    organizationKeys.governanceActivity(organizationId),
    sessionKeys.dashboardUnitsOf(organizationId),
  ] as const
}

export function organizationRoleGovernanceQueryKeys(organizationId: string) {
  return [
    organizationKeys.members(organizationId),
    organizationKeys.governanceMembers(organizationId),
    organizationKeys.governanceActivity(organizationId),
  ] as const
}

export function organizationInvitationsQueryKey(organizationId: string) {
  return organizationKeys.invitations(organizationId)
}

export function organizationMembersQueryKey(organizationId: string) {
  return organizationKeys.members(organizationId)
}

export function getGovernanceActivityLabel(event: GovernanceActivityEntry) {
  const labels: Record<string, string> = {
    'unit.created': t`Unidade criada`,
    'unit.updated': t`Perfil de unidade atualizado`,
    'unit.archived': t`Unidade arquivada`,
    'unit.reactivated': t`Unidade reativada`,
    'unit.assignments.updated': t`Atribuições por unidade atualizadas`,
    'member.role.updated': t`Papel global atualizado`,
  }

  return labels[event.action] || event.action
}

function objectRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? Object.fromEntries(Object.entries(value))
    : null
}

export function getGovernanceActivityDescription(
  event: GovernanceActivityEntry,
) {
  if (event.action === 'unit.assignments.updated') {
    const after = Array.isArray(event.details?.after) ? event.details.after : []
    const scopedUnitIds = Array.isArray(event.details?.scopedUnitIds)
      ? event.details.scopedUnitIds
      : []

    if (after.length === 0) {
      return t`As atribuições operacionais foram removidas neste escopo.`
    }

    const unitCount = scopedUnitIds.length || after.length
    const assignments = plural(
      { assignmentCount: after.length },
      {
        0: '0 atribuições ativas',
        one: '# atribuição ativa',
        other: '# atribuições ativas',
      },
    )
    const units = plural(unitCount, {
      0: '0 unidades',
      one: '# unidade',
      other: '# unidades',
    })
    return t`${assignments} em ${units}.`
  }

  if (event.action === 'member.role.updated') {
    const afterDetails = objectRecord(event.details?.after)
    const nextRole =
      typeof afterDetails?.role === 'string' ? afterDetails.role : null

    const nextRoleLabel = nextRole ? getOrganizationRoleLabel(nextRole) : ''
    return nextRole
      ? t`Papel global definido como ${nextRoleLabel}.`
      : t`O papel global do membro foi ajustado.`
  }

  const unitName = event.unit?.name
  if (unitName) {
    return t`Escopo afetado: ${unitName}.`
  }

  return t`Alteração registrada na governança multiunidade.`
}

export function formatGovernanceActivityTime(value: string) {
  return formatInstant(value, 'date-time-medium')
}

export function createAssignmentDrafts(
  members: GovernanceMember[],
  units: OrganizationUnit[],
): AssignmentDrafts {
  const drafts: AssignmentDrafts = {}

  for (const member of members) {
    drafts[member.id] = {}
    const rolesByUnitId = new Map(
      member.assignments.map((assignment) => [assignment.unitId, assignment]),
    )
    for (const unit of units) {
      drafts[member.id][unit.id] = rolesByUnitId.get(unit.id)?.role ?? 'none'
    }
  }

  return drafts
}

export function buildDraftAssignmentsForMember({
  memberId,
  units,
  baseDrafts,
  overrides,
}: {
  memberId: string
  units: OrganizationUnit[]
  baseDrafts: AssignmentDrafts
  overrides: AssignmentDrafts
}): DraftUnitAssignment[] {
  const draft = {
    ...baseDrafts[memberId],
    ...overrides[memberId],
  }
  const unitIds = new Set(units.map((unit) => unit.id))
  const assignments: DraftUnitAssignment[] = []

  for (const [unitIdText, role] of Object.entries(draft)) {
    const unitId = Number(unitIdText)
    if (!unitIds.has(unitId) || !role || role === 'none') {
      continue
    }
    assignments.push({ unitId, role })
  }

  return assignments.sort((a, b) => a.unitId - b.unitId)
}

export function getPersistedAssignmentsForMember(
  member: GovernanceMember,
): DraftUnitAssignment[] {
  return [...member.assignments]
    .map((assignment) => ({
      unitId: assignment.unitId,
      role: assignment.role,
    }))
    .sort((a, b) => a.unitId - b.unitId)
}

export function hasAssignmentChanges(
  member: GovernanceMember,
  draftAssignments: DraftUnitAssignment[],
) {
  const draft = JSON.stringify(draftAssignments)
  const persisted = JSON.stringify(getPersistedAssignmentsForMember(member))
  return draft !== persisted
}

/**
 * "2 convites pendentes", "1 pendente de 3 convites enviados", "Nenhum convite
 * pendente (1 enviado)": real singular and plural for both numbers.
 */
export function describeInvitationCounts(pending: number, total: number) {
  const sent = plural(total, {
    0: '# convites enviados',
    one: '# convite enviado',
    other: '# convites enviados',
  })
  if (pending === 0) {
    const sentShort = plural(total, {
      0: '# enviados',
      one: '# enviado',
      other: '# enviados',
    })
    return t`Nenhum convite pendente (${sentShort})`
  }
  if (pending === total) {
    return plural(pending, {
      0: '0 convites pendentes',
      one: '# convite pendente',
      other: '# convites pendentes',
    })
  }
  const pendingShort = plural(pending, {
    0: '0 pendentes',
    one: '# pendente',
    other: '# pendentes',
  })
  return t`${pendingShort} de ${sent}`
}

export function formatInvitationTimeRemaining(
  expiresAt: Date,
  now = new Date(),
) {
  const diff = expiresAt.getTime() - now.getTime()

  if (diff <= 0) return t`expirado`

  const hours = Math.floor(diff / (1000 * 60 * 60))
  const days = Math.floor(hours / 24)

  if (days > 0) {
    return plural(days, { 0: '0 dias', one: '# dia', other: '# dias' })
  }
  if (hours > 0) {
    return plural(hours, { 0: '0 horas', one: '# hora', other: '# horas' })
  }
  const minutes = Math.floor(diff / (1000 * 60))
  return plural(minutes, {
    0: '0 minutos',
    one: '# minuto',
    other: '# minutos',
  })
}

export function getInviterName(
  members: OrganizationMember[],
  inviterId: string,
) {
  const member = members.find((candidate) => candidate.userId === inviterId)
  return member?.user.name
}

/**
 * The status badge. With Cgcre it speaks of the seal; any other body prints
 * no seal (the accreditation as text), so its badge speaks of the
 * accreditation. "Em vigor", not "ativa": the switch beside it already reads
 * "Acreditação ativa".
 */
export const accreditationStatusBadge = (
  usesSeal: boolean,
): Record<
  ReturnType<typeof getAccreditationPreviewStatus>,
  { label: string; tone: SignalTone }
> => ({
  active: {
    label: usesSeal ? t`Selo ativo` : t`Acreditação em vigor`,
    tone: 'ok',
  },
  inactive: {
    label: usesSeal ? t`Selo desativado` : t`Acreditação desativada`,
    tone: 'neutral',
  },
  incomplete: { label: t`Falta o número`, tone: 'warning' },
  expired: { label: t`Vigência expirada`, tone: 'critical' },
})
