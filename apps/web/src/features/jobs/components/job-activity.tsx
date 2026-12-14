import { useQuery } from '@tanstack/react-query'
import { t } from '@lingui/core/macro'
import {
  CalendarXIcon,
  CircleDotIcon,
  CirclePlusIcon,
  CircleXIcon,
  DownloadIcon,
  FileCheckIcon,
  FilePenLineIcon,
  FileWarningIcon,
  FileXIcon,
  PencilLineIcon,
  SendIcon,
  ShieldAlertIcon,
  ShieldCheckIcon,
  SignatureIcon,
  TagIcon,
  Undo2Icon,
  UserPlusIcon,
} from 'lucide-react'
import type { ReactNode } from 'react'

import { Button } from '@calibra-facil/ui/button'
import { STATUS_TONE } from '@calibra-facil/ui/status-tone'
import { cn } from '@calibra-facil/ui/utils'

import {
  RecordCommentComposer,
  RecordTimeline,
  type RecordTimelineEntry,
} from '@/components/record/record-timeline'
import { useRecordComments } from '@/components/record/use-record-comments'
import { useOperationAvailability } from '@/runtime/use-operation-availability'
import { calibraApi } from '@/utils/api'
import {
  buildJobActivityItems,
  jobActivityCsv,
  jobChainSummary,
  type JobActivityIcon,
  type JobActivityItem,
} from '../detail-model/activity'
import { jobRecordEvents } from '../detail-model/record'
import type { JobDetailData } from '../job-detail-types'
import { jobKeys } from '../keys'

const ICONS: Record<JobActivityIcon, ReactNode> = {
  created: <CirclePlusIcon />,
  edited: <PencilLineIcon />,
  readings: <PencilLineIcon />,
  submitted: <SendIcon />,
  approved: <SignatureIcon />,
  returned: <Undo2Icon />,
  canceled: <CircleXIcon />,
  certificate: <FileCheckIcon />,
  'certificate-error': <FileWarningIcon />,
  amendment: <FilePenLineIcon />,
  withdrawn: <FileXIcon />,
  label: <TagIcon />,
  assigned: <UserPlusIcon />,
  due: <CalendarXIcon />,
  other: <CircleDotIcon />,
}

function toEntry(item: JobActivityItem): RecordTimelineEntry {
  if (item.kind === 'comment') return item
  return {
    kind: 'event',
    id: item.id,
    icon: ICONS[item.icon],
    tone: item.tone,
    actor: item.actor,
    text: item.text,
    at: item.at,
    atLabel: item.atLabel,
    position: item.position,
    quote: item.quote,
    note: item.note,
    computedNote: item.computedNote,
    changes: item.changes,
    changedFields: item.changedFields,
  }
}

function download(name: string, text: string) {
  const blob = new Blob([`﻿${text}`], { type: 'text/csv;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = name
  link.click()
  URL.revokeObjectURL(url)
}

function OfflineActivity({
  job,
  message,
}: {
  job: JobDetailData
  message: string
}) {
  const entries: RecordTimelineEntry[] = jobRecordEvents(job)
    .slice()
    .reverse()
    .map((event) => ({
      kind: 'event',
      id: event.id,
      icon: <CircleDotIcon />,
      tone: event.tone,
      actor: null,
      text: event.title,
      at: typeof event.at === 'string' ? event.at : event.at.toISOString(),
    }))
  return (
    <RecordTimeline
      label={t`Atividade da calibração`}
      status={<span>{message}</span>}
      entries={entries}
    />
  )
}

export function useJobActivityData(
  job: Pick<JobDetailData, 'id'>,
  apiJobId: string,
) {
  const availability = useOperationAvailability('jobs', 'activity')
  const activity = useQuery({
    queryKey: jobKeys.activity(job.id),
    queryFn: () => calibraApi.jobs.activity({ params: { id: apiJobId } }),
    enabled: availability.available,
  })
  return { availability, activity }
}

export function approvalInputSha256(
  data:
    | {
        data: ReadonlyArray<{
          action: string
          certificateInputSha256: string | null
        }>
      }
    | undefined,
): string | null {
  const approvals = (data?.data ?? []).filter(
    (entry) => entry.action === 'approve' && entry.certificateInputSha256,
  )
  return approvals.at(-1)?.certificateInputSha256 ?? null
}

export function JobActivity({
  job,
  apiJobId,
}: {
  job: JobDetailData
  apiJobId: string
}) {
  const { availability, activity } = useJobActivityData(job, apiJobId)
  const comments = useRecordComments('calibration_job', job.id, () => {
    void activity.refetch()
  })

  if (!availability.available) {
    return (
      <OfflineActivity
        job={job}
        message={t`A trilha de auditoria e os comentários ficam disponíveis online.`}
      />
    )
  }

  const items = buildJobActivityItems({
    activity: activity.data ?? null,
    comments: comments.comments,
    job,
  })
  const chain = activity.data ? jobChainSummary(activity.data) : null
  const exportLabel = t`Exportar`

  return (
    <RecordTimeline
      label={t`Atividade da calibração`}
      status={
        chain ? (
          <span
            className={cn(
              'inline-flex items-center gap-1.5',
              chain.tone === 'ok' ? undefined : STATUS_TONE[chain.tone].text,
            )}
            data-slot="audit-chain-status"
          >
            {chain.tone === 'ok' ? (
              <ShieldCheckIcon
                aria-hidden
                className={cn('size-3.5', STATUS_TONE.ok.icon)}
              />
            ) : (
              <ShieldAlertIcon aria-hidden className="size-3.5" />
            )}
            {chain.text}
          </span>
        ) : activity.isError ? (
          <span>{t`Não foi possível ler a trilha de auditoria.`}</span>
        ) : null
      }
      action={
        items.length > 0 ? (
          <Button
            variant="ghost"
            size="xs"
            onClick={() =>
              download(
                `${job.jobId}-trilha.csv`,
                jobActivityCsv(job.jobId, items),
              )
            }
          >
            <DownloadIcon />
            {exportLabel}
          </Button>
        ) : null
      }
      entries={items.map(toEntry)}
    >
      <RecordCommentComposer
        pending={comments.pending}
        onSubmit={comments.publish}
      />
    </RecordTimeline>
  )
}
