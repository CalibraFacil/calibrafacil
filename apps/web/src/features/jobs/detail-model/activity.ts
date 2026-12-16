import { i18n, type MessageDescriptor } from '@lingui/core'
import { msg, plural, t } from '@lingui/core/macro'

import type {
  JobActivityEntry,
  JobActivityFact,
  JobActivityResponse,
  RecordComment,
} from '@calibra-facil/contracts'
import { OPEN_JOB_STATUSES } from '@calibra-facil/schemas'
import {
  formatCalendarDate,
  formatInstant,
  formatList,
} from '@calibra-facil/shared/format'
import type { SignalTone } from '@calibra-facil/shared/status-vocabulary'

export type JobActivityIcon =
  | 'created'
  | 'edited'
  | 'readings'
  | 'submitted'
  | 'approved'
  | 'returned'
  | 'canceled'
  | 'certificate'
  | 'certificate-error'
  | 'amendment'
  | 'withdrawn'
  | 'label'
  | 'assigned'
  | 'due'
  | 'other'

export type JobActivityChange = {
  field: string
  from: string | null
  to: string | null
}

export type JobActivityItem =
  | {
      kind: 'event'
      id: string
      icon: JobActivityIcon
      tone?: SignalTone
      actor: string | null
      text: string
      at: string
      atLabel?: string
      position: string | null
      quote: string | null
      note: string | null
      computedNote?: string
      changes: JobActivityChange[]
      changedFields: string[]
    }
  | {
      kind: 'comment'
      id: string
      author: string
      at: string
      body: string
      position: string | null
    }

type ActionPresentation = {
  icon: JobActivityIcon
  text: MessageDescriptor
  tone?: SignalTone
  system?: boolean
}

const ACTIONS: Record<string, ActionPresentation> = {
  create: { icon: 'created', text: msg`criou a calibração` },
  update: { icon: 'edited', text: msg`alterou a calibração` },
  assign: { icon: 'assigned', text: msg`atribuiu o técnico` },
  execute: { icon: 'readings', text: msg`registrou as leituras` },
  submit: { icon: 'submitted', text: msg`enviou para revisão` },
  approve: { icon: 'approved', text: msg`aprovou a calibração`, tone: 'ok' },
  approve_reverted: {
    icon: 'certificate-error',
    text: msg`Aprovação revertida pelo sistema`,
    tone: 'warning',
    system: true,
  },
  reject: {
    icon: 'returned',
    text: msg`devolveu para correção`,
    tone: 'warning',
  },
  cancel: {
    icon: 'canceled',
    text: msg`cancelou a calibração`,
    tone: 'critical',
  },
  certificate_generated: {
    icon: 'certificate',
    text: msg`Certificado gerado pelo sistema`,
    system: true,
  },
  certificate_watermarked: {
    icon: 'certificate',
    text: msg`Certificado marcado como substituído`,
    system: true,
  },
  certificate_error: {
    icon: 'certificate-error',
    text: msg`A emissão do certificado falhou`,
    tone: 'critical',
    system: true,
  },
  render_retried: { icon: 'certificate', text: msg`pediu nova emissão` },
  label_generated: {
    icon: 'label',
    text: msg`Etiqueta gerada`,
    system: true,
  },
  supersede: {
    icon: 'amendment',
    text: msg`Substituída por uma retificação`,
    system: true,
  },
  create_amendment: { icon: 'amendment', text: msg`abriu esta retificação` },
  amendment_started: { icon: 'amendment', text: msg`abriu uma retificação` },
  amendment_canceled: {
    icon: 'amendment',
    text: msg`cancelou a retificação`,
  },
  certificate_withdrawn: {
    icon: 'withdrawn',
    text: msg`retirou o certificado`,
    tone: 'critical',
  },
}

const FIELD_LABELS: Record<string, MessageDescriptor> = {
  data: msg`leituras`,
  results: msg`resultados`,
  standardsSnapshot: msg`padrões`,
  environmentalSnapshot: msg`ambiente`,
  calibrationLocationSnapshot: msg`local`,
  calibrationPhaseSnapshot: msg`fases`,
  methodDeviations: msg`desvios do método`,
  methodSnapshotEngine: msg`motor de cálculo`,
  assetSnapshot: msg`instrumento`,
  dueDate: msg`prazo`,
  technicianName: msg`técnico`,
  scopeComplianceStatus: msg`escopo acreditado`,
  scopeOverrideJustification: msg`justificativa de escopo`,
  certificateUrl: msg`certificado`,
  labelUrl: msg`etiqueta`,
  amendmentStatus: msg`retificação`,
  certificateStatus: msg`certificado`,
}

const HIDDEN_CHANGES = new Set(['certificateUrl', 'labelUrl'])

function fieldLabel(field: string): string {
  const label = FIELD_LABELS[field]
  return label ? i18n._(label) : field
}

function channelNote(channel: JobActivityEntry['channel']): string | null {
  if (channel === 'desktop_sync') return t`Registrado no aplicativo desktop`
  if (channel === 'public_api' || channel === 'api_key') {
    return t`Registrado pela API`
  }
  return null
}

function positionOf(entry: Pick<JobActivityEntry, 'chainSeq'>) {
  return entry.chainSeq === null ? null : `#${entry.chainSeq}`
}

export function jobActivityFactText(fact: JobActivityFact): string {
  switch (fact.key) {
    case 'amendment_opened': {
      const code = fact.amendmentCode
      return t`Retificação ${code} aberta: o certificado original segue válido até a emissão da retificação`
    }
    case 'amendment_canceled': {
      const code = fact.amendmentCode
      return t`Retificação ${code} cancelada: o certificado original segue válido`
    }
    case 'superseded_by': {
      const code = fact.replacementCode
      return t`Certificado retificado. Novo: ${code}`
    }
    case 'approval_reverted':
      return t`Falha ao enfileirar a geração do certificado`
    case 'environment_out_of_limits':
      return t`Enviado com condições ambientais fora dos limites`
    case 'submitted_scope':
      if (fact.verdict === 'partly_outside') {
        return t`Enviado com parte dos pontos fora do escopo da acreditação`
      }
      if (fact.verdict === 'outside') {
        return fact.belowCmc
          ? t`Enviado com incerteza menor que a CMC: fora do escopo da acreditação`
          : t`Enviado fora do escopo da acreditação`
      }
      return t`Escopo da acreditação não verificado por completo: o certificado será emitido sem o símbolo de acreditação`
    case 'backdated': {
      const days = plural(fact.days, {
        0: 'Registro retroativo (0 dias)',
        one: 'Registro retroativo (# dia)',
        other: 'Registro retroativo (# dias)',
      })
      return days
    }
    case 'standards_judged_at_execution': {
      const performedAt = formatInstant(fact.performedAt, 'date')
      const standards = formatList(fact.standardNames)
      return t`Padrões julgados na data de execução (${performedAt}): ${standards} venceu após essa data`
    }
    case 'approved_outside_scope':
      if (fact.verdict === 'partly_outside') {
        return t`Aprovado com parte dos pontos fora do escopo da acreditação`
      }
      if (fact.verdict === 'outside') {
        return t`Aprovado fora do escopo da acreditação`
      }
      return t`Aprovado sem o símbolo de acreditação: escopo da acreditação não verificado por completo`
    case 'render_abandoned': {
      const minutes = fact.minutes
      return fact.trigger === 'stuck-render' && minutes !== null
        ? t`A geração não foi concluída em ${minutes} min e não há trabalho de geração pendente na fila. Envie o certificado para aprovação novamente.`
        : t`A geração foi interrompida de forma inesperada na última tentativa e a fila desistiu do trabalho. Envie o certificado para aprovação novamente.`
    }
  }
}

function notesFor(entry: JobActivityEntry, job: ActivityJob): string | null {
  const notes: string[] = entry.facts.map(jobActivityFactText)
  const channel = channelNote(entry.channel)
  if (channel) notes.push(channel)
  if (entry.action === 'approve') {
    const executor = job.technicianName
    const approver = entry.actor.name
    if (executor && approver && executor !== approver) {
      notes.push(
        t`Separação de funções: executou ${executor}, aprovou ${approver}`,
      )
    }
  }
  if (entry.action === 'certificate_generated') {
    notes.push(
      entry.signed
        ? t`PDF assinado digitalmente`
        : t`PDF sem assinatura digital`,
    )
  }
  return notes.length > 0 ? notes.join(' · ') : null
}

type ActivityJob = {
  status: string
  dueDate?: string | null
  isOverdue?: boolean | null
  technicianName?: string | null
}

function eventItem(entry: JobActivityEntry, job: ActivityJob): JobActivityItem {
  const presentation = ACTIONS[entry.action]
  const action = entry.action
  const text = presentation ? i18n._(presentation.text) : t`registrou ${action}`
  const changes = entry.changes
    .filter((change) => !HIDDEN_CHANGES.has(change.field))
    .map((change) => ({ ...change, field: fieldLabel(change.field) }))
  const changedFields = entry.changedFields
    .filter((field) => !HIDDEN_CHANGES.has(field))
    .map(fieldLabel)
  return {
    kind: 'event',
    id: `audit-${entry.id}`,
    icon: presentation?.icon ?? 'other',
    tone: presentation?.tone,
    actor: presentation?.system ? null : (entry.actor.name ?? null),
    text,
    at: entry.performedAt,
    position: positionOf(entry),
    quote: entry.reason,
    note: notesFor(entry, job),
    changes,
    changedFields,
  }
}

function dueItem(job: ActivityJob): JobActivityItem | null {
  if (!job.isOverdue || !job.dueDate) return null
  if (!OPEN_JOB_STATUSES.some((status) => status === job.status)) return null
  const day = job.dueDate.slice(0, 10)
  return {
    kind: 'event',
    id: 'computed-due',
    icon: 'due',
    tone: 'critical',
    actor: null,
    text: t`O prazo venceu`,
    at: `${day}T23:59:59.999Z`,
    atLabel: formatCalendarDate(day),
    position: null,
    quote: null,
    note: null,
    computedNote: t`Evento calculado, fora da cadeia de auditoria`,
    changes: [],
    changedFields: [],
  }
}

export function buildJobActivityItems({
  activity,
  comments,
  job,
}: {
  activity: JobActivityResponse | null
  comments: ReadonlyArray<RecordComment>
  job: ActivityJob
}): JobActivityItem[] {
  const entries = activity?.data ?? []
  const commentPositions = new Map<number, string | null>()
  for (const entry of entries) {
    if (entry.action === 'comment' && entry.commentId !== null) {
      commentPositions.set(entry.commentId, positionOf(entry))
    }
  }
  const items: JobActivityItem[] = [
    ...entries
      .filter((entry) => entry.action !== 'comment')
      .map((entry) => eventItem(entry, job)),
    ...comments.map(
      (comment): JobActivityItem => ({
        kind: 'comment',
        id: `comment-${comment.id}`,
        author: comment.author.name ?? t`Usuário removido`,
        at: comment.createdAt,
        body: comment.body,
        position: commentPositions.get(comment.id) ?? null,
      }),
    ),
  ]
  const due = dueItem(job)
  if (due) items.push(due)
  return items.sort(
    (a, b) => new Date(a.at).getTime() - new Date(b.at).getTime(),
  )
}

export function jobChainSummary(activity: JobActivityResponse): {
  tone: SignalTone
  text: string
} {
  const count = activity.data.length
  const events = plural(count, {
    0: '0 eventos',
    one: '# evento',
    other: '# eventos',
  })
  if (activity.chain.state === 'broken') {
    const at = activity.chain.firstBreakSeq ?? 0
    return {
      tone: 'critical',
      text: t`Trilha de auditoria com quebra na posição #${at} · ${events}`,
    }
  }
  if (activity.chain.state === 'unchained') {
    return {
      tone: 'warning',
      text: t`Trilha de auditoria com eventos anteriores à cadeia · ${events}`,
    }
  }
  return { tone: 'ok', text: t`Trilha de auditoria íntegra · ${events}` }
}

function csvCell(value: string | null | undefined): string {
  const text = value ?? ''
  return /[",\n;]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text
}

export function jobActivityCsv(
  jobCode: string,
  items: ReadonlyArray<JobActivityItem>,
): string {
  const header = [
    t`Calibração`,
    t`Posição`,
    t`Data e hora (UTC)`,
    t`Quem`,
    t`O quê`,
    t`Motivo ou comentário`,
    t`Detalhes`,
  ]
  const rows = items.map((item) =>
    item.kind === 'comment'
      ? [
          jobCode,
          item.position,
          item.at,
          item.author,
          t`comentou`,
          item.body,
          '',
        ]
      : [
          jobCode,
          item.position,
          item.at,
          item.actor,
          item.text,
          item.quote,
          [
            item.note,
            item.computedNote,
            ...item.changes.map(
              (change) =>
                `${change.field}: ${change.from ?? ''} → ${change.to ?? ''}`,
            ),
            item.changedFields.join(', '),
          ]
            .filter(Boolean)
            .join(' · '),
        ],
  )
  return [header, ...rows].map((row) => row.map(csvCell).join(',')).join('\n')
}
