import { i18n } from '@lingui/core'

import {
  SUPPORTED_COUNTRIES,
  getCountryProfile,
  isSupportedCountry,
  normalizeCountryCode,
  type PaperSize,
} from '@calibra-facil/shared/country'

export const ISO_COUNTRY_CODES = [
  'AD',
  'AE',
  'AF',
  'AG',
  'AI',
  'AL',
  'AM',
  'AO',
  'AQ',
  'AR',
  'AS',
  'AT',
  'AU',
  'AW',
  'AX',
  'AZ',
  'BA',
  'BB',
  'BD',
  'BE',
  'BF',
  'BG',
  'BH',
  'BI',
  'BJ',
  'BL',
  'BM',
  'BN',
  'BO',
  'BQ',
  'BR',
  'BS',
  'BT',
  'BV',
  'BW',
  'BY',
  'BZ',
  'CA',
  'CC',
  'CD',
  'CF',
  'CG',
  'CH',
  'CI',
  'CK',
  'CL',
  'CM',
  'CN',
  'CO',
  'CR',
  'CU',
  'CV',
  'CW',
  'CX',
  'CY',
  'CZ',
  'DE',
  'DJ',
  'DK',
  'DM',
  'DO',
  'DZ',
  'EC',
  'EE',
  'EG',
  'EH',
  'ER',
  'ES',
  'ET',
  'FI',
  'FJ',
  'FK',
  'FM',
  'FO',
  'FR',
  'GA',
  'GB',
  'GD',
  'GE',
  'GF',
  'GG',
  'GH',
  'GI',
  'GL',
  'GM',
  'GN',
  'GP',
  'GQ',
  'GR',
  'GS',
  'GT',
  'GU',
  'GW',
  'GY',
  'HK',
  'HM',
  'HN',
  'HR',
  'HT',
  'HU',
  'ID',
  'IE',
  'IL',
  'IM',
  'IN',
  'IO',
  'IQ',
  'IR',
  'IS',
  'IT',
  'JE',
  'JM',
  'JO',
  'JP',
  'KE',
  'KG',
  'KH',
  'KI',
  'KM',
  'KN',
  'KP',
  'KR',
  'KW',
  'KY',
  'KZ',
  'LA',
  'LB',
  'LC',
  'LI',
  'LK',
  'LR',
  'LS',
  'LT',
  'LU',
  'LV',
  'LY',
  'MA',
  'MC',
  'MD',
  'ME',
  'MF',
  'MG',
  'MH',
  'MK',
  'ML',
  'MM',
  'MN',
  'MO',
  'MP',
  'MQ',
  'MR',
  'MS',
  'MT',
  'MU',
  'MV',
  'MW',
  'MX',
  'MY',
  'MZ',
  'NA',
  'NC',
  'NE',
  'NF',
  'NG',
  'NI',
  'NL',
  'NO',
  'NP',
  'NR',
  'NU',
  'NZ',
  'OM',
  'PA',
  'PE',
  'PF',
  'PG',
  'PH',
  'PK',
  'PL',
  'PM',
  'PN',
  'PR',
  'PS',
  'PT',
  'PW',
  'PY',
  'QA',
  'RE',
  'RO',
  'RS',
  'RU',
  'RW',
  'SA',
  'SB',
  'SC',
  'SD',
  'SE',
  'SG',
  'SH',
  'SI',
  'SJ',
  'SK',
  'SL',
  'SM',
  'SN',
  'SO',
  'SR',
  'SS',
  'ST',
  'SV',
  'SX',
  'SY',
  'SZ',
  'TC',
  'TD',
  'TF',
  'TG',
  'TH',
  'TJ',
  'TK',
  'TL',
  'TM',
  'TN',
  'TO',
  'TR',
  'TT',
  'TV',
  'TW',
  'TZ',
  'UA',
  'UG',
  'UM',
  'US',
  'UY',
  'UZ',
  'VA',
  'VC',
  'VE',
  'VG',
  'VI',
  'VN',
  'VU',
  'WF',
  'WS',
  'YE',
  'YT',
  'ZA',
  'ZM',
  'ZW',
] as const

export type CountryOption = {
  code: string
  name: string
  supported: boolean
  currency: string
  paper: PaperSize
}

function uiLocale(locale?: string): string {
  return locale || i18n.locale || 'pt-BR'
}

const displayNamesCache = new Map<string, Intl.DisplayNames>()

function displayNames(locale: string): Intl.DisplayNames | null {
  const cached = displayNamesCache.get(locale)
  if (cached) return cached
  try {
    const names = new Intl.DisplayNames([locale, 'en'], { type: 'region' })
    displayNamesCache.set(locale, names)
    return names
  } catch {
    return null
  }
}

export function countryDisplayName(
  code: string | null | undefined,
  locale?: string,
): string {
  const normalized = normalizeCountryCode(code)
  if (!normalized) return ''
  return displayNames(uiLocale(locale))?.of(normalized) ?? normalized
}

function toOption(code: string, locale: string): CountryOption {
  const profile = getCountryProfile(code)
  return {
    code,
    name: countryDisplayName(code, locale),
    supported: isSupportedCountry(code),
    currency: profile.defaults.currency,
    paper: profile.defaults.paper,
  }
}

function sortedByName(
  options: ReadonlyArray<CountryOption>,
  locale: string,
): CountryOption[] {
  const collator = new Intl.Collator(locale, { sensitivity: 'base' })
  const sorted = [...options]
  sorted.sort((a, b) => collator.compare(a.name, b.name))
  return sorted
}

export function supportedCountryOptions(locale?: string): CountryOption[] {
  const resolved = uiLocale(locale)
  return sortedByName(
    SUPPORTED_COUNTRIES.map((code) => toOption(code, resolved)),
    resolved,
  )
}

export function otherCountryOptions(locale?: string): CountryOption[] {
  const resolved = uiLocale(locale)
  return sortedByName(
    ISO_COUNTRY_CODES.filter((code) => !isSupportedCountry(code)).map((code) =>
      toOption(code, resolved),
    ),
    resolved,
  )
}

export function allCountryOptions(locale?: string): CountryOption[] {
  return [...supportedCountryOptions(locale), ...otherCountryOptions(locale)]
}

export function normalizeCountrySearch(value: string): string {
  return value.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim()
}

export function matchesCountryQuery(
  option: Pick<CountryOption, 'code' | 'name'>,
  query: string,
): boolean {
  const normalized = normalizeCountrySearch(query)
  if (!normalized) return true
  return (
    normalizeCountrySearch(option.name).includes(normalized) ||
    option.code.toLowerCase() === normalized
  )
}

export function browserCountry(
  languages: readonly string[] | null | undefined,
): string | null {
  const regions: string[] = []
  for (const tag of languages ?? []) {
    try {
      const region = new Intl.Locale(tag).region
      const code = normalizeCountryCode(region)
      if (code && ISO_COUNTRY_CODES.some((candidate) => candidate === code)) {
        regions.push(code)
      }
    } catch {
      continue
    }
  }
  return regions.find((code) => isSupportedCountry(code)) ?? regions[0] ?? null
}
