import { labUsesAllModules, useLabCountry } from '@/hooks/use-lab-country'

import type { ChecklistCountry } from './steps'

export function useChecklistCountry(): ChecklistCountry {
  const { country, isModuleEnabled } = useLabCountry()
  return {
    brazilianLab: labUsesAllModules(country),
    icpBrasil: isModuleEnabled('icpBrasil'),
  }
}
