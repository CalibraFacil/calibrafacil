import { t } from '@lingui/core/macro'

import { JOB_STATUS, type JobStatus } from '@calibra-facil/schemas'
import type { JobAllowedActions, JobDetail } from '@calibra-facil/contracts'
import type { Stage } from '@calibra-facil/ui/stage-tracker'
import type { TimelineEvent } from '@calibra-facil/ui/record-timeline'

import type { PeekCan } from '@/components/list/peek-access'
import { serverAllows } from '@/features/jobs/allowed-actions'

const JOB_STAGE_ORDER = [
  'DRAFT',
  'IN_PROGRESS',
  'REVIEW',
  'GENERATING_PDF',
  'APPROVED',
] as const satisfies readonly JobStatus[]

type JobStageStatus = (typeof JOB_STAGE_ORDER)[number]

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

type JobNextTarget = 'execute' | 'record'

export type JobNextStep = {
  sentence: string
  action?: { label: string; target: JobNextTarget }
  blockedReason?: string
}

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
