import { i18n, type MessageDescriptor } from '@lingui/core'
import { msg, t } from '@lingui/core/macro'
import {
  ArchiveIcon,
  CircleAlertIcon,
  CircleCheckIcon,
  ClockIcon,
  PencilIcon,
  PlusIcon,
  RefreshCwIcon,
  RocketIcon,
  SendIcon,
  SettingsIcon,
  Trash2Icon,
  UserPlusIcon,
  XIcon,
} from 'lucide-react'

import { isRecord } from '@calibra-facil/shared/record'

import {
  EventTimeline,
  type EventTimelineItem,
} from '@/components/event-timeline'

// Use the type of an actual icon for the icon prop
type IconComponent = typeof ClockIcon

export interface TimelineEvent {
  id: string
  type:
    | 'created'
    | 'assigned'
    | 'executed'
    | 'submitted'
    | 'approved'
    | 'rejected'
    | 'canceled'
    | 'updated'
    | 'deleted'
    | 'status_change'
    | 'renewed'
    | 'published'
    | 'archived'
    | 'new_version'
    | 'deactivate'
    | 'superseded'
    | 'amendment_created'
    | 'request_approval'
    | 'technical_review'
    | 'quality_approve'
    | 'return_to_draft'
    | 'custom'
  label: string
  timestamp: string | null
  actor?: string | null
  details?: string | null
  icon?: IconComponent
}

interface AuditTimelineProps {
  events: TimelineEvent[]
  title?: string
  showCard?: boolean
}

const eventConfig: Record<
  TimelineEvent['type'],
  { icon: IconComponent; bgColor: string; iconColor: string }
> = {
  created: {
    icon: PlusIcon,
    bgColor: 'bg-green-100',
    iconColor: 'text-green-600',
  },
  assigned: {
    icon: UserPlusIcon,
    bgColor: 'bg-blue-100',
    iconColor: 'text-blue-600',
  },
  executed: {
    icon: PencilIcon,
    bgColor: 'bg-blue-100',
    iconColor: 'text-blue-600',
  },
  submitted: {
    icon: SendIcon,
    bgColor: 'bg-amber-100',
    iconColor: 'text-amber-600',
  },
  approved: {
    icon: CircleCheckIcon,
    bgColor: 'bg-green-100',
    iconColor: 'text-green-600',
  },
  rejected: {
    icon: CircleAlertIcon,
    bgColor: 'bg-red-100',
    iconColor: 'text-red-600',
  },
  canceled: {
    icon: XIcon,
    bgColor: 'bg-gray-100',
    iconColor: 'text-gray-600',
  },
  updated: {
    icon: PencilIcon,
    bgColor: 'bg-blue-100',
    iconColor: 'text-blue-600',
  },
  deleted: {
    icon: Trash2Icon,
    bgColor: 'bg-red-100',
    iconColor: 'text-red-600',
  },
  status_change: {
    icon: SettingsIcon,
    bgColor: 'bg-amber-100',
    iconColor: 'text-amber-600',
  },
  renewed: {
    icon: RefreshCwIcon,
    bgColor: 'bg-green-100',
    iconColor: 'text-green-600',
  },
  published: {
    icon: RocketIcon,
    bgColor: 'bg-green-100',
    iconColor: 'text-green-600',
  },
  archived: {
    icon: ArchiveIcon,
    bgColor: 'bg-gray-100',
    iconColor: 'text-gray-600',
  },
  new_version: {
    icon: PlusIcon,
    bgColor: 'bg-purple-100',
    iconColor: 'text-purple-600',
  },
  deactivate: {
    icon: XIcon,
    bgColor: 'bg-gray-100',
    iconColor: 'text-gray-600',
  },
  superseded: {
    icon: RefreshCwIcon,
    bgColor: 'bg-amber-100',
    iconColor: 'text-amber-600',
  },
  amendment_created: {
    icon: PlusIcon,
    bgColor: 'bg-amber-100',
    iconColor: 'text-amber-600',
  },
  request_approval: {
    icon: SendIcon,
    bgColor: 'bg-amber-100',
    iconColor: 'text-amber-600',
  },
  technical_review: {
    icon: SettingsIcon,
    bgColor: 'bg-blue-100',
    iconColor: 'text-blue-600',
  },
  quality_approve: {
    icon: CircleCheckIcon,
    bgColor: 'bg-green-100',
    iconColor: 'text-green-600',
  },
  return_to_draft: {
    icon: RefreshCwIcon,
    bgColor: 'bg-gray-100',
    iconColor: 'text-gray-600',
  },
  custom: {
    icon: ClockIcon,
    bgColor: 'bg-muted',
    iconColor: 'text-muted-foreground',
  },
}

function mapAuditEventsToTimelineItems(
  events: TimelineEvent[],
): EventTimelineItem[] {
  return events.map((event) => {
    const config = eventConfig[event.type]

    const actor = event.actor
    return {
      id: event.id,
      title: event.label,
      timestamp: event.timestamp,
      description: event.details,
      actor: actor ? t`por ${actor}` : null,
      icon: event.icon || config.icon,
      dotClassName: `${config.bgColor} border-transparent ${config.iconColor}`,
      status: 'completed',
    }
  })
}

export function AuditTimeline({
  events,
  title,
  showCard = true,
}: AuditTimelineProps) {
  return (
    <EventTimeline
      items={mapAuditEventsToTimelineItems(events)}
      title={title ?? t`Histórico`}
      showCard={showCard}
    />
  )
}

/**
 * Action label mappings for audit logs (Portuguese)
 */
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

/**
 * Maps API action names to timeline event types
 */
function mapActionToEventType(action: string): TimelineEvent['type'] {
  const actionMap: Record<string, TimelineEvent['type']> = {
    create: 'created',
    update: 'updated',
    delete: 'deleted',
    status_change: 'status_change',
    assign_training: 'assigned',
    start_training: 'status_change',
    complete_training: 'status_change',
    renew: 'renewed',
    expire: 'deactivate',
    publish: 'published',
    request_approval: 'request_approval',
    technical_review: 'technical_review',
    quality_approve: 'quality_approve',
    return_to_draft: 'return_to_draft',
    archive: 'archived',
    new_version: 'new_version',
    deactivate: 'deactivate',
    suspend: 'deactivate',
    assign: 'assigned',
    submit: 'submitted',
    approve: 'approved',
    reject: 'rejected',
    cancel: 'canceled',
    execute: 'executed',
    supersede: 'superseded',
    create_amendment: 'amendment_created',
    amendment_started: 'amendment_created',
    amendment_canceled: 'canceled',
    certificate_withdrawn: 'canceled',
    certificate_error: 'status_change',
    render_retried: 'status_change',
  }
  return actionMap[action] || 'custom'
}

/**
 * Generic audit log record type from API
 */
export interface AuditLogRecord {
  id: number
  action: string
  /** The audit row's jsonb diff; entity-specific, narrowed where it is read. */
  changes?: unknown
  performedAt: string
  performedBy?: string | null
  performerName?: string | null
  performedByName?: string | null
  ipAddress?: string | null
  reason?: string | null
}

/**
 * Surfaces the `changes` recorded on a from-template `create` entry — the frozen
 * adoption evidence (template + version, acknowledgements, cited-source count) —
 * so the acks are demonstrable to an auditor. Defensive (the jsonb is untyped);
 * returns undefined for entries that aren't from-template adoptions.
 */
function describeAuditChanges(log: AuditLogRecord): string | undefined {
  if (log.action !== 'create' || !isRecord(log.changes)) return undefined
  const changes = log.changes
  const fromTemplate = changes.fromTemplate
  if (typeof fromTemplate !== 'string') return undefined

  const parts: string[] = [t`Criado a partir do modelo “${fromTemplate}”`]
  if (typeof changes.templateVersion === 'number') {
    parts.push(`v${changes.templateVersion}`)
  }
  const acks = changes.acknowledgements
  if (acks && typeof acks === 'object') {
    const accepted =
      'acceptedVerificarRefs' in acks &&
      Array.isArray(acks.acceptedVerificarRefs)
        ? acks.acceptedVerificarRefs.length
        : 0
    parts.push(
      accepted > 0
        ? t`reconhecimentos registrados (${accepted} ref. [VERIFICAR])`
        : t`reconhecimentos registrados`,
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

/**
 * Build timeline events from generic audit log records
 * Works with any entity's audit log (standards, methods, assets, services, etc.)
 */
export function buildAuditTimelineEvents(
  logs: AuditLogRecord[],
): TimelineEvent[] {
  return logs.map((log) => {
    const actionLabel = actionLabels[log.action]
    return {
      id: String(log.id),
      type: mapActionToEventType(log.action),
      label: actionLabel ? i18n._(actionLabel) : log.action,
      timestamp: log.performedAt,
      actor: log.performerName ?? log.performedByName ?? log.performedBy,
      details: describeAuditChanges(log) ?? (log.reason || undefined),
    }
  })
}
