import {
  COUNTRY_MODULES,
  type CountryModule,
  type SupportedCountry,
} from "./types";

export const MODULE_COUNTRIES: Record<
  CountryModule,
  readonly SupportedCountry[]
> = {
  nfse: ["BR"],
  icpBrasil: ["BR"],
  inmetro: ["BR"],
  brazilianErp: ["BR"],
};

function effectiveCountry(country: string | null | undefined): string {
  const code = (country ?? "").trim().toUpperCase();
  return code || "BR";
}

export function isModuleAvailableInCountry(
  module: CountryModule,
  country: string | null | undefined,
): boolean {
  const code = effectiveCountry(country);
  return MODULE_COUNTRIES[module].some((candidate) => candidate === code);
}

export function isModuleEnabledForLab(
  lab: {
    country: string | null | undefined;
    enabledModules?: readonly string[] | null;
  },
  module: CountryModule,
): boolean {
  if (isModuleAvailableInCountry(module, lab.country)) return true;
  return (lab.enabledModules ?? []).includes(module);
}

export function hiddenModulesForCountry(
  country: string | null | undefined,
): CountryModule[] {
  return COUNTRY_MODULES.filter(
    (module) => !isModuleAvailableInCountry(module, country),
  );
}
