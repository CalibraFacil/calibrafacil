import { useMemo, useState } from 'react'
import { plural, t } from '@lingui/core/macro'
import { InfoIcon, SearchIcon } from 'lucide-react'

import { isSupportedCountry } from '@calibra-facil/shared/country'
import { Badge } from '@calibra-facil/ui/badge'
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
  InputGroupText,
} from '@calibra-facil/ui/input-group'
import {
  NativeSelect,
  NativeSelectOption,
} from '@calibra-facil/ui/native-select'
import { cn } from '@calibra-facil/ui/utils'

import { certificateLanguageName } from '@/features/certificates/certificate-language'
import { currencyLabel } from '@/lib/finance-formatters'
import {
  countryDisplayName,
  matchesCountryQuery,
  supportedCountryOptions,
  type CountryOption,
} from '@/shared/country/country-options'
import { CountrySelect } from '@/shared/country/country-select'
import { identifierSchemeName } from '@/shared/country/identifier-labels'
import { countryModuleTitle } from '@/shared/country/module-labels'

import {
  identifiersAskedFor,
  modulesNotUsedIn,
  regionalSummary,
} from './onboarding-model'

const OTHER = 'other'

function languageName(tag: string): string {
  try {
    const names = new Intl.DisplayNames([tag], { type: 'language' })
    const name = names.of(tag) ?? tag
    return name.charAt(0).toLocaleUpperCase(tag) + name.slice(1)
  } catch {
    return tag
  }
}

function CountryRow({
  option,
  checked,
  onSelect,
}: {
  option: CountryOption
  checked: boolean
  onSelect: () => void
}) {
  return (
    <label
      className={cn(
        'flex cursor-pointer items-center gap-3 px-3 py-2.5 text-sm has-focus-visible:outline-2 has-focus-visible:outline-ring',
        checked && 'bg-muted/60',
      )}
      data-testid={`onboarding-country-option-${option.code}`}
    >
      <input
        type="radio"
        name="onboarding-country"
        value={option.code}
        checked={checked}
        onChange={onSelect}
        className="size-4 accent-foreground"
      />
      <span className="min-w-0 flex-1 truncate">{option.name}</span>
      <span className="shrink-0 text-muted-foreground text-xs tabular-nums">
        {option.currency} · {option.paper}
      </span>
    </label>
  )
}

export function CountryStep({
  country,
  suggested,
  onCountryChange,
  timeZone,
  onTimeZoneChange,
}: {
  country: string
  suggested: string | null
  onCountryChange: (country: string) => void
  timeZone: string
  onTimeZoneChange: (timeZone: string) => void
}) {
  const [query, setQuery] = useState('')
  const [otherOpen, setOtherOpen] = useState(() => !isSupportedCountry(country))
  const options = useMemo(() => supportedCountryOptions(), [])
  const suggestion = options.find((option) => option.code === suggested) ?? null
  const visible = options.filter(
    (option) =>
      option.code !== suggestion?.code && matchesCountryQuery(option, query),
  )
  const showSuggestion =
    suggestion !== null && matchesCountryQuery(suggestion, query)
  const name = countryDisplayName(country)
  const summary = regionalSummary(country, timeZone)
  const asked = identifiersAskedFor(country)
  const notUsed = modulesNotUsedIn(country)
  const otherSelected = otherOpen || !isSupportedCountry(country)

  const select = (code: string) => {
    setOtherOpen(false)
    onCountryChange(code)
  }

  return (
    <div
      className="grid grid-cols-[minmax(0,1fr)] gap-4 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] md:items-start"
      data-testid="onboarding-country-step"
    >
      <fieldset className="min-w-0 overflow-hidden rounded-xl border bg-card">
        <legend className="sr-only">{t`País do laboratório`}</legend>
        <div className="border-b p-3">
          <InputGroup>
            <InputGroupAddon>
              <SearchIcon aria-hidden />
            </InputGroupAddon>
            <InputGroupInput
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder={t`Buscar país`}
              aria-label={t`Buscar país`}
              data-testid="onboarding-country-search"
            />
            <InputGroupAddon align="inline-end">
              <InputGroupText className="shrink-0 whitespace-nowrap text-xs">
                {plural(options.length, {
                  0: '0 países',
                  one: '# país',
                  other: '# países',
                })}
              </InputGroupText>
            </InputGroupAddon>
          </InputGroup>
        </div>
        {showSuggestion && suggestion ? (
          <div>
            <p className="border-b px-3 py-1.5 text-muted-foreground text-xs">
              {t`Sugerido pelo seu navegador`}
            </p>
            <CountryRow
              option={suggestion}
              checked={!otherSelected && country === suggestion.code}
              onSelect={() => select(suggestion.code)}
            />
          </div>
        ) : null}
        <p className="border-y px-3 py-1.5 text-muted-foreground text-xs">
          {t`Todos os países`}
        </p>
        <div className="divide-y">
          {visible.map((option) => (
            <CountryRow
              key={option.code}
              option={option}
              checked={!otherSelected && country === option.code}
              onSelect={() => select(option.code)}
            />
          ))}
          <label
            className={cn(
              'flex cursor-pointer items-center gap-3 px-3 py-2.5 text-sm has-focus-visible:outline-2 has-focus-visible:outline-ring',
              otherSelected && 'bg-muted/60',
            )}
          >
            <input
              type="radio"
              name="onboarding-country"
              value={OTHER}
              checked={otherSelected}
              onChange={() => setOtherOpen(true)}
              className="size-4 accent-foreground"
            />
            <span className="min-w-0 flex-1 text-muted-foreground">
              {t`Outro país`}
            </span>
            <span className="shrink-0 text-muted-foreground text-xs">
              {t`perfil genérico`}
            </span>
          </label>
          {otherSelected ? (
            <div className="px-3 py-3">
              <CountrySelect
                value={isSupportedCountry(country) ? null : country}
                onValueChange={onCountryChange}
                aria-label={t`Outro país`}
              />
            </div>
          ) : null}
        </div>
      </fieldset>

      <section
        className="rounded-xl border bg-card"
        aria-labelledby="onboarding-defaults-title"
        data-testid="onboarding-regional-defaults"
      >
        <header className="border-b px-4 py-3">
          <h2 id="onboarding-defaults-title" className="font-semibold text-sm">
            {t`${name}: padrões regionais`}
          </h2>
          <p className="text-muted-foreground text-xs">
            {t`Confira agora; cada um pode mudar depois em Configurações.`}
          </p>
        </header>
        <div className="flex flex-col gap-4 px-4 py-4">
          <dl className="grid grid-cols-[9rem_minmax(0,1fr)] items-baseline gap-x-3 gap-y-2.5 text-sm">
            <dt className="text-muted-foreground">{t`Moeda`}</dt>
            <dd>
              {currencyLabel(summary.currency)}{' '}
              <span className="text-muted-foreground text-xs">
                {t`valores nunca convertidos`}
              </span>
            </dd>
            <dt className="text-muted-foreground">
              <label htmlFor="onboarding-time-zone">{t`Fuso horário`}</label>
            </dt>
            <dd>
              {summary.timeZones.length > 1 ? (
                <NativeSelect
                  id="onboarding-time-zone"
                  value={summary.timeZone}
                  onChange={(event) => onTimeZoneChange(event.target.value)}
                  className="w-full"
                >
                  {summary.timeZones.map((zone) => (
                    <NativeSelectOption key={zone} value={zone}>
                      {zone.replaceAll('_', ' ')}
                    </NativeSelectOption>
                  ))}
                </NativeSelect>
              ) : (
                <span id="onboarding-time-zone">
                  {summary.timeZone.replaceAll('_', ' ')}
                </span>
              )}
            </dd>
            <dt className="text-muted-foreground">{t`Idioma da interface`}</dt>
            <dd>
              {languageName(summary.uiLocaleTarget)}
              {summary.uiLocaleAvailable ? null : (
                <span className="ms-1.5 text-muted-foreground text-xs">
                  {t`em preparo`}
                </span>
              )}
            </dd>
            <dt className="text-muted-foreground">
              {t({ message: 'Papel', context: 'paper size' })}
            </dt>
            <dd>{summary.paper}</dd>
            <dt className="text-muted-foreground">{t`Certificados em`}</dt>
            <dd>{certificateLanguageName(summary.certificateLanguage)}</dd>
          </dl>
          {asked.length > 0 ? (
            <div className="flex flex-col gap-2">
              <h3 className="font-medium text-sm">{t`Vamos pedir`}</h3>
              <ul
                className="flex flex-wrap gap-1.5"
                data-testid="onboarding-asked-for"
              >
                {asked.map((item) => {
                  const label = identifierSchemeName(item.scheme, country)
                  return (
                    <li key={item.scheme}>
                      <Badge variant="outline">
                        {item.perUnit ? t`${label} por unidade` : label}
                      </Badge>
                    </li>
                  )
                })}
              </ul>
            </div>
          ) : null}
          {notUsed.length > 0 ? (
            <div className="flex flex-col gap-2">
              <h3 className="font-medium text-sm">
                {t`Não usados em ${name}`}
              </h3>
              <ul
                className="flex flex-wrap gap-1.5"
                data-testid="onboarding-not-used"
              >
                {notUsed.map((module) => (
                  <li key={module}>
                    <Badge
                      variant="outline"
                      className="text-muted-foreground line-through"
                    >
                      {countryModuleTitle(module)}
                    </Badge>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
          <p className="flex items-start gap-2 rounded-lg border bg-muted/40 px-3 py-2 text-muted-foreground text-xs">
            <InfoIcon aria-hidden className="mt-px size-3.5 shrink-0" />
            {t`O país define seus identificadores fiscais, o formato do endereço, a moeda, o papel e os módulos que você vê.`}
          </p>
        </div>
      </section>
    </div>
  )
}
