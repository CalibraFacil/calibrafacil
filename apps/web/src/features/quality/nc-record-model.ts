import { i18n } from '@lingui/core'
import { plural, t } from '@lingui/core/macro'

import type { NonConformanceAuditLogEntry } from '@calibra-facil/contracts'
import { NON_CONFORMANCE_STATUS } from '@calibra-facil/schemas/machines'
import type { TimelineEvent } from '@calibra-facil/ui/record-timeline'

import type { PeekCan } from '@/components/list/peek-access'
import {
  buildRecordTimelineEvents,
  type AuditEventVocabulary,
} from '@/components/record/audit-events'
import { NC_DISPOSITION_LABELS } from '@/features/quality/labels'
import type { StageTab } from '@calibra-facil/ui/stage-tabs'
import { ncAvailableActions } from '@/features/quality/nc-model'
import type {
  NonConformanceDisposition,
  NonConformanceStatus,
  OotNotificationData,
} from '@/features/quality/types'

export type NcStage = 'record' | 'disposition' | 'resolution'

type NcStageInput = {
  status: NonConformanceStatus
  disposition: NonConformanceDisposition
  ageDays?: number
}

function ageText(days: number | undefined): string | null {
  if (days === undefined || days < 1) return null
  return plural(days, { 0: '# dias', one: '# dia', other: '# dias' })
}

export function buildNcStageTabs(nc: NcStageInput): StageTab<NcStage>[] {
  const resolved = nc.status === 'resolved'
  const hasDisposition = Boolean(nc.disposition)
  const age = ageText(nc.ageDays)

  const disposition: StageTab<NcStage> = hasDisposition
    ? {
        value: 'disposition',
        label: t`Disposição`,
        state: 'done',
        caption: t`Definida`,
        current: false,
      }
    : resolved
      ? {
          value: 'disposition',
          label: t`Disposição`,
          state: 'skipped',
          caption: t`Não registrada`,
          current: false,
        }
      : {
          value: 'disposition',
          label: t`Disposição`,
          state: 'current',
          caption: age ? t`Aguardando decisão · ${age}` : t`Aguardando decisão`,
          current: true,
        }

  const resolution: StageTab<NcStage> = resolved
    ? {
        value: 'resolution',
        label: t`Resolução`,
        state: 'done',
        caption: t`Concluída`,
        current: true,
      }
    : hasDisposition
      ? {
          value: 'resolution',
          label: t`Resolução`,
          state: 'current',
          caption: age
            ? t`Aguardando correção · ${age}`
            : t`Aguardando correção`,
          current: true,
        }
      : {
          value: 'resolution',
          label: t`Resolução`,
          state: 'blocked',
          caption: t`Após a disposição`,
          current: false,
          reason: t`Disponível depois da disposição: sem ela a NC não pode ser resolvida.`,
        }

  return [
    {
      value: 'record',
      label: t`Registro`,
      state: 'done',
      caption: t`Registrada`,
      current: false,
    },
    disposition,
    resolution,
  ]
}

export function defaultNcStage(nc: NcStageInput): NcStage {
  if (nc.status === 'resolved') return 'resolution'
  return nc.disposition ? 'resolution' : 'disposition'
}

export function ncNextAction(nc: NcStageInput & { capaId: number | null }): {
  title: string
  description: string
} {
  if (nc.status === 'resolved') {
    return {
      title: t`Registro fechado`,
      description: nc.capaId
        ? t`A NC não aceita alterações. A ação corretiva segue o próprio fluxo na CAPA vinculada.`
        : t`A NC não aceita alterações.`,
    }
  }
  if (!nc.disposition) {
    return {
      title: t`Próximo passo`,
      description: t`Defina o que fazer com o trabalho não conforme. A resolução da NC depende dela.`,
    }
  }
  return {
    title: t`Próximo passo`,
    description: t`Registre a correção tomada para resolver a NC. Resolvida, ela não aceita alterações.`,
  }
}

export type NcCommand =
  | 'disposition'
  | 'resolve'
  | 'capa'
  | 'acknowledge'
  | 'amend'

export type NcPrimary =
  | { kind: 'none' }
  | {
      kind: 'command'
      command: Extract<NcCommand, 'disposition' | 'resolve'>
      label: string
      disabledReason?: string
    }

function updateRefused() {
  return t`Seu papel não permite tratar não conformidades.`
}

export function buildNcPrimary(
  nc: NcStageInput & { capaId: number | null; ncNumber?: string | null },
  can: PeekCan,
): NcPrimary {
  const code = nc.ncNumber?.trim() || null
  const actions = ncAvailableActions(nc)
  const allowed = can({ non_conformance: ['update'] })
  const gate = allowed ? {} : { disabledReason: updateRefused() }
  if (actions.includes('setDisposition')) {
    return {
      kind: 'command',
      command: 'disposition',
      label: code ? t`Definir disposição da ${code}` : t`Definir disposição`,
      ...gate,
    }
  }
  if (actions.includes('resolve')) {
    return {
      kind: 'command',
      command: 'resolve',
      label: code ? t`Resolver ${code}` : t`Resolver NC`,
      ...gate,
    }
  }
  return { kind: 'none' }
}

export type NcPanelAction = {
  command: NcCommand
  label: string
  section?: string
  disabledReason?: string
}

export function buildNcPanelActions(
  nc: NcStageInput & {
    capaId: number | null
    job: { status: string } | null
  },
  ootNotification: Pick<OotNotificationData, 'status'> | null,
  can: PeekCan,
): NcPanelAction[] {
  const actions = ncAvailableActions(nc)
  const panel: NcPanelAction[] = []
  if (actions.includes('escalateToCapa')) {
    panel.push({
      command: 'capa',
      label: t`Escalar para CAPA`,
      section: t`Qualidade`,
      ...(can({ non_conformance: ['escalate'] })
        ? {}
        : {
            disabledReason: t`Só um gerente técnico escala uma NC para CAPA.`,
          }),
    })
  }
  if (ootNotification && ootNotification.status !== 'ACKNOWLEDGED') {
    panel.push({
      command: 'acknowledge',
      label: t`Registrar confirmação do cliente`,
      section: t`Notificação ao cliente`,
      ...(can({ non_conformance: ['update'] })
        ? {}
        : { disabledReason: updateRefused() }),
    })
  }
  if (nc.job?.status === 'APPROVED') {
    panel.push({
      command: 'amend',
      label: t`Retificar certificado`,
      section: t`Notificação ao cliente`,
      ...(can({ calibration: ['approve'] })
        ? {}
        : { disabledReason: t`Só um aprovador abre a retificação.` }),
    })
  }
  return panel
}

function ncAuditVocabulary(): AuditEventVocabulary {
  return {
    actions: {
      create: { title: t`NC registrada`, type: 'created' },
      disposition: { title: t`Disposição definida`, type: 'status' },
      resolve: { title: t`NC resolvida`, type: 'status', tone: 'ok' },
      escalate_to_capa: { title: t`Escalada para CAPA`, type: 'other' },
      oot_acknowledged: {
        title: t`Recebimento confirmado pelo cliente`,
        type: 'comment',
      },
      impact_assessment_saved: {
        title: t`Avaliação de impacto salva`,
        type: 'edited',
      },
      impact_assessment_signed: {
        title: t`Avaliação de impacto assinada`,
        type: 'signed',
      },
    },
    fields: { status: t`Situação`, disposition: t`Disposição` },
    formatValue: (field, value) => {
      if (field === 'status') {
        const status = NON_CONFORMANCE_STATUS.parse(value)
        return status ? NON_CONFORMANCE_STATUS.label(status) : undefined
      }
      if (field === 'disposition' && typeof value === 'string') {
        const label = NC_DISPOSITION_LABELS[value]
        return label ? i18n._(label) : undefined
      }
      return undefined
    },
  }
}

export function buildNcTimelineEvents(
  entries: ReadonlyArray<
    Pick<
      NonConformanceAuditLogEntry,
      'id' | 'action' | 'performedAt' | 'reason'
    > &
      Partial<Pick<NonConformanceAuditLogEntry, 'changes'>>
  >,
): TimelineEvent[] {
  return buildRecordTimelineEvents(
    entries.map((entry) => ({
      id: entry.id,
      action: entry.action,
      changes: entry.changes,
      performedAt: entry.performedAt,
      reason: entry.reason,
    })),
    ncAuditVocabulary(),
  )
}

const NC_TITLE_MAX = 160

export function ncTitle(description: string): string {
  const firstLine =
    description
      .split(/\r?\n/)
      .map((line) => line.trim())
      .find((line) => line.length > 0) ?? ''
  const sentenceEnd = firstLine.search(/[.!?](\s|$)/)
  const sentence = sentenceEnd > 0 ? firstLine.slice(0, sentenceEnd) : firstLine
  if (sentence.length <= NC_TITLE_MAX) return sentence
  const cut = sentence.slice(0, NC_TITLE_MAX)
  const lastSpace = cut.lastIndexOf(' ')
  return `${(lastSpace > NC_TITLE_MAX / 2 ? cut.slice(0, lastSpace) : cut).replace(/[,;:\s]+$/, '')}…`
}

export function ncDescriptionBeyondTitle(description: string): string | null {
  const text = description.trim()
  const title = ncTitle(description)
  return text === title || text.replace(/[.!?]+$/, '') === title ? null : text
}

type NcTitleInput = {
  type: string
  description: string
  standard?: { name: string } | null
}

export function ncRecordTitle(nc: NcTitleInput): string {
  const standardName = nc.standard?.name
  if (nc.type === 'out_of_tolerance' && standardName) {
    return t`${standardName} encontrado fora de tolerância`
  }
  return ncTitle(nc.description)
}

export function ncRecordBody(nc: NcTitleInput): string | null {
  if (nc.type === 'out_of_tolerance' && nc.standard?.name) {
    const text = nc.description.trim()
    return text === '' ? null : text
  }
  return ncDescriptionBeyondTitle(nc.description)
}
