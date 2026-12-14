import { t } from '@lingui/core/macro'
import type { CatalogOption } from '@calibra-facil/contracts'
import { CheckIcon } from 'lucide-react'

import { Button } from '@calibra-facil/ui/button'

import {
  APPROVAL_SPEC_KEY,
  catalogSuggestions,
  type CatalogFormPatch,
  type CatalogFormState,
  type CatalogSpecField,
} from '@/features/assets/catalog-form'

function focusSpecField(key: string) {
  const element = document.getElementById(`spec-${key}`)
  if (!(element instanceof HTMLElement)) return
  element.scrollIntoView({ behavior: 'smooth', block: 'center' })
  element.focus({ preventScroll: true })
}

export function ModelApprovalRow({
  value,
  legal,
  disabled,
}: {
  value: string
  legal: boolean
  disabled?: boolean
}) {
  const missing = value.trim() === ''
  return (
    <div className="flex flex-col gap-1">
      <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
        <span className="text-muted-foreground">{t`Aprovação do modelo`}</span>
        <span className="flex items-center gap-3">
          {missing ? (
            <span
              className={
                legal
                  ? 'font-medium text-warning-foreground'
                  : 'text-muted-foreground'
              }
            >
              {t`Não consta`}
            </span>
          ) : (
            <span className="tabular-nums">{value}</span>
          )}
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={disabled}
            onClick={() => focusSpecField(APPROVAL_SPEC_KEY)}
          >
            {missing ? t`Informar a portaria` : t`Corrigir`}
          </Button>
        </span>
      </div>
      {missing && legal ? (
        <p className="text-muted-foreground text-xs">
          {t`A Portaria Inmetro 457/2021 pede a portaria do modelo na OS de instrumento sob controle legal. Placa apagada? Confira pelo fabricante e pelo modelo.`}
        </p>
      ) : null}
    </div>
  )
}

export function CatalogSuggestions({
  option,
  definition,
  form,
  onTake,
  disabled,
}: {
  option: CatalogOption | null
  definition: readonly CatalogSpecField[]
  form: CatalogFormState
  onTake: (patch: CatalogFormPatch) => void
  disabled?: boolean
}) {
  const suggestions = catalogSuggestions(option, definition, form)
  if (suggestions.length === 0) return null
  return (
    <section
      aria-label={t`Sugestões da aprovação do modelo`}
      className="flex flex-col gap-2 rounded-lg border px-3 py-2.5"
    >
      <div className="flex flex-col gap-0.5">
        <h3 className="font-medium text-sm">
          {t`Sugestões da aprovação do modelo`}
        </h3>
        <p className="text-muted-foreground text-xs">
          {t`Valores da portaria, não da placa: confira e use um a um. Uma faixa vale para a família inteira e não vira número.`}
        </p>
      </div>
      <ul className="flex flex-col divide-y">
        {suggestions.map((suggestion) => (
          <li
            key={suggestion.key}
            className="flex flex-wrap items-center justify-between gap-2 py-1.5 text-sm"
          >
            <span className="text-muted-foreground">{suggestion.label}</span>
            <span className="flex items-center gap-3">
              <span className="tabular-nums">{suggestion.text}</span>
              {suggestion.taken ? (
                <span className="inline-flex items-center gap-1 text-muted-foreground text-xs">
                  <CheckIcon className="size-3.5" aria-hidden />
                  {t`Em uso`}
                </span>
              ) : suggestion.patch ? (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={disabled}
                  aria-label={t`Usar ${suggestion.label}: ${suggestion.text}`}
                  onClick={() => {
                    if (suggestion.patch) onTake(suggestion.patch)
                  }}
                >
                  {t`Usar`}
                </Button>
              ) : (
                <span className="text-muted-foreground text-xs">
                  {t`Confira na placa`}
                </span>
              )}
            </span>
          </li>
        ))}
      </ul>
    </section>
  )
}
