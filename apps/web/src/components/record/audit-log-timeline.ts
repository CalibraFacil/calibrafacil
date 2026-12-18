import { i18n, type MessageDescriptor } from '@lingui/core'
import { msg, plural, t } from '@lingui/core/macro'

import { LOCALE_NAMES, isLocale } from '@calibra-facil/i18n/locales'
import { isRecord } from '@calibra-facil/shared/record'
import type { SignalTone } from '@calibra-facil/shared/status-vocabulary'
import type {
  TimelineEvent,
  TimelineEventType,
} from '@calibra-facil/ui/record-timeline'

import { auditFactNote } from './audit-fact-text'

export interface AuditLogRecord {
  id: number
  action: string
  changes?: unknown
  performedAt: string
  performedBy?: string | null
  performerName?: string | null
  performedByName?: string | null
  ipAddress?: string | null
  reason?: string | null
}

const actionLabels: Record<string, MessageDescriptor> = {
  create: msg`Criado`,
  update: msg`Atualizado`,
  delete: msg`Excluído`,
  status_change: msg`Status alterado`,
  assign_training: msg`Treinamento atribuído`,
  start_training: msg`Treinamento iniciado`,
  complete_training: msg`Treinamento concluído`,
  renew: msg`Certificado renovado`,
  expire: msg`Expirado`,
  publish: msg`Publicado`,
  request_approval: msg`Solicitou aprovação`,
  technical_review: msg`Revisão técnica`,
  quality_approve: msg`Aprovado (Qualidade)`,
  return_to_draft: msg`Retornou para rascunho`,
  archive: msg`Arquivado`,
  new_version: msg`Nova versão criada`,
  deactivate: msg`Desativado`,
  suspend: msg`Suspenso`,
  assign: msg`Atribuído`,
  submit: msg`Enviado para revisão`,
  approve: msg`Aprovado`,
  reject: msg`Rejeitado`,
  cancel: msg`Cancelado`,
  execute: msg`Executado`,
  supersede: msg`Certificado retificado`,
  create_amendment: msg`Retificação criada`,
  amendment_started: msg`Retificação iniciada (o certificado segue válido)`,
  amendment_canceled: msg`Retificação cancelada (o certificado segue válido)`,
  certificate_withdrawn: msg`Certificado retirado`,
  certificate_error: msg`Falha na emissão do certificado`,
  render_retried: msg`Emissão do certificado reenviada`,
}

const ACTION_TYPE: Record<string, TimelineEventType> = {
  create: 'created',
  new_version: 'created',
  create_amendment: 'created',
  update: 'edited',
  publish: 'signed',
  approve: 'signed',
  quality_approve: 'signed',
  technical_review: 'signed',
  reject: 'alert',
  delete: 'alert',
  certificate_withdrawn: 'alert',
  certificate_error: 'alert',
}

const ACTION_TONE: Record<string, SignalTone> = {
  approve: 'ok',
  publish: 'ok',
  quality_approve: 'ok',
  renew: 'ok',
  complete_training: 'ok',
  reject: 'warning',
  return_to_draft: 'warning',
  suspend: 'warning',
  delete: 'critical',
  cancel: 'critical',
  certificate_withdrawn: 'critical',
  certificate_error: 'critical',
}

function describeAuditChanges(log: AuditLogRecord): string | undefined {
  if (log.action !== 'create' || !isRecord(log.changes)) return undefined
  const changes = log.changes
  const fromTemplate = changes.fromTemplate
  if (typeof fromTemplate !== 'string') return undefined

  const parts: string[] = [t`Criado a partir do modelo “${fromTemplate}”`]
  if (typeof changes.templateVersion === 'number') {
    parts.push(`v${changes.templateVersion}`)
  }
  const templateLanguage = changes.templateLanguage
  if (isLocale(templateLanguage)) {
    const languageName = LOCALE_NAMES[templateLanguage]
    parts.push(t`idioma: ${languageName}`)
  }
  const acks = changes.acknowledgements
  if (acks && typeof acks === 'object') {
    const accepted =
      'acceptedVerificarRefs' in acks &&
      Array.isArray(acks.acceptedVerificarRefs)
        ? acks.acceptedVerificarRefs.length
        : 0
    parts.push(
      plural(accepted, {
        0: 'reconhecimentos registrados',
        one: 'reconhecimentos registrados (# item a verificar)',
        other: 'reconhecimentos registrados (# itens a verificar)',
      }),
    )
  }
  const snapshot = changes.governanceSnapshot
  if (
    snapshot &&
    typeof snapshot === 'object' &&
    'sources' in snapshot &&
    Array.isArray(snapshot.sources)
  ) {
    const sourceCount = snapshot.sources.length
    parts.push(t`${sourceCount} fonte(s) congelada(s)`)
  }
  return parts.join(' · ')
}

export function auditLogTimelineEvents(
  logs: ReadonlyArray<AuditLogRecord>,
): TimelineEvent[] {
  return logs.map((log) => {
    const actionLabel = actionLabels[log.action]
    return {
      id: String(log.id),
      type: ACTION_TYPE[log.action] ?? 'status',
      tone: ACTION_TONE[log.action],
      title: actionLabel ? i18n._(actionLabel) : log.action,
      at: log.performedAt,
      actor:
        log.performerName ?? log.performedByName ?? log.performedBy ?? null,
      quote: log.reason || null,
      meta: describeAuditChanges(log) ?? auditFactNote(log.changes),
    }
  })
}
