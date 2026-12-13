import { i18n, type MessageDescriptor } from '@lingui/core'
import { msg, t } from '@lingui/core/macro'

import type { CapaAuditLogEntry, CapaDetail } from '@calibra-facil/contracts'
import { formatInstant } from '@calibra-facil/shared/format'
import {
  CORRECTIVE_ACTION_MACHINE,
  CORRECTIVE_ACTION_STATUS,
  CORRECTIVE_ACTION_STATUSES,
  type CorrectiveActionStatus,
} from '@calibra-facil/schemas/machines'
import type { TimelineEvent } from '@calibra-facil/ui/record-timeline'

import type { PermissionCheck } from '@calibra-facil/auth/access'

import type { PeekCan } from '@/components/list/peek-access'
import {
  buildRecordTimelineEvents,
  type AuditEventVocabulary,
} from '@/components/record/audit-events'
import type { StageTab } from '@calibra-facil/ui/stage-tabs'

/**
 * The CAPA record (spec §4): stage tabs drawn from CORRECTIVE_ACTION_MACHINE
 * (OPEN → INVESTIGATION → IMPLEMENTATION → VERIFICATION → CLOSED), the one
 * legal primary command for this role and the timeline. Pure and tested.
 */

const CAPA_STAGE_LABELS: Record<CorrectiveActionStatus, MessageDescriptor> = {
  OPEN: msg`Abertura`,
  INVESTIGATION: msg`Investigação`,
  IMPLEMENTATION: msg`Implementação`,
  VERIFICATION: msg`Verificação`,
  CLOSED: msg`Encerramento`,
}

/** The caption of a stage not reachable yet: when it opens. */
const CAPA_LOCKED_CAPTION: Record<CorrectiveActionStatus, MessageDescriptor> = {
  OPEN: msg({
    message: 'Início',
    context: 'stage caption: opens at the start',
  }),
  INVESTIGATION: msg`Com a CAPA aberta`,
  IMPLEMENTATION: msg`Após a investigação`,
  VERIFICATION: msg`Após a implementação`,
  CLOSED: msg`Após a verificação`,
}

/** What unlocks a stage that is not reachable yet. */
const CAPA_UNLOCK_REASON: Record<CorrectiveActionStatus, MessageDescriptor> = {
  OPEN: msg`Esta etapa é o início da CAPA.`,
  INVESTIGATION: msg`Disponível com a CAPA aberta.`,
  IMPLEMENTATION: msg`Disponível depois da investigação da causa.`,
  VERIFICATION: msg`Disponível depois de registrada a implementação.`,
  CLOSED: msg`Disponível depois da verificação de eficácia.`,
}

type CapaStageInput = Pick<
  CapaDetail,
  'status' | 'rootCauseAnalysis' | 'implementedAt'
> &
  Partial<Pick<CapaDetail, 'responsibleName' | 'closedAt'>>

/** "Ana Souza" → "Com Ana": who acts on the current stage. */
function withResponsible(name: string | null | undefined): string {
  const first = name?.trim().split(/\s+/)[0]
  return first ? t`Com ${first}` : t`Com o responsável`
}

/** The stage each command moves the CAPA's work into. */
const COMMAND_STAGE: Record<CapaCommand, CorrectiveActionStatus> = {
  investigate: 'INVESTIGATION',
  implement: 'IMPLEMENTATION',
  verify: 'VERIFICATION',
  close: 'CLOSED',
}

/**
 * The stage the work is in now: the stage of the next legal command (the
 * rail's primary). An OPEN CAPA waits on its investigation, an implemented
 * one on its verification; a closed CAPA rests on its closing. The page
 * opens on this tab, so the evidence matches the command beside it.
 */
export function capaActiveStage(capa: CapaStageInput): CorrectiveActionStatus {
  const status = CORRECTIVE_ACTION_STATUS.parse(capa.status) ?? 'OPEN'
  const [next] = capaLegalCommands(capa)
  return next ? COMMAND_STAGE[next] : status
}

/** The last tab of a closed CAPA: when it was closed. */
function closedCaption(closedAt: string | null | undefined): string {
  if (!closedAt) return t`Encerrada`
  const closedOn = formatInstant(closedAt, 'date')
  return t`Encerrada em ${closedOn}`
}

/** The caption of the stage the work is in: who acts. */
function activeCaption(
  stage: CorrectiveActionStatus,
  capa: CapaStageInput,
): string {
  switch (stage) {
    case 'VERIFICATION':
      return t`Aguardando verificação`
    case 'CLOSED':
      return capa.status === 'CLOSED' ? t`Concluída` : t`Aguardando fechamento`
    default:
      return withResponsible(capa.responsibleName)
  }
}

/**
 * Stages before the one the work is in are done (investigation is "Não
 * registrada" when the CAPA went straight to implementation); the active one
 * (the stage of the next command) says who acts ("Com Ana", "Aguardando
 * verificação"); every later stage says when it comes ("Após a
 * implementação"): open when the machine can already reach it, blocked with
 * the reason otherwise. Only one stage is ever the next one. A closed CAPA
 * has every stage done.
 */
export function buildCapaStageTabs(
  capa: CapaStageInput,
): StageTab<CorrectiveActionStatus>[] {
  const states = CORRECTIVE_ACTION_STATUSES
  const status = CORRECTIVE_ACTION_STATUS.parse(capa.status) ?? 'OPEN'
  const active = capaActiveStage(capa)
  const activeIndex = states.indexOf(active)

  return states.map((stage, index) => {
    const base = {
      value: stage,
      label: i18n._(CAPA_STAGE_LABELS[stage]),
      current: stage === active,
    }
    if (status === 'CLOSED' || index < activeIndex) {
      if (stage === 'INVESTIGATION' && !capa.rootCauseAnalysis) {
        return { ...base, state: 'skipped', caption: t`Não registrada` }
      }
      if (status === 'CLOSED') {
        // A closed CAPA has every stage done: the check says so on each tab,
        // and only the last one carries the caption ("Encerrada em 09/12/2026").
        return stage === 'CLOSED'
          ? { ...base, state: 'done', caption: closedCaption(capa.closedAt) }
          : { ...base, state: 'done', caption: '' }
      }
      return { ...base, state: 'done', caption: t`Concluída` }
    }
    if (index === activeIndex) {
      return { ...base, state: 'current', caption: activeCaption(stage, capa) }
    }
    const reachable = CORRECTIVE_ACTION_MACHINE.transitions.some(
      (transition) => transition.from === status && transition.to === stage,
    )
    // Verification waits on the implementation evidence even though the
    // machine lists IMPLEMENTATION → VERIFICATION.
    const waitsOnEvidence = stage === 'VERIFICATION' && !capa.implementedAt
    if (reachable && !waitsOnEvidence) {
      return {
        ...base,
        state: 'next',
        caption: i18n._(CAPA_LOCKED_CAPTION[stage]),
      }
    }
    return {
      ...base,
      state: 'blocked',
      caption: i18n._(CAPA_LOCKED_CAPTION[stage]),
      reason: i18n._(CAPA_UNLOCK_REASON[stage]),
    }
  })
}

/**
 * The rail's next-action card: a title and one sentence on what the next
 * command does (the primary sits under it), or where a closed CAPA rests.
 */
export function capaNextAction(
  capa: CapaStageInput & Partial<Pick<CapaDetail, 'actionPlan'>>,
): {
  title: string
  description: string
} {
  switch (capa.status) {
    case 'OPEN':
      // An analysis already typed in (a draft saved on the open CAPA) is not
      // "to investigate": the next step is to register it.
      return {
        title: t`Próximo passo`,
        description:
          capa.rootCauseAnalysis || capa.actionPlan
            ? t`A análise está preenchida, mas ainda não registrada. Revise e registre a investigação; ela entra no registro com autor e data.`
            : t`Investigue a causa raiz e defina o plano de ação. A análise entra no registro com autor e data.`,
      }
    case 'INVESTIGATION':
      return {
        title: t`Próximo passo`,
        description: t`Execute o plano e registre a implementação com as evidências.`,
      }
    case 'IMPLEMENTATION':
      return capa.implementedAt
        ? {
            title: t`Próximo passo`,
            description: t`Verificação de eficácia por um gerente técnico, independente de quem implementou. Não eficaz, a CAPA volta para implementação.`,
          }
        : {
            title: t`Próximo passo`,
            description: t`Registre a implementação com as evidências.`,
          }
    case 'VERIFICATION':
      return {
        title: t`Próximo passo`,
        description: t`Eficácia confirmada. Depois do encerramento a CAPA não aceita alterações e não pode ser reaberta.`,
      }
    default:
      return {
        title: t`Registro fechado`,
        description: t`O ciclo, as evidências e a verificação estão congelados no registro.`,
      }
  }
}

// ---------------------------------------------------------------------------
// Commands
// ---------------------------------------------------------------------------

export type CapaCommand = 'investigate' | 'implement' | 'verify' | 'close'

type CapaCommandInput = CapaStageInput

/** Which commands the machine (and the record's evidence) allows now. */
export function capaLegalCommands(capa: CapaCommandInput): CapaCommand[] {
  const status = CORRECTIVE_ACTION_STATUS.parse(capa.status)
  if (!status) return []
  const can = (
    command: Parameters<typeof CORRECTIVE_ACTION_MACHINE.canTransition>[1],
  ) => CORRECTIVE_ACTION_MACHINE.canTransition(status, command)
  const commands: CapaCommand[] = []
  // The API moves an OPEN CAPA to INVESTIGATION when a root cause is saved.
  if (can('investigate')) commands.push('investigate')
  if (can('implement') && !capa.implementedAt) commands.push('implement')
  if (can('verify') && Boolean(capa.implementedAt)) commands.push('verify')
  if (can('close')) commands.push('close')
  return commands
}

/** The command's name (the rail's button, the `⋯` panel). */
export const CAPA_COMMAND_LABELS: Record<CapaCommand, MessageDescriptor> = {
  investigate: msg`Registrar investigação`,
  implement: msg`Registrar implementação`,
  verify: msg`Verificar eficácia`,
  close: msg`Fechar CAPA`,
}

/** The primary's label with the CAPA's number: verb + object (≤ 40 chars). */
const PRIMARY_LABELS: Record<CapaCommand, (code: string) => string> = {
  investigate: (code) => t`Registrar investigação da ${code}`,
  implement: (code) => t`Registrar implementação da ${code}`,
  verify: (code) => t`Verificar eficácia da ${code}`,
  close: (code) => t`Fechar ${code}`,
}

const COMMAND_PERMISSION: Record<CapaCommand, PermissionCheck> = {
  investigate: { capa: ['update'] },
  implement: { capa: ['implement'] },
  verify: { capa: ['verify'] },
  close: { capa: ['close'] },
}

const COMMAND_REFUSED: Record<CapaCommand, MessageDescriptor> = {
  investigate: msg`Seu papel não permite editar CAPAs.`,
  implement: msg`Seu papel não permite registrar a implementação.`,
  verify: msg`Só um gerente técnico verifica a eficácia.`,
  close: msg`Só um gerente técnico fecha a CAPA.`,
}

export type CapaCommandItem = {
  command: CapaCommand
  label: string
  disabledReason?: string
}

function item(command: CapaCommand, can: PeekCan): CapaCommandItem {
  return {
    command,
    label: i18n._(CAPA_COMMAND_LABELS[command]),
    ...(can(COMMAND_PERMISSION[command])
      ? {}
      : { disabledReason: i18n._(COMMAND_REFUSED[command]) }),
  }
}

/**
 * The primary command (the first legal one in lifecycle order) and the rest
 * for the `⋯` panel. On an OPEN CAPA, investigating comes first; registering
 * the implementation straight away stays in the panel.
 */
export function buildCapaCommands(
  capa: CapaCommandInput & { capaNumber?: string | null },
  can: PeekCan,
): { primary: CapaCommandItem | null; panel: CapaCommandItem[] } {
  const [first, ...rest] = capaLegalCommands(capa)
  const code = capa.capaNumber?.trim() || null
  const primary = first ? item(first, can) : null
  return {
    // The primary names its object (spec X4); the panel lists commands.
    primary:
      primary && code
        ? { ...primary, label: PRIMARY_LABELS[primary.command](code) }
        : primary,
    panel: rest.map((command) => item(command, can)),
  }
}

// ---------------------------------------------------------------------------
// Timeline
// ---------------------------------------------------------------------------

function capaAuditVocabulary(): AuditEventVocabulary {
  return {
    actions: {
      create: { title: t`CAPA aberta`, type: 'created' },
      update: { title: t`Registro atualizado`, type: 'edited' },
      implement: { title: t`Implementação registrada`, type: 'status' },
      verify: { title: t`Verificação de eficácia`, type: 'signed' },
      close: { title: t`CAPA fechada`, type: 'status', tone: 'ok' },
    },
    fields: { status: t`Situação` },
    formatValue: (field, value) => {
      const status =
        field === 'status' ? CORRECTIVE_ACTION_STATUS.parse(value) : null
      return status ? CORRECTIVE_ACTION_STATUS.label(status) : undefined
    },
  }
}

/**
 * The CAPA's audit log as timeline events, newest first, through the shared
 * record builder (actor, status diff, reason).
 */
export function buildCapaTimelineEvents(
  entries: ReadonlyArray<
    Pick<
      CapaAuditLogEntry,
      | 'id'
      | 'action'
      | 'performedAt'
      | 'reason'
      | 'performedBy'
      | 'performedByName'
    > &
      Partial<Pick<CapaAuditLogEntry, 'changes'>>
  >,
): TimelineEvent[] {
  return buildRecordTimelineEvents(entries, capaAuditVocabulary())
}
