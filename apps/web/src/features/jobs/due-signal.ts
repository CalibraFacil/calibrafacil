import { plural, t } from '@lingui/core/macro'

import { OPEN_JOB_STATUSES, type JobStatus } from '@calibra-facil/schemas'
import type { SignalTone } from '@calibra-facil/shared/status-vocabulary'

/** How close a job is to its due date, for a list cell or a header meta item. */
export type JobDueSignal = { label: string; tone: SignalTone }

/**
 * The relative reading of a due date ("Atrasada há 2 dias", "Vence hoje",
 * "Vence em 3 dias"), only while the job is open: a released or cancelled job
 * has no deadline left to watch. `isOverdue` and `daysUntilDue` come from the
 * API, which counts in the laboratory's calendar days.
 */
export function jobDueSignal(job: {
  status: JobStatus | string
  isOverdue?: boolean | null
  daysUntilDue?: number | null
}): JobDueSignal | null {
  if (!OPEN_JOB_STATUSES.some((status) => status === job.status)) return null
  const remaining = job.daysUntilDue

  if (job.isOverdue) {
    return {
      label:
        remaining != null && remaining < 0
          ? plural(
              { days: -remaining },
              {
                0: 'Atrasada há 0 dias',
                one: 'Atrasada há # dia',
                other: 'Atrasada há # dias',
              },
            )
          : t`Atrasada`,
      tone: 'critical',
    }
  }
  if (remaining == null || remaining < 0) return null
  if (remaining === 0) return { label: t`Vence hoje`, tone: 'warning' }
  if (remaining === 1) return { label: t`Vence amanhã`, tone: 'warning' }
  if (remaining <= 3) return { label: dueInDays(remaining), tone: 'warning' }
  if (remaining <= 7) return { label: dueInDays(remaining), tone: 'neutral' }
  return null
}

function dueInDays(count: number) {
  return plural(count, {
    0: 'Vence em 0 dias',
    one: 'Vence em # dia',
    other: 'Vence em # dias',
  })
}
