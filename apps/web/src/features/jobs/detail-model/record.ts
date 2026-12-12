import type { JobDetail } from '@calibra-facil/contracts'
import type { CertificateLifecycleStatus } from '@calibra-facil/schemas'
import type { TimelineEvent } from '@calibra-facil/ui/record-timeline'
import type { StageTab } from '@calibra-facil/ui/stage-tabs'

import { jobPeekEvents } from '@/features/jobs/peek-model'

import type { JobStatus } from './types'

// ---------------------------------------------------------------------------
// The calibration record's stage tabs (spec §4, workflow object): the job
// machine's work in three stages (`job-transitions.ts`), each tab saying where
// it stands. The history is not a tab: it is the record's Atividade section.
//
//   Execução    DRAFT · IN_PROGRESS · REJECTED (the loop back from review)
//   Revisão     REVIEW
//   Certificado GENERATING_PDF · RENDER_FAILED · APPROVED · SUPERSEDED
// ---------------------------------------------------------------------------

export type JobStageValue = 'execution' | 'review' | 'certificate'

const STAGE_LABEL: Record<JobStageValue, string> = {
  execution: 'Execução',
  review: 'Revisão',
  certificate: 'Certificado',
}

/** The caption of a stage the job has not reached: when it opens. */
const LOCKED_CAPTION: Record<JobStageValue, string> = {
  execution: 'Bloqueada',
  review: 'Após o envio',
  certificate: 'Após a aprovação',
}

/** What unlocks a stage the job has not reached. */
const UNLOCK_REASON: Record<JobStageValue, string> = {
  execution: 'A execução é o início do fluxo desta calibração.',
  review: 'Disponível quando a execução for enviada para revisão.',
  certificate:
    'Disponível depois da aprovação, quando o certificado é emitido.',
}

const STAGE_ORDER: readonly JobStageValue[] = [
  'execution',
  'review',
  'certificate',
]

/** The stage a status belongs to; null for a cancelled job. */
export function jobStageOf(status: JobStatus): JobStageValue | null {
  switch (status) {
    case 'DRAFT':
    case 'IN_PROGRESS':
    case 'REJECTED':
      return 'execution'
    case 'REVIEW':
      return 'review'
    case 'GENERATING_PDF':
    case 'RENDER_FAILED':
    case 'APPROVED':
    case 'SUPERSEDED':
      return 'certificate'
    case 'CANCELED':
      return null
  }
}

/** The caption of the stage the job is in now: where it stands, who acts. */
function currentCaption(job: StageInput): string {
  switch (job.status) {
    case 'DRAFT':
      return 'Não iniciada'
    case 'IN_PROGRESS':
      return job.pointsRecorded
        ? `Em andamento · ${job.pointsRecorded === 1 ? '1 ponto' : `${job.pointsRecorded} pontos`}`
        : 'Em andamento'
    case 'REJECTED':
      return 'Devolvida ao técnico'
    case 'REVIEW':
      return 'Aguardando aprovação'
    case 'GENERATING_PDF':
      return 'Emitindo'
    case 'RENDER_FAILED':
      return 'Falha na emissão'
    case 'APPROVED':
      return job.certificateLifecycle?.status === 'WITHDRAWN'
        ? 'Retirado'
        : 'Emitido'
    case 'SUPERSEDED':
      return 'Substituído'
    case 'CANCELED':
      return 'Cancelada'
  }
}

type StageInput = Pick<JobDetail, 'status'> & {
  certificateLifecycle?: JobDetail['certificateLifecycle']
  /** Points with readings so far (the execution caption of a job in work). */
  pointsRecorded?: number
}

/**
 * The three stage tabs of a calibration: done → "Concluída" ("Aprovada" for
 * the review); the stage in work → its own caption, who acts ("Em andamento ·
 * 1 ponto", "Aguardando aprovação", "Emitindo"); not reached → when it opens
 * ("Após o envio", "Após a aprovação") with what unlocks it as the reason. An issued certificate is the record's resting stage: done and
 * current. A cancelled job keeps its stages, none of them reached.
 */
export function buildJobStageTabs(job: StageInput): StageTab<JobStageValue>[] {
  const stage = jobStageOf(job.status)
  if (stage === null) {
    return STAGE_ORDER.map((value) => ({
      value,
      label: STAGE_LABEL[value],
      state: 'skipped',
      caption: value === 'execution' ? 'Cancelada' : 'Não realizada',
      current: value === 'execution',
    }))
  }
  const currentIndex = STAGE_ORDER.indexOf(stage)
  const issued = job.status === 'APPROVED' || job.status === 'SUPERSEDED'
  return STAGE_ORDER.map((value, index) => {
    const base = { value, label: STAGE_LABEL[value] }
    if (index < currentIndex) {
      return {
        ...base,
        state: 'done',
        caption: value === 'review' ? 'Aprovada' : 'Concluída',
        current: false,
      }
    }
    if (index > currentIndex) {
      return {
        ...base,
        state: 'blocked',
        caption: LOCKED_CAPTION[value],
        current: false,
        reason: UNLOCK_REASON[value],
      }
    }
    return {
      ...base,
      state: issued ? 'done' : 'current',
      caption: currentCaption(job),
      current: true,
    }
  })
}

/** The tab a record opens on: the stage the job is in (Execução when cancelled). */
export function defaultJobRecordTab(status: JobStatus): JobStageValue {
  return jobStageOf(status) ?? 'execution'
}

type EventInput = Parameters<typeof jobPeekEvents>[0] &
  Pick<
    JobDetail,
    | 'supersedesId'
    | 'amendmentNumber'
    | 'amendmentReason'
    | 'status'
    | 'updatedAt'
  > & {
    certificateLifecycle?: JobDetail['certificateLifecycle']
  }

/**
 * The record's history, newest first: the job's own timestamps (the detail
 * carries no event list; spec §4 "else the detail's own timestamps"), the
 * certificate's withdrawal and the amendment that opened this revision.
 */
export function jobRecordEvents(job: EventInput): TimelineEvent[] {
  // A return hands the job back to its technician: "Rui → Tina" (T2). Only
  // when the job names both people.
  const events = jobPeekEvents(job).map((event) =>
    event.id === 'rejected' && event.actor && job.technicianName
      ? { ...event, handoffTo: job.technicianName }
      : event,
  )
  if (job.supersedesId) {
    events.push({
      id: 'amendment',
      type: 'edited',
      title: `Retificação v${job.amendmentNumber || 1} aberta`,
      meta: job.amendmentReason ?? undefined,
      at: job.createdAt,
    })
  }
  const lifecycle = job.certificateLifecycle
  if (lifecycle?.status === 'WITHDRAWN' && lifecycle.changedAt) {
    events.push({
      id: 'withdrawn',
      type: 'alert',
      title: 'Certificado retirado',
      meta: lifecycle.reason ?? undefined,
      at: lifecycle.changedAt,
      tone: 'critical',
    })
  }
  if (job.status === 'CANCELED') {
    events.push({
      id: 'canceled',
      type: 'status',
      title: 'Calibração cancelada',
      at: job.updatedAt,
      tone: 'critical',
    })
  }
  return events.sort(
    (a, b) => new Date(b.at).getTime() - new Date(a.at).getTime(),
  )
}

/**
 * Where an issued certificate stands (ISO/IEC 17025 7.8.8, 7.10): withdrawn,
 * superseded by an issued amendment, else issued (and valid).
 */
export function certificateLifecycleOf(job: {
  status: string
  certificateLifecycle?: { status: CertificateLifecycleStatus } | null
}): CertificateLifecycleStatus {
  if (job.certificateLifecycle?.status === 'WITHDRAWN') return 'WITHDRAWN'
  if (
    job.status === 'SUPERSEDED' ||
    job.certificateLifecycle?.status === 'SUPERSEDED'
  ) {
    return 'SUPERSEDED'
  }
  return 'ISSUED'
}
