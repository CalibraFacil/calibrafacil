import { labAuthClient } from '@calibra-facil/auth/client'
import { changeLocale } from '@calibra-facil/i18n/activate'
import type { Locale } from '@calibra-facil/i18n/locales'

export async function chooseLocale(locale: Locale): Promise<void> {
  try {
    await labAuthClient.updateUser({ locale })
  } catch {}
  changeLocale(locale)
}
