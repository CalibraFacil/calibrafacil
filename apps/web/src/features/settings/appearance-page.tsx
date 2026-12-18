import { i18n } from '@lingui/core'
import { useTheme } from 'next-themes'
import { MonitorIcon, MoonIcon, SunIcon } from 'lucide-react'
import { t } from '@lingui/core/macro'

import { chooseLocale } from '@/lib/locale-preference'
import { LOCALES, LOCALE_NAMES, isLocale } from '@calibra-facil/i18n/locales'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
} from '@calibra-facil/ui/select'
import { SettingRow, SettingsCard } from '@calibra-facil/ui/setting-rows'
import { toast } from '@calibra-facil/ui/toast-facade'

import { SettingsPage, SettingsSection } from './settings-page'

type ThemeValue = 'light' | 'dark' | 'system'

function isThemeValue(value: unknown): value is ThemeValue {
  return value === 'light' || value === 'dark' || value === 'system'
}

const themeOptions = () =>
  [
    { value: 'light', label: t`Claro`, icon: SunIcon },
    { value: 'dark', label: t`Escuro`, icon: MoonIcon },
    { value: 'system', label: t`Igual ao sistema`, icon: MonitorIcon },
  ] as const

export function AppearanceSettingsPage() {
  const { theme, setTheme } = useTheme()
  const current = isThemeValue(theme) ? theme : 'system'
  const options = themeOptions()
  const currentOption =
    options.find((option) => option.value === current) ?? options[2]
  const locale = isLocale(i18n.locale) ? i18n.locale : 'pt-BR'

  return (
    <SettingsPage
      title={t`Aparência`}
      description={t`Vale só para você, neste navegador. A marca dos certificados e o domínio do portal ficam em outras páginas.`}
    >
      <SettingsSection
        title={t`Interface`}
        description={t`Muda na hora; não há nada para salvar.`}
      >
        <SettingsCard>
          <SettingRow
            id="tema"
            label={t`Tema`}
            help={t`Claro, escuro ou o mesmo do computador.`}
            control={({ labelId }) => (
              <Select
                value={current}
                onValueChange={(value) => {
                  if (!isThemeValue(value) || value === current) return
                  setTheme(value)
                  const label =
                    options.find((option) => option.value === value)?.label ??
                    ''
                  toast.success(t`Tema: ${label}`, { id: 'theme-saved' })
                }}
              >
                <SelectTrigger
                  aria-labelledby={labelId}
                  className="@md/settings:w-56"
                >
                  <span className="flex items-center gap-2">
                    <currentOption.icon aria-hidden />
                    {currentOption.label}
                  </span>
                </SelectTrigger>
                <SelectContent>
                  {options.map((option) => (
                    <SelectItem key={option.value} value={option.value}>
                      <span className="flex items-center gap-2">
                        <option.icon aria-hidden />
                        {option.label}
                      </span>
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
          />
          <SettingRow
            id="idioma"
            label={t`Idioma`}
            help={t`A página recarrega no idioma escolhido, e os e-mails que você recebe passam a chegar nele. Certificados e e-mails aos clientes seguem o idioma de cada cliente.`}
            control={({ labelId }) => (
              <Select
                value={locale}
                onValueChange={(value) => {
                  if (isLocale(value) && value !== locale)
                    void chooseLocale(value)
                }}
              >
                <SelectTrigger
                  aria-labelledby={labelId}
                  className="@md/settings:w-56"
                >
                  <span lang={locale}>{LOCALE_NAMES[locale]}</span>
                </SelectTrigger>
                <SelectContent>
                  {LOCALES.map((item) => (
                    <SelectItem key={item} value={item} lang={item}>
                      {LOCALE_NAMES[item]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
          />
        </SettingsCard>
      </SettingsSection>
    </SettingsPage>
  )
}
