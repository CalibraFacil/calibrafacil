/**
 * Reusable editor for a contract's negotiated price table. Controlled: the
 * parent owns the `value` array, the editor emits the next array on every
 * change. Rows carry a stable `id` so React keys are not array indices, and
 * selecting a service auto-fills its catalog price. Price is held as integer
 * cents via CurrencyInput — no raw-cents or free-text parsing at the call site.
 */
import { useState } from 'react'
import { PlusIcon, Trash2Icon } from 'lucide-react'
import { t } from '@lingui/core/macro'

import { Button } from '@calibra-facil/ui/button'
import { CurrencyInput } from '@/components/ui/currency-input'
import { Field, FieldLabel } from '@calibra-facil/ui/field'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@calibra-facil/ui/select'
import type { FinanceContractServiceOption } from '@/features/finance/types'

export type ServiceTermDraft = {
  id: string
  serviceId: string
  priceCents: number
}

function removeLabel(index: number) {
  const position = index + 1
  return t`Remover serviço ${position}`
}

export function createEmptyServiceTerm(): ServiceTermDraft {
  return { id: crypto.randomUUID(), serviceId: '', priceCents: 0 }
}

export function ServiceTermsEditor({
  value,
  onChange,
  services,
  onValidityChange,
  currency,
}: {
  value: ServiceTermDraft[]
  onChange: (next: ServiceTermDraft[]) => void
  services: FinanceContractServiceOption[]
  /** ISO 4217 code of the agreement's prices. */
  currency: string
  /** False while any price field holds text that is not an amount. */
  onValidityChange?: (valid: boolean) => void
}) {
  // Ids of the rows whose price text does not parse: those rows keep their
  // last valid cents in `value`, so the parent has to hold its save.
  const [invalidIds, setInvalidIds] = useState<string[]>([])

  function setTermValidity(id: string, valid: boolean) {
    const next = valid
      ? invalidIds.filter((entry) => entry !== id)
      : invalidIds.includes(id)
        ? invalidIds
        : [...invalidIds, id]
    if (next === invalidIds || next.length === invalidIds.length) return
    setInvalidIds(next)
    onValidityChange?.(next.length === 0)
  }

  function updateAt(index: number, patch: Partial<ServiceTermDraft>) {
    onChange(
      value.map((entry, entryIndex) =>
        entryIndex === index ? { ...entry, ...patch } : entry,
      ),
    )
  }

  function selectService(index: number, serviceId: string) {
    const service = services.find((entry) => String(entry.id) === serviceId)
    updateAt(index, {
      serviceId,
      priceCents:
        service?.price != null ? service.price : value[index].priceCents,
    })
  }

  return (
    <div className="flex flex-col gap-4">
      <ul className="flex flex-col gap-4">
        {value.map((term, index) => (
          <li
            key={term.id}
            className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_11rem_auto] sm:items-end"
          >
            <Field>
              <FieldLabel>{t`Serviço`}</FieldLabel>
              <Select
                value={term.serviceId || undefined}
                onValueChange={(serviceId) =>
                  selectService(index, serviceId ?? '')
                }
              >
                <SelectTrigger className="w-full">
                  <SelectValue placeholder={t`Selecione um serviço`} />
                </SelectTrigger>
                <SelectContent align="start">
                  {services.map((service) => (
                    <SelectItem key={service.id} value={String(service.id)}>
                      {service.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>

            <Field>
              <FieldLabel>{t`Preço negociado`}</FieldLabel>
              <CurrencyInput
                valueCents={term.priceCents}
                onValueChange={(priceCents) => updateAt(index, { priceCents })}
                onValidityChange={(valid) => setTermValidity(term.id, valid)}
                currency={currency}
              />
            </Field>

            <Button
              type="button"
              variant="ghost"
              size="icon"
              aria-label={removeLabel(index)}
              disabled={value.length === 1}
              onClick={() => {
                if (value.length === 1) return
                setTermValidity(term.id, true)
                onChange(value.filter((_, entryIndex) => entryIndex !== index))
              }}
            >
              <Trash2Icon />
            </Button>
          </li>
        ))}
      </ul>

      <Button
        type="button"
        variant="outline"
        size="sm"
        className="w-fit"
        onClick={() => onChange([...value, createEmptyServiceTerm()])}
      >
        <PlusIcon />
        {t`Adicionar serviço`}
      </Button>
    </div>
  )
}
