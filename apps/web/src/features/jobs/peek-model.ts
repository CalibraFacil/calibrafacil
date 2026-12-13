import { t } from '@lingui/core/macro'

import { JOB_STATUS, type JobStatus } from '@calibra-facil/schemas'
import type { JobAllowedActions, JobDetail } from '@calibra-facil/contracts'
import type { Stage } from '@calibra-facil/ui/stage-tracker'
import type { TimelineEvent } from '@calibra-facil/ui/record-timeline'

import type { PeekCan } from '@/components/list/peek-access'
import { serverAllows } from '@/features/jobs/allowed-actions'

/**
 * The job machine's main line, in flow order (`job-transitions.ts`): DRAFT →
 * IN_PROGRESS → REVIEW → GENERATING_PDF → APPROVED. REJECTED loops back to the
 * execution and RENDER_FAILED stops the emission; both are drawn on the stage
 * they block. Labels are the status vocabulary's, so the tracker and the badge
 * use the same words.
 */
const JOB_STAGE_ORDER = [
  'DRAFT',
  'IN_PROGRESS',
  'REVIEW',
  'GENERATING_PDF',
  'APPROVED',
] as const satisfies readonly JobStatus[]

type JobStageStatus = (typeof JOB_STAGE_ORDER)[number]

/** Where a status sits on the main line, and whether it blocks that stage. */
function stagePosition(
  status: JobStatus,
): { stage: JobStageStatus; blocked: boolean } | null {
  switch (status) {
    case 'REJECTED':
      return { stage: 'IN_PROGRESS', blocked: true }
    case 'RENDER_FAILED':
      return { stage: 'GENERATING_PDF', blocked: true }
    case 'SUPERSEDED':
      return { stage: 'APPROVED', blocked: false }
    case 'CANCELED':
      return null
    default:
      return { stage: status, blocked: false }
  }
}

/** A stage's name, read in the active language. */
function stageLabel(stage: JobStageStatus): string {
  switch (stage) {
    case 'DRAFT':
      return JOB_STATUS.label('DRAFT')
    case 'IN_PROGRESS':
      return t`Execução`
    case 'REVIEW':
      return t`Revisão`
    case 'GENERATING_PDF':
      return t`Emissão`
    case 'APPROVED':
      return JOB_STATUS.label('APPROVED')
  }
}

/** The stages of a job for the peek's tracker; empty for a cancelled job. */
export function jobStages(
  job: Pick<JobDetail, 'status' | 'rejectionReason'>,
): Stage[] {
  const position = stagePosition(job.status)
  if (!position) return []
  const currentIndex = JOB_STAGE_ORDER.indexOf(position.stage)
  const finished = job.status === 'APPROVED' || job.status === 'SUPERSEDED'
  return JOB_STAGE_ORDER.map((stage, index) => {
    if (index < currentIndex || (finished && index === currentIndex)) {
      return { id: stage, label: stageLabel(stage), state: 'done' }
    }
    if (index > currentIndex) {
      return { id: stage, label: stageLabel(stage), state: 'todo' }
    }
    if (position.blocked) {
      const rejectionReason = job.rejectionReason
      return {
        id: stage,
        label: stageLabel(stage),
        state: 'blocked',
        reason:
          job.status === 'REJECTED'
            ? rejectionReason
              ? t`Devolvida para correção: ${rejectionReason}`
              : t`Devolvida para correção`
            : t`A emissão do certificado falhou`,
      }
    }
    return { id: stage, label: stageLabel(stage), state: 'current' }
  })
}

/** Where the next command of a job is run. */
type JobNextTarget = 'execute' | 'record'

export type JobNextStep = {
  sentence: string
  action?: { label: string; target: JobNextTarget }
  /** Why this role gets no button (it cannot run the command). */
  blockedReason?: string
}

/** An execution step: the bench link for a role that executes, else the reason. */
function executeStep(
  sentence: string,
  label: string,
  canExecute: boolean,
): JobNextStep {
  return canExecute
    ? { sentence, action: { label, target: 'execute' } }
    : {
        sentence,
        blockedReason: t`Seu papel não permite executar calibrações.`,
      }
}

/**
 * The legal next command of a job for this user, as a sentence and the page
 * that runs it. Execution needs `calibration.execute` (a member only reads);
 * review and the render retry follow the server's `allowedActions` (status,
 * role and separation of duties), and the role's permission when the server
 * did not send them (the desktop). The peek only links there; approve,
 * reject, retry and amend stay on the record page with their confirmations
 * (spec §7.2).
 */
export function jobNextStep(
  job: Pick<JobDetail, 'status'> & { allowedActions?: JobAllowedActions },
  can: PeekCan,
): JobNextStep {
  const canExecute = can({ calibration: ['execute'] })
  const canApprove = can({ calibration: ['approve'] })
  switch (job.status) {
    case 'DRAFT':
      return executeStep(
        t`Próximo: executar a calibração na bancada.`,
        t`Iniciar execução`,
        canExecute,
      )
    case 'IN_PROGRESS':
      return executeStep(
        t`Próximo: concluir as leituras e enviar para revisão.`,
        t`Continuar execução`,
        canExecute,
      )
    case 'REJECTED':
      return executeStep(
        t`Próximo: corrigir a execução e reenviar para revisão.`,
        t`Corrigir execução`,
        canExecute,
      )
    case 'REVIEW':
      return serverAllows(job.allowedActions, 'approve', canApprove)
        ? {
            sentence: t`Próximo: revisão técnica por um aprovador.`,
            // The peek only opens the record, where "Aprovar e assinar" runs
            // with its confirmation: a link here is named for what it does.
            action: { label: t`Revisar`, target: 'record' },
          }
        : {
            sentence: canApprove
              ? t`Aguardando a revisão técnica por outro aprovador do laboratório.`
              : t`Aguardando a revisão técnica por um aprovador do laboratório.`,
          }
    case 'GENERATING_PDF':
      return { sentence: t`O certificado está sendo gerado.` }
    case 'RENDER_FAILED':
      return serverAllows(job.allowedActions, 'retry_render', canApprove)
        ? {
            sentence: t`A emissão falhou: tente emitir o certificado de novo.`,
            action: { label: t`Ver falha na emissão`, target: 'record' },
          }
        : { sentence: t`A emissão do certificado falhou.` }
    case 'APPROVED':
      return { sentence: t`Certificado emitido.` }
    case 'SUPERSEDED':
      return { sentence: t`Substituída por uma retificação.` }
    case 'CANCELED':
      return { sentence: t`Calibração cancelada.` }
  }
}

/**
 * The job's events, newest first, from the timestamps the detail returns
 * (it carries no event list; spec §4 "else the detail's own timestamps").
 */
export function jobPeekEvents(
  job: Pick<
    JobDetail,
    | 'createdAt'
    | 'performedAt'
    | 'technicianName'
    | 'rejectedAt'
    | 'rejectorName'
    | 'rejectionReason'
    | 'approvedAt'
    | 'approverName'
    | 'supersededAt'
  >,
): TimelineEvent[] {
  const events: TimelineEvent[] = [
    {
      id: 'created',
      type: 'created',
      title: t`Calibração criada`,
      at: job.createdAt,
    },
  ]
  if (job.performedAt) {
    events.push({
      id: 'performed',
      type: 'status',
      title: t`Executada`,
      actor: job.technicianName ?? undefined,
      at: job.performedAt,
      tone: 'info',
    })
  }
  if (job.rejectedAt) {
    events.push({
      id: 'rejected',
      type: 'status',
      title: t`Devolvida para correção`,
      actor: job.rejectorName ?? undefined,
      meta: job.rejectionReason ?? undefined,
      at: job.rejectedAt,
      tone: 'critical',
    })
  }
  if (job.approvedAt) {
    events.push({
      id: 'approved',
      type: 'signed',
      title: t`Aprovada`,
      actor: job.approverName ?? undefined,
      at: job.approvedAt,
      tone: 'ok',
    })
  }
  if (job.supersededAt) {
    events.push({
      id: 'superseded',
      type: 'status',
      title: t`Retificada`,
      at: job.supersededAt,
    })
  }
  return events.sort(
    (a, b) => new Date(b.at).getTime() - new Date(a.at).getTime(),
  )
}
