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

/**
 * The NC record (spec §4): stage tabs drawn from NON_CONFORMANCE_MACHINE
 * (open → under_review → resolved), the one legal primary command for this
 * role, the `⋯` panel's other commands and the timeline. Pure, so the page
 * renders what this returns and the rules are tested here.
 */

export type NcStage = 'record' | 'disposition' | 'resolution'

type NcStageInput = {
  status: NonConformanceStatus
  disposition: NonConformanceDisposition
}

/**
 * The three stages: the record itself (always done), the disposition (the
 * work waits on it while the NC is open) and the resolution (locked until a
 * disposition exists, as the server checks). Captions: done → what happened
 * ("Registrada", "Definida", "Concluída"); current → who acts ("Aguardando
 * decisão", "Aguardando correção"); not reached → when it opens ("Após a
 * disposição"), the reason saying what unlocks it.
 */
export function buildNcStageTabs(nc: NcStageInput): StageTab<NcStage>[] {
  const resolved = nc.status === 'resolved'
  const hasDisposition = Boolean(nc.disposition)

  const disposition: StageTab<NcStage> = hasDisposition
    ? {
        value: 'disposition',
        label: 'Disposição',
        state: 'done',
        caption: 'Definida',
        current: false,
      }
    : resolved
      ? {
          value: 'disposition',
          label: 'Disposição',
          state: 'skipped',
          caption: 'Não registrada',
          current: false,
        }
      : {
          value: 'disposition',
          label: 'Disposição',
          state: 'current',
          caption: 'Aguardando decisão',
          current: true,
        }

  const resolution: StageTab<NcStage> = resolved
    ? {
        value: 'resolution',
        label: 'Resolução',
        state: 'done',
        caption: 'Concluída',
        current: true,
      }
    : hasDisposition
      ? {
          value: 'resolution',
          label: 'Resolução',
          state: 'current',
          caption: 'Aguardando correção',
          current: true,
        }
      : {
          value: 'resolution',
          label: 'Resolução',
          state: 'blocked',
          caption: 'Após a disposição',
          current: false,
          reason:
            'Disponível depois da disposição: sem ela a NC não pode ser resolvida.',
        }

  return [
    {
      value: 'record',
      label: 'Registro',
      state: 'done',
      caption: 'Registrada',
      current: false,
    },
    disposition,
    resolution,
  ]
}

/** The stage the record opens on: where the NC stands now. */
export function defaultNcStage(nc: NcStageInput): NcStage {
  if (nc.status === 'resolved') return 'resolution'
  return nc.disposition ? 'resolution' : 'disposition'
}

/**
 * The rail's next-action card: a title and one sentence on where the NC
 * stands and what the next command does (the primary sits under it).
 */
export function ncNextAction(nc: NcStageInput & { capaId: number | null }): {
  title: string
  description: string
} {
  if (nc.status === 'resolved') {
    return {
      title: 'Registro fechado',
      description: nc.capaId
        ? 'A NC não aceita alterações. A ação corretiva segue o próprio fluxo na CAPA vinculada.'
        : 'A NC não aceita alterações.',
    }
  }
  if (!nc.disposition) {
    return {
      title: 'Próximo passo',
      description:
        'Defina o que fazer com o trabalho não conforme (7.10). A resolução da NC depende dela.',
    }
  }
  return {
    title: 'Próximo passo',
    description:
      'Registre a correção tomada para resolver a NC. Resolvida, ela não aceita alterações.',
  }
}

// ---------------------------------------------------------------------------
// Commands
// ---------------------------------------------------------------------------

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

const UPDATE_REFUSED = 'Seu papel não permite tratar não conformidades.'

/**
 * The legal next command (machine first, then this role's permission),
 * labelled verb + object when the NC's number is known (spec X4).
 */
export function buildNcPrimary(
  nc: NcStageInput & { capaId: number | null; ncNumber?: string | null },
  can: PeekCan,
): NcPrimary {
  const code = nc.ncNumber?.trim() || null
  const actions = ncAvailableActions(nc)
  const allowed = can({ non_conformance: ['update'] })
  const gate = allowed ? {} : { disabledReason: UPDATE_REFUSED }
  if (actions.includes('setDisposition')) {
    return {
      kind: 'command',
      command: 'disposition',
      label: code ? `Definir disposição da ${code}` : 'Definir disposição',
      ...gate,
    }
  }
  if (actions.includes('resolve')) {
    return {
      kind: 'command',
      command: 'resolve',
      label: code ? `Resolver ${code}` : 'Resolver NC',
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

/**
 * The `⋯` panel: every command legal now for this NC besides the primary.
 * A command this role cannot run stays listed with the reason (spec §1.3).
 */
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
      label: 'Escalar para CAPA',
      section: 'Qualidade',
      ...(can({ non_conformance: ['escalate'] })
        ? {}
        : { disabledReason: 'Só um gerente técnico escala uma NC para CAPA.' }),
    })
  }
  if (ootNotification && ootNotification.status !== 'ACKNOWLEDGED') {
    panel.push({
      command: 'acknowledge',
      label: 'Registrar confirmação do cliente',
      section: 'Notificação 7.10',
      ...(can({ non_conformance: ['update'] })
        ? {}
        : { disabledReason: UPDATE_REFUSED }),
    })
  }
  if (nc.job?.status === 'APPROVED') {
    panel.push({
      command: 'amend',
      label: 'Retificar certificado',
      section: 'Notificação 7.10',
      ...(can({ calibration: ['approve'] })
        ? {}
        : { disabledReason: 'Só um aprovador abre a retificação.' }),
    })
  }
  return panel
}

// ---------------------------------------------------------------------------
// Timeline
// ---------------------------------------------------------------------------

const NC_AUDIT_VOCABULARY: AuditEventVocabulary = {
  actions: {
    create: { title: 'NC registrada', type: 'created' },
    disposition: { title: 'Disposição definida', type: 'status' },
    resolve: { title: 'NC resolvida', type: 'status', tone: 'ok' },
    escalate_to_capa: { title: 'Escalada para CAPA', type: 'other' },
    oot_acknowledged: {
      title: 'Recebimento confirmado pelo cliente',
      type: 'comment',
    },
    impact_assessment_saved: {
      title: 'Avaliação de impacto salva',
      type: 'edited',
    },
    impact_assessment_signed: {
      title: 'Avaliação de impacto assinada',
      type: 'signed',
    },
  },
  fields: { status: 'Situação', disposition: 'Disposição' },
  formatValue: (field, value) => {
    if (field === 'status') {
      const status = NON_CONFORMANCE_STATUS.parse(value)
      return status ? NON_CONFORMANCE_STATUS.label(status) : undefined
    }
    if (field === 'disposition' && typeof value === 'string') {
      return NC_DISPOSITION_LABELS[value]
    }
    return undefined
  },
}

/**
 * The NC's audit log as timeline events, newest first, through the shared
 * record builder (status and disposition diffs, the reason). The NC log
 * carries only a user id, no name, so events name no actor (the page says so).
 */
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
    NC_AUDIT_VOCABULARY,
  )
}

/** Longest title before it is cut at a word, with "…" (two lines at 1440 px, the header clamps to two on a phone too). */
const NC_TITLE_MAX = 160

/**
 * The NC record's title (R1): its description's first line, cut to the first
 * sentence, and to a word under ~160 characters (two lines of the header)
 * with "…" when that sentence runs on. An NC has no subject field, so the
 * description stands in for one; the full text stays in the Registro tab and
 * in the title's tooltip.
 */
export function ncTitle(description: string): string {
  const firstLine =
    description
      .split(/\r?\n/)
      .map((line) => line.trim())
      .find((line) => line.length > 0) ?? ''
  // A sentence ends at ".", "!" or "?" before a space or the end (not the dot in "3,2.1").
  const sentenceEnd = firstLine.search(/[.!?](\s|$)/)
  const sentence = sentenceEnd > 0 ? firstLine.slice(0, sentenceEnd) : firstLine
  if (sentence.length <= NC_TITLE_MAX) return sentence
  const cut = sentence.slice(0, NC_TITLE_MAX)
  const lastSpace = cut.lastIndexOf(' ')
  return `${(lastSpace > NC_TITLE_MAX / 2 ? cut.slice(0, lastSpace) : cut).replace(/[,;:\s]+$/, '')}…`
}

/**
 * The description when it says more than the title (`ncTitle`), else null:
 * a one-sentence description is the title and is not repeated in Registro.
 */
export function ncDescriptionBeyondTitle(description: string): string | null {
  const text = description.trim()
  const title = ncTitle(description)
  return text === title || text.replace(/[.!?]+$/, '') === title ? null : text
}
