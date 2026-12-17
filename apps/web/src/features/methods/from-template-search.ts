import { i18n } from '@lingui/core'
import { isLocale, type Locale } from '@calibra-facil/i18n/locales'

type FromTemplateStep = 'catalog' | 'context' | 'confirm'

export type FromTemplateSearch = {
  step?: FromTemplateStep
  template?: string
  language?: Locale
}

export function parseFromTemplateSearch(
  input: Record<string, unknown>,
): FromTemplateSearch {
  const rawStep = input.step
  const step: FromTemplateStep | undefined =
    rawStep === 'context'
      ? 'context'
      : rawStep === 'confirm'
        ? 'confirm'
        : rawStep === 'catalog'
          ? 'catalog'
          : undefined

  const template =
    typeof input.template === 'string' && input.template.length > 0
      ? input.template
      : undefined

  const language = isLocale(input.language) ? input.language : undefined

  return { step, template, language }
}

export function templateLanguageOf(search: FromTemplateSearch): Locale {
  if (search.language) return search.language
  return isLocale(i18n.locale) ? i18n.locale : 'pt-BR'
}
