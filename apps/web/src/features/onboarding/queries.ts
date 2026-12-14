import { queryOptions, useQuery } from '@tanstack/react-query'

import { calibraApi } from '@/utils/api'
import { onboardingKeys } from '@/features/onboarding/keys'

function activationChecklistQueryOptions() {
  return queryOptions({
    queryKey: onboardingKeys.checklist,
    queryFn: () => calibraApi.onboarding.getChecklist(),
    staleTime: 30_000,
  })
}

export function useActivationChecklist({ enabled = true } = {}) {
  return useQuery({ ...activationChecklistQueryOptions(), enabled })
}
