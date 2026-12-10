import { OPEN_JOB_STATUSES, type JobStatus } from '@calibra-facil/schemas'
import type { SignalTone } from '@calibra-facil/shared/status-vocabulary'

/** How close a job is to its due date, for a list cell or a header meta item. */
export type JobDueSignal = { label: string; tone: SignalTone }

function days(count: number) {
  return count === 1 ? '1 dia' : `${count} dias`
}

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
          ? `Atrasada há ${days(-remaining)}`
          : 'Atrasada',
      tone: 'critical',
    }
  }
  if (remaining == null || remaining < 0) return null
  if (remaining === 0) return { label: 'Vence hoje', tone: 'warning' }
  if (remaining === 1) return { label: 'Vence amanhã', tone: 'warning' }
  if (remaining <= 3)
    return { label: `Vence em ${days(remaining)}`, tone: 'warning' }
  if (remaining <= 7)
    return { label: `Vence em ${days(remaining)}`, tone: 'neutral' }
  return null
}
