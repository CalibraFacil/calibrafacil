import type { ReactNode } from 'react'
import { t } from '@lingui/core/macro'

import { Button } from '@calibra-facil/ui/button'
import { Field } from '@calibra-facil/ui/field'
import {
  NativeSelect,
  NativeSelectOption,
} from '@calibra-facil/ui/native-select'

import { certificateLanguageName } from '@/features/certificates/certificate-language'
import { currencyLabel } from '@/lib/finance-formatters'
import { countryDisplayName } from '@/shared/country/country-options'
import { CountrySelect } from '@/shared/country/country-select'
import { countryModuleTitle } from '@/shared/country/module-labels'

import {
  hiddenModulesAfterCountryChange,
  regionDefaults,
  timeZoneFitsCountry,
} from '../organization-identity-model'
import type { TimeZoneOption } from '../organization-model'
import { SettingsFormCard, SettingsSection } from '../settings-page'

function RegionRow({
  label,
  children,
}: {
  label: string
  children: ReactNode
}) {
  return (
    <div className="grid gap-1 sm:grid-cols-[12rem_minmax(0,1fr)] sm:items-baseline">
      <span className="text-muted-foreground text-sm">{label}</span>
      <span className="min-w-0 text-sm">{children}</span>
    </div>
  )
}

function DefaultHint({ children }: { children: ReactNode }) {
  return <span className="ms-2 text-muted-foreground text-xs">{children}</span>
}

export function RegionSection({
  country,
  savedCountry,
  countryLocked,
  onCountryChange,
  currency,
  timeZone,
  onTimeZoneChange,
  zoneOptions,
  zoneChanging,
  paperSize,
  onPaperSizeChange,
}: {
  country: string | null
  savedCountry: string | null
  countryLocked: boolean
  onCountryChange: (country: string) => void
  currency: string | null
  timeZone: string
  onTimeZoneChange: (timeZone: string) => void
  zoneOptions: TimeZoneOption[]
  zoneChanging: boolean
  paperSize: '' | 'A4' | 'Letter'
  onPaperSizeChange: (paper: '' | 'A4' | 'Letter') => void
}) {
  const effective = country ?? 'BR'
  const countryName = countryDisplayName(effective)
  const defaults = regionDefaults(effective)
  const defaultHint = t`Padrão do país (${countryName})`
  const zoneFits = timeZoneFitsCountry(timeZone, effective)
  const hidden = hiddenModulesAfterCountryChange(country)
  const countryChanged = country !== savedCountry
  const suggestedZone = defaults.timeZone
  const hiddenNames = hidden.map(countryModuleTitle).join(', ')
  const defaultCurrency = defaults.currency
  const defaultPaper = defaults.paper

  return (
    <SettingsSection
      id="pais-e-regiao"
      title={t`País e região`}
      description={t`Define os identificadores, o formato do endereço e os módulos que você vê.`}
    >
      <SettingsFormCard>
        <Field
          label={t`País do laboratório`}
          description={
            countryLocked
              ? t`O laboratório já emitiu certificados ou documentos de cobrança: o país só muda pelo suporte, e os documentos emitidos mantêm os dados da emissão.`
              : t`Depois do primeiro certificado ou documento de cobrança emitido, o país só muda pelo suporte.`
          }
        >
          <div className="w-full @lg:max-w-md">
            <CountrySelect
              id="lab-country"
              value={effective}
              onValueChange={onCountryChange}
              disabled={countryLocked}
              aria-label={t`País do laboratório`}
            />
          </div>
        </Field>
        <div className="flex flex-col gap-3 border-t pt-4">
          <RegionRow label={t`Moeda`}>
            {currency ? currencyLabel(currency) : '—'}
            {currency === defaults.currency ? (
              <DefaultHint>{defaultHint}</DefaultHint>
            ) : (
              <DefaultHint>
                {t`O padrão do país (${countryName}) é ${defaultCurrency}; mude em Moeda, abaixo.`}
              </DefaultHint>
            )}
          </RegionRow>

          <RegionRow label={t`Idioma dos certificados`}>
            {certificateLanguageName(defaults.certificateLanguage)}
            <DefaultHint>{defaultHint}</DefaultHint>
          </RegionRow>
        </div>
        <div id="papel" className="scroll-mt-24">
          <Field
            label={t({ message: 'Papel', context: 'paper size' })}
            description={t`O tamanho da folha dos certificados, orçamentos e ordens de serviço. ${defaultHint}: ${defaultPaper}.`}
          >
            <NativeSelect
              value={paperSize}
              onChange={(event) => {
                const next = event.target.value
                onPaperSizeChange(
                  next === 'A4' || next === 'Letter' ? next : '',
                )
              }}
              className="w-full @lg:max-w-md"
              aria-label={t({ message: 'Papel', context: 'paper size' })}
            >
              <NativeSelectOption value="">
                {t`Padrão do país (${defaultPaper})`}
              </NativeSelectOption>
              <NativeSelectOption value="A4">A4</NativeSelectOption>
              <NativeSelectOption value="Letter">
                {t({ message: 'Carta (Letter)', context: 'paper size' })}
              </NativeSelectOption>
            </NativeSelect>
          </Field>
        </div>
        <div id="fuso-horario" className="scroll-mt-24">
          <Field
            label={t`Fuso horário do laboratório`}
            description={
              zoneChanging
                ? t`Ao salvar, os horários passam a ser mostrados no novo fuso. Nenhuma data registrada é alterada, e os certificados já emitidos mantêm o fuso da emissão.`
                : zoneFits
                  ? t`O dia a que cada registro pertence e os horários mostrados seguem este fuso. ${defaultHint}.`
                  : t`Este fuso não é do país (${countryName}).`
            }
          >
            <div className="flex w-full flex-wrap items-center gap-2">
              <NativeSelect
                value={timeZone}
                onChange={(event) => onTimeZoneChange(event.target.value)}
                className="w-full @lg:max-w-md"
                aria-label={t`Fuso horário do laboratório`}
              >
                {zoneOptions.map((option) => (
                  <NativeSelectOption key={option.value} value={option.value}>
                    {option.label}
                  </NativeSelectOption>
                ))}
              </NativeSelect>
              {zoneFits ? null : (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => onTimeZoneChange(suggestedZone)}
                >
                  {t`Usar ${suggestedZone}`}
                </Button>
              )}
            </div>
          </Field>
        </div>
        {countryChanged || hidden.length > 0 ? (
          <p
            className="rounded-lg border bg-muted/40 px-3 py-2 text-muted-foreground text-sm"
            data-testid="region-hidden-modules"
          >
            {hidden.length > 0
              ? t`Indisponíveis no país (${countryName}) e escondidos: ${hiddenNames}. Ative em Configurações → Módulos se precisar.`
              : t`Todos os módulos ficam visíveis no país (${countryName}).`}
          </p>
        ) : null}
      </SettingsFormCard>
    </SettingsSection>
  )
}
