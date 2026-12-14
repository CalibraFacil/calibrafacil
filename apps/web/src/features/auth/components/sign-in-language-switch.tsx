import { i18n } from '@lingui/core'
import { t } from '@lingui/core/macro'
import { LanguagesIcon } from 'lucide-react'

import { LOCALE_NAMES, isLocale } from '@calibra-facil/i18n/locales'
import { Button } from '@calibra-facil/ui/button'
import { LanguageMenuGroup } from '@calibra-facil/ui/language-menu'
import { Menu, MenuPopup, MenuTrigger } from '@calibra-facil/ui/menu'

export function SignInLanguageSwitch() {
  const name = isLocale(i18n.locale) ? LOCALE_NAMES[i18n.locale] : ''

  return (
    <Menu>
      <MenuTrigger
        render={
          <Button
            type="button"
            variant="ghost"
            size="xs"
            aria-label={t`Idioma: ${name}`}
            className="text-muted-foreground"
          />
        }
      >
        <LanguagesIcon aria-hidden />
        {name}
      </MenuTrigger>
      <MenuPopup align="start" side="top" sideOffset={6} className="min-w-48">
        <LanguageMenuGroup />
      </MenuPopup>
    </Menu>
  )
}
