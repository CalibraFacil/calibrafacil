import type { QueryKey } from '@tanstack/react-query'

import { assetKeys } from '@/features/assets/keys'
import { customerKeys } from '@/features/customers/keys'
import { dashboardKeys } from '@/features/dashboard/keys'
import { financeKeys } from '@/features/finance/keys'
import { notificationKeys } from '@/features/notifications/keys'
import { serviceOrderKeys } from '@/features/service-orders/keys'
import { visitKeys } from '@/features/visits/keys'
import { jobKeys } from './keys'

export type JobLifecycleEvent =
  | 'approved'
  | 'rejected'
  | 'cancelled'
  | 'assigned'
  | 'submitted'
  | 'amended'
  | 'withdrawn'

const JOB_VIEWS: QueryKey[] = [
  jobKeys.all,
  dashboardKeys.all,
  jobKeys.forNonConformance,
]

export const JOB_EVENT_EFFECTS: Record<JobLifecycleEvent, QueryKey[]> = {
  approved: [
    ...JOB_VIEWS,
    ...assetKeys.prefixes,
    customerKeys.ootEventsAll,
    ...serviceOrderKeys.prefixes,
    notificationKeys.all,
    financeKeys.all,
  ],
  rejected: [...JOB_VIEWS, notificationKeys.all],
  cancelled: [
    ...JOB_VIEWS,
    ...serviceOrderKeys.prefixes,
    ...visitKeys.prefixes,
  ],
  assigned: [...JOB_VIEWS, notificationKeys.all],
  submitted: [...JOB_VIEWS, notificationKeys.all],
  amended: [...JOB_VIEWS, ...assetKeys.prefixes],
  withdrawn: [...JOB_VIEWS, customerKeys.ootEventsAll, assetKeys.details],
}

export function jobEventQueryKeys(event: JobLifecycleEvent): QueryKey[] {
  return JOB_EVENT_EFFECTS[event]
}
