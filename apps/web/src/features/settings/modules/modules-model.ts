import {
  COUNTRY_MODULES,
  isModuleAvailableInCountry,
  type CountryModule,
} from '@calibra-facil/shared/country'

export type CountryModuleRow = {
  module: CountryModule
  availableInCountry: boolean
  enabled: boolean
}

export function countryModuleRows(
  country: string | null,
  enabledModules: ReadonlyArray<CountryModule>,
): CountryModuleRow[] {
  return COUNTRY_MODULES.map((module) => {
    const availableInCountry = isModuleAvailableInCountry(module, country)
    return {
      module,
      availableInCountry,
      enabled: availableInCountry || enabledModules.includes(module),
    }
  })
}

export function withModuleToggled(
  enabledModules: ReadonlyArray<CountryModule>,
  module: CountryModule,
  on: boolean,
): CountryModule[] {
  const rest = enabledModules.filter((candidate) => candidate !== module)
  const next = on ? [...rest, module] : rest
  return COUNTRY_MODULES.filter((candidate) => next.includes(candidate))
}
