import { useMemo } from 'react'
import { t } from '@lingui/core/macro'
import { GlobeIcon } from 'lucide-react'

import {
  Combobox,
  ComboboxCollection,
  ComboboxContent,
  ComboboxEmpty,
  ComboboxGroup,
  ComboboxGroupLabel,
  ComboboxInput,
  ComboboxItem,
  ComboboxList,
} from '@calibra-facil/ui/combobox'

import {
  countryDisplayName,
  matchesCountryQuery,
  otherCountryOptions,
  supportedCountryOptions,
  type CountryOption,
} from './country-options'

type CountryGroup = { value: string; items: CountryOption[] }

export function CountrySelect({
  id,
  value,
  onValueChange,
  disabled,
  placeholder,
  invalid,
  'aria-label': ariaLabel,
  'aria-describedby': ariaDescribedBy,
}: {
  id?: string
  value: string | null
  onValueChange: (country: string) => void
  disabled?: boolean
  placeholder?: string
  invalid?: boolean
  'aria-label'?: string
  'aria-describedby'?: string
}) {
  const groups = useMemo<CountryGroup[]>(
    () => [
      { value: t`Países com perfil`, items: supportedCountryOptions() },
      {
        value: t`Outro país (perfil genérico)`,
        items: otherCountryOptions(),
      },
    ],
    [],
  )
  const selected = useMemo(() => {
    for (const group of groups) {
      const match = group.items.find((option) => option.code === value)
      if (match) return match
    }
    return null
  }, [groups, value])

  return (
    <Combobox<CountryOption>
      items={groups}
      value={selected}
      onValueChange={(next) => {
        if (next) onValueChange(next.code)
      }}
      itemToStringLabel={(option) => option.name}
      isItemEqualToValue={(a, b) => a.code === b.code}
      filter={(option, query) => matchesCountryQuery(option, query)}
      disabled={disabled}
    >
      <ComboboxInput
        id={id}
        startAddon={<GlobeIcon aria-hidden />}
        placeholder={
          placeholder ?? (value ? countryDisplayName(value) : t`Escolha o país`)
        }
        aria-label={ariaLabel}
        aria-describedby={ariaDescribedBy}
        aria-invalid={invalid ? true : undefined}
        autoComplete="off"
        data-testid="country-select"
      />
      <ComboboxContent>
        <ComboboxEmpty>{t`Nenhum país encontrado`}</ComboboxEmpty>
        <ComboboxList>
          {(group: CountryGroup) => (
            <ComboboxGroup key={group.value} items={group.items}>
              <ComboboxGroupLabel>{group.value}</ComboboxGroupLabel>
              <ComboboxCollection>
                {(option: CountryOption) => (
                  <ComboboxItem
                    key={option.code}
                    value={option}
                    data-testid={`country-option-${option.code}`}
                  >
                    <span className="flex w-full min-w-0 items-center justify-between gap-3">
                      <span className="truncate">{option.name}</span>
                      {option.supported ? (
                        <span className="shrink-0 text-muted-foreground text-xs tabular-nums">
                          {option.currency} · {option.paper}
                        </span>
                      ) : null}
                    </span>
                  </ComboboxItem>
                )}
              </ComboboxCollection>
            </ComboboxGroup>
          )}
        </ComboboxList>
      </ComboboxContent>
    </Combobox>
  )
}
