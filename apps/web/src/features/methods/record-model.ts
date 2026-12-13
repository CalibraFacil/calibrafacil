import { t } from '@lingui/core/macro'
import {
  METHOD_MACHINE,
  METHOD_STATUS,
  type MethodStatus,
} from '@calibra-facil/schemas/machines'
import type { RoleName } from '@calibra-facil/auth/access'
import type { TimelineEvent } from '@calibra-facil/ui/record-timeline'

import type { PeekCan } from '@/components/list/peek-access'
import {
  buildRecordTimelineEvents,
  type AuditEventVocabulary,
  type AuditLogRow,
} from '@/components/record/audit-events'
import type { MethodDetail } from '@/features/methods/types'
import { formatInstant } from '@calibra-facil/shared/format'

// ---------------------------------------------------------------------------
// The primary command: the next legal command of the approval machine for this
// user (spec §4). The machine bounds it (`METHOD_MACHINE`); the two-person rule
// gates it: the technical review is signed by an administrator and the quality
// approval by the owner, never by the same person (the API enforces it). A
// command the role cannot run stays, disabled, with the reason.
// ---------------------------------------------------------------------------

export type MethodPrimaryCommand =
  | { kind: 'edit'; label: string; disabledReason?: string }
  | { kind: 'technical-review'; label: string; disabledReason?: string }
  | { kind: 'quality-approve'; label: string; disabledReason?: string }
  | { kind: 'new-version'; label: string; disabledReason?: string }

const technicalReviewReason = () =>
  t`A revisão técnica precisa ser registrada por um usuário com perfil Administrador. Quem revisa tecnicamente não pode ser quem aprova a qualidade.`
const qualityApproveReason = () =>
  t`A aprovação da qualidade é feita pelo proprietário da conta, em usuário diferente de quem registrou a revisão técnica.`

/**
 * Who may sign each approval step. No permission separates them (admin and
 * owner both hold `template: ['publish']`), so the API gates the two routes by
 * role: `requireRole(['admin'])` on technical-review and `requireRole(['owner'])`
 * on quality-approve and publish (apps/api/src/domains/methods/routes/methods.ts).
 * A `can({ template: ['publish'] })` check here would enable a button the
 * server refuses; this table mirrors the server instead, in one place.
 */
const APPROVAL_STEP_ROLES = {
  technicalReview: ['admin'],
  qualityApprove: ['owner'],
} as const satisfies Record<string, readonly RoleName[]>

function mayRun(
  step: keyof typeof APPROVAL_STEP_ROLES,
  role: RoleName,
): boolean {
  const allowed: readonly RoleName[] = APPROVAL_STEP_ROLES[step]
  return allowed.includes(role)
}

export function methodPrimaryCommand(
  status: MethodStatus,
  role: RoleName,
  can: PeekCan,
): MethodPrimaryCommand | null {
  if (METHOD_MACHINE.canTransition(status, 'edit')) {
    return {
      kind: 'edit',
      label: t`Editar rascunho`,
      ...(can({ template: ['update'] })
        ? {}
        : { disabledReason: t`Seu papel não permite editar métodos.` }),
    }
  }
  if (METHOD_MACHINE.canTransition(status, 'technical_review')) {
    return {
      kind: 'technical-review',
      label: t`Revisar tecnicamente`,
      ...(mayRun('technicalReview', role)
        ? {}
        : { disabledReason: technicalReviewReason() }),
    }
  }
  if (METHOD_MACHINE.canTransition(status, 'publish')) {
    return {
      kind: 'quality-approve',
      label: t`Aprovar qualidade`,
      ...(mayRun('qualityApprove', role)
        ? {}
        : { disabledReason: qualityApproveReason() }),
    }
  }
  if (status === 'PUBLISHED') {
    return {
      kind: 'new-version',
      label: t`Nova revisão`,
      ...(can({ template: ['create'] })
        ? {}
        : { disabledReason: t`Seu papel não permite criar revisões.` }),
    }
  }
  return null
}

/** Where the approval stands, in one sentence (the plate's "Etapa" field). */
export function methodStageSentence(
  method: Pick<
    MethodDetail,
    'status' | 'publishedAt' | 'archivedAt' | 'approvedByName'
  >,
): string {
  switch (method.status) {
    case 'DRAFT':
      return t`Em elaboração: ainda não foi enviado para aprovação.`
    case 'PENDING_APPROVAL':
      return t`Aguardando a revisão técnica de um administrador.`
    case 'TECHNICAL_REVIEWED':
      return t`Revisão técnica registrada; aguardando a aprovação da qualidade.`
    case 'PUBLISHED': {
      if (!method.publishedAt) return t`Publicado.`
      const date = formatInstant(method.publishedAt, 'date')
      const approver = method.approvedByName
      return approver
        ? t`Publicado em ${date} por ${approver}.`
        : t`Publicado em ${date}.`
    }
    case 'ARCHIVED': {
      if (!method.archivedAt) return t`Arquivado.`
      const date = formatInstant(method.archivedAt, 'date')
      return t`Arquivado em ${date}.`
    }
  }
}

// ---------------------------------------------------------------------------
// Timeline
// ---------------------------------------------------------------------------

function methodVocabulary(): AuditEventVocabulary {
  return {
    actions: {
      create: { title: t`Método criado`, type: 'created' },
      update: { title: t`Rascunho editado`, type: 'edited' },
      request_approval: { title: t`Aprovação solicitada`, type: 'status' },
      technical_review: {
        title: t`Revisão técnica registrada`,
        type: 'signed',
        tone: 'ok',
      },
      quality_approve: {
        title: t`Qualidade aprovada`,
        type: 'signed',
        tone: 'ok',
      },
      publish: { title: t`Método publicado`, type: 'signed', tone: 'ok' },
      return_to_draft: {
        title: t`Retornou para rascunho`,
        type: 'status',
        tone: 'warning',
      },
      archive: { title: t`Método arquivado`, type: 'status' },
      new_version: { title: t`Nova revisão criada`, type: 'created' },
      delete: { title: t`Rascunho removido`, type: 'status' },
    },
    fields: {
      name: t`Nome`,
      description: t`Descrição`,
      status: t`Status`,
      accreditedScope: t`Escopo acreditado`,
    },
    formatValue: (field, value) => {
      if (field !== 'status' || typeof value !== 'string') return undefined
      const known = METHOD_STATUS.parse(value)
      return known ? METHOD_STATUS.label(known) : value
    },
  }
}

/** The method's audit log as timeline events, newest first. */
export function buildMethodTimelineEvents(
  logs: ReadonlyArray<AuditLogRow>,
): TimelineEvent[] {
  return buildRecordTimelineEvents(logs, methodVocabulary())
}
