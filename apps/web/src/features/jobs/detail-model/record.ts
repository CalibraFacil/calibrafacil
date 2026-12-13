import { i18n, type MessageDescriptor } from '@lingui/core'
import { msg, plural, t } from '@lingui/core/macro'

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

const STAGE_LABEL: Record<JobStageValue, MessageDescriptor> = {
  execution: msg`Execução`,
  review: msg`Revisão`,
  certificate: msg`Certificado`,
}

/** The caption of a stage the job has not reached: when it opens. */
const LOCKED_CAPTION: Record<JobStageValue, MessageDescriptor> = {
  execution: msg`Bloqueada`,
  review: msg`Após o envio`,
  certificate: msg`Após a aprovação`,
}

/** What unlocks a stage the job has not reached. */
const UNLOCK_REASON: Record<JobStageValue, MessageDescriptor> = {
  execution: msg`A execução é o início do fluxo desta calibração.`,
  review: msg`Disponível quando a execução for enviada para revisão.`,
  certificate: msg`Disponível depois da aprovação, quando o certificado é emitido.`,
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
      return t`Não iniciada`
    case 'IN_PROGRESS':
      return job.pointsRecorded
        ? plural(
            { count: job.pointsRecorded },
            {
              0: 'Em andamento · 0 pontos',
              one: 'Em andamento · # ponto',
              other: 'Em andamento · # pontos',
            },
          )
        : t`Em andamento`
    case 'REJECTED':
      return t`Devolvida ao técnico`
    case 'REVIEW':
      return t`Aguardando aprovação`
    case 'GENERATING_PDF':
      return t`Emitindo`
    case 'RENDER_FAILED':
      return t`Falha na emissão`
    case 'APPROVED':
      return job.certificateLifecycle?.status === 'WITHDRAWN'
        ? t`Retirado`
        : t`Emitido`
    case 'SUPERSEDED':
      return t`Substituído`
    case 'CANCELED':
      return t`Cancelada`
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
      label: i18n._(STAGE_LABEL[value]),
      state: 'skipped',
      caption: value === 'execution' ? t`Cancelada` : t`Não realizada`,
      current: value === 'execution',
    }))
  }
  const currentIndex = STAGE_ORDER.indexOf(stage)
  const issued = job.status === 'APPROVED' || job.status === 'SUPERSEDED'
  return STAGE_ORDER.map((value, index) => {
    const base = { value, label: i18n._(STAGE_LABEL[value]) }
    if (index < currentIndex) {
      return {
        ...base,
        state: 'done',
        // Its own entry: the caption agrees with the review ("revue" is
        // feminine in French), where a shared "Aprovada" may not.
        caption:
          value === 'review'
            ? t({ message: 'Aprovada', context: 'review stage' })
            : t`Concluída`,
        current: false,
      }
    }
    if (index > currentIndex) {
      return {
        ...base,
        state: 'blocked',
        caption: i18n._(LOCKED_CAPTION[value]),
        current: false,
        reason: i18n._(UNLOCK_REASON[value]),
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
      title: amendmentOpenedTitle(job.amendmentNumber || 1),
      meta: job.amendmentReason ?? undefined,
      at: job.createdAt,
    })
  }
  const lifecycle = job.certificateLifecycle
  if (lifecycle?.status === 'WITHDRAWN' && lifecycle.changedAt) {
    events.push({
      id: 'withdrawn',
      type: 'alert',
      title: t`Certificado retirado`,
      meta: lifecycle.reason ?? undefined,
      at: lifecycle.changedAt,
      tone: 'critical',
    })
  }
  if (job.status === 'CANCELED') {
    events.push({
      id: 'canceled',
      type: 'status',
      title: t`Calibração cancelada`,
      at: job.updatedAt,
      tone: 'critical',
    })
  }
  return events.sort(
    (a, b) => new Date(b.at).getTime() - new Date(a.at).getTime(),
  )
}

function amendmentOpenedTitle(version: number) {
  return t`Retificação v${version} aberta`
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
