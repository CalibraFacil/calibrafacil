import type { ActivationStepId } from '@calibra-facil/client-runtime'

import { ACTIVATION_STEPS } from './steps'

export type OnboardingSearch = Record<string, unknown> & {
  onboarding?: ActivationStepId
}

const STEP_IDS: ReadonlySet<string> = new Set(
  ACTIVATION_STEPS.map((step) => step.id),
)

export function validateOnboardingSearch(
  search: Record<string, unknown>,
): OnboardingSearch {
  const { onboarding, ...rest } = search
  const step =
    typeof onboarding === 'string' && STEP_IDS.has(onboarding)
      ? ACTIVATION_STEPS.find((candidate) => candidate.id === onboarding)
      : undefined

  return step ? { ...rest, onboarding: step.id } : rest
}
