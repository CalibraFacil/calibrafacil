import type { PartyIdentifierInput } from '@calibra-facil/schemas'
import {
  getCountryProfile,
  isSupportedCountry,
  normalizeCountryCode,
  type CountryModule,
  type IdentifierSchemeKey,
} from '@calibra-facil/shared/country'

import { hiddenCountryModules } from '@/hooks/use-lab-country'
import { browserCountry } from '@/shared/country/country-options'
import {
  buildIdentifierSubmission,
  initialIdentifierDrafts,
  type IdentifierDraft,
} from '@/shared/country/identifiers-model'

export type OnboardingStepId = 'country' | 'identity' | 'contacts'

export const ONBOARDING_STEPS: readonly OnboardingStepId[] = [
  'country',
  'identity',
  'contacts',
]

export function initialOnboardingCountry({
  organizationCountry,
  languages,
}: {
  organizationCountry: string | null
  languages: readonly string[] | null | undefined
}): { country: string; fromBrowser: boolean } {
  const saved = normalizeCountryCode(organizationCountry)
  if (saved) return { country: saved, fromBrowser: false }
  const detected = browserCountry(languages)
  if (detected) return { country: detected, fromBrowser: true }
  return { country: 'BR', fromBrowser: false }
}

export type RegionalSummary = {
  currency: string
  timeZones: readonly string[]
  timeZone: string
  paper: 'A4' | 'Letter'
  certificateLanguage: ReturnType<
    typeof getCountryProfile
  >['defaults']['certificateLanguage']
  uiLocaleTarget: string
  uiLocaleAvailable: boolean
}

export function regionalSummary(
  country: string,
  browserTimeZone?: string | null,
): RegionalSummary {
  const defaults = getCountryProfile(country).defaults
  const timeZones = defaults.timeZones
  const timeZone =
    browserTimeZone && timeZones.includes(browserTimeZone)
      ? browserTimeZone
      : (timeZones[0] ?? 'UTC')
  return {
    currency: defaults.currency,
    timeZones,
    timeZone,
    paper: defaults.paper,
    certificateLanguage: defaults.certificateLanguage,
    uiLocaleTarget: defaults.uiLocaleTarget,
    uiLocaleAvailable: defaults.uiLocale !== null,
  }
}

export type AskedIdentifier = { scheme: IdentifierSchemeKey; perUnit: boolean }

export function identifiersAskedFor(country: string): AskedIdentifier[] {
  const profile = getCountryProfile(country).identifiers
  const lab = profile.lab.filter((scheme) => scheme !== 'TAX_ID')
  const units = profile.unit.filter(
    (scheme) => scheme !== 'TAX_ID' && !lab.includes(scheme),
  )
  return [
    ...lab.map((scheme) => ({ scheme, perUnit: false })),
    ...units.map((scheme) => ({ scheme, perUnit: true })),
  ]
}

export function modulesNotUsedIn(country: string): CountryModule[] {
  return hiddenCountryModules(normalizeCountryCode(country), [])
}

export function onboardingIdentifiers(
  country: string,
  existingCnpj: string | null,
): IdentifierDraft[] {
  return initialIdentifierDrafts({
    identifiers: [],
    country,
    partyKind: 'lab',
    legacyValue: country === 'BR' ? existingCnpj : null,
  }).slice(0, 1)
}

export type OnboardingDraft = {
  country: string
  timeZone: string
  identifiers: IdentifierDraft[]
  email: string
  phone: string
}

export type OnboardingProfileBody = {
  country: string
  confirmCountry: true
  timeZone: string
  identifiers?: PartyIdentifierInput[]
  cnpj?: string
  email?: string
  phone?: string
}

export type OnboardingPayloadResult =
  | { ok: true; body: OnboardingProfileBody }
  | { ok: false; blockedKeys: string[] }

function optional(value: string): string | undefined {
  const trimmed = value.trim()
  return trimmed || undefined
}

export function buildOnboardingPayload(
  draft: OnboardingDraft,
): OnboardingPayloadResult {
  const submission = buildIdentifierSubmission(draft.identifiers, draft.country)
  if (submission.kind === 'blocked') {
    return { ok: false, blockedKeys: submission.keys }
  }
  const email = optional(draft.email)
  const phone = optional(draft.phone)
  return {
    ok: true,
    body: {
      country: draft.country,
      confirmCountry: true,
      timeZone: draft.timeZone,
      ...(submission.kind === 'legacy'
        ? { cnpj: submission.value }
        : submission.identifiers.length > 0
          ? { identifiers: submission.identifiers }
          : {}),
      ...(email ? { email } : {}),
      ...(phone ? { phone } : {}),
    },
  }
}

export function currencyToSet(
  country: string,
  currentCurrency: string | null,
): string | null {
  if (!isSupportedCountry(country)) return null
  const target = getCountryProfile(country).defaults.currency
  return currentCurrency === target ? null : target
}
