import { i18n } from '@lingui/core'
import { t } from '@lingui/core/macro'
import { CheckIcon, MonitorIcon, MoonIcon, SunIcon } from 'lucide-react'
import { useTheme } from 'next-themes'
import { changeLocale } from '@calibra-facil/i18n/activate'
import { LOCALE_NAMES, LOCALES } from '@calibra-facil/i18n/locales'
import { CommandGroup, CommandItem } from '@calibra-facil/ui/command'

import { normalizeText } from '@/features/search/ranking'

import { useCommandPalette } from '../command-context'

function matches(query: string, ...texts: string[]) {
  const text = normalizeText(query)
  return (
    text === '' || texts.some((entry) => normalizeText(entry).includes(text))
  )
}

export function ThemeGroup() {
  const { theme, setTheme } = useTheme()
  const { setOpen, searchValue } = useCommandPalette()
  const current = theme ?? 'system'
  const options = [
    { value: 'system', label: t`Do sistema`, icon: MonitorIcon },
    { value: 'light', label: t`Claro`, icon: SunIcon },
    { value: 'dark', label: t`Escuro`, icon: MoonIcon },
  ].filter((option) => matches(searchValue, option.label))
  return (
    <CommandGroup heading={t`Tema`}>
      {options.map((option) => (
        <CommandItem
          key={option.value}
          value={`theme:${option.value}`}
          onSelect={() => {
            setTheme(option.value)
            setOpen(false)
          }}
        >
          <option.icon aria-hidden="true" className="text-muted-foreground" />
          <span className="flex-1">{option.label}</span>
          {current === option.value ? (
            <>
              <CheckIcon aria-hidden="true" />
              <span className="sr-only">{t`(atual)`}</span>
            </>
          ) : null}
        </CommandItem>
      ))}
    </CommandGroup>
  )
}

export function LanguageGroup() {
  const { setOpen, searchValue } = useCommandPalette()
  const options = LOCALES.filter((locale) =>
    matches(searchValue, LOCALE_NAMES[locale], locale),
  )
  return (
    <CommandGroup heading={t`Idioma`}>
      {options.map((locale) => (
        <CommandItem
          key={locale}
          value={`language:${locale}`}
          onSelect={() => {
            setOpen(false)
            if (locale !== i18n.locale) changeLocale(locale)
          }}
        >
          <span className="flex-1" lang={locale}>
            {LOCALE_NAMES[locale]}
          </span>
          {locale === i18n.locale ? (
            <>
              <CheckIcon aria-hidden="true" />
              <span className="sr-only">{t`(atual)`}</span>
            </>
          ) : null}
        </CommandItem>
      ))}
    </CommandGroup>
  )
}
