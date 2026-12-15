import { labUsesAllModules, useLabCountry } from '@/hooks/use-lab-country'
import { useLabSigningProfile } from '@/features/settings/lab-signing'

import type { ChecklistCountry } from './steps'

export function useChecklistCountry(): ChecklistCountry {
  const { country, isModuleEnabled } = useLabCountry()
  const profile = useLabSigningProfile()
  return {
    brazilianLab: labUsesAllModules(country),
    icpBrasil: isModuleEnabled('icpBrasil'),
    signingWithoutCertificate:
      profile === 'named_release' || profile === 'esign_simple'
        ? profile
        : null,
  }
}
