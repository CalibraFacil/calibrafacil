import type { SigningProfile } from '@calibra-facil/shared/signing-profile'

import { useSigningProfileData } from '@/features/settings/queries'

export function useLabSigningProfile(): SigningProfile | null {
  const { data } = useSigningProfileData()
  return data?.profile.current ?? null
}
