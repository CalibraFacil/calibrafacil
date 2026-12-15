import { t } from '@lingui/core/macro'

import {
  CUSTOMER_TAX_TREATMENTS,
  PARTY_KINDS,
  type CustomerTaxTreatment,
  type PartyKind,
} from '@calibra-facil/shared/tax'
import { Field, FieldDescription, FieldLabel } from '@calibra-facil/ui/field'
import { Input } from '@calibra-facil/ui/input'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
} from '@calibra-facil/ui/select'

import type { CustomerTaxDraft } from '@/features/customers/forms'

const NO_KIND = 'unset'

export function partyKindLabel(kind: PartyKind | null): string {
  switch (kind) {
    case 'company':
      return t`Empresa`
    case 'person':
      return t`Pessoa física`
    case 'public_body':
      return t`Órgão público`
    case null:
      return t`Empresa (padrão)`
  }
}

export function customerTaxTreatmentLabel(
  treatment: CustomerTaxTreatment,
): string {
  switch (treatment) {
    case 'auto':
      return t`Automático pelo país e pelo número de IVA`
    case 'standard':
      return t`Sempre cobrar o imposto do laboratório`
    case 'reverse_charge':
      return t`Autoliquidação pelo cliente`
    case 'zero_rated':
      return t`Exportação, alíquota zero`
    case 'exempt':
      return t`Isento`
  }
}

export function CustomerTaxFields({
  value,
  onChange,
  disabled,
}: {
  value: CustomerTaxDraft
  onChange: (value: CustomerTaxDraft) => void
  disabled: boolean
}) {
  return (
    <div className="grid gap-5 sm:grid-cols-2">
      <Field>
        <FieldLabel htmlFor="customer-party-kind">{t`Tipo de cliente`}</FieldLabel>
        <Select
          value={value.partyKind ?? NO_KIND}
          onValueChange={(next) =>
            onChange({
              ...value,
              partyKind: PARTY_KINDS.find((kind) => kind === next) ?? null,
            })
          }
        >
          <SelectTrigger id="customer-party-kind" disabled={disabled}>
            {partyKindLabel(value.partyKind)}
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={NO_KIND}>{partyKindLabel(null)}</SelectItem>
            {PARTY_KINDS.map((kind) => (
              <SelectItem key={kind} value={kind}>
                {partyKindLabel(kind)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <FieldDescription>
          {t`Pessoa física paga o imposto do laboratório mesmo em outro país.`}
        </FieldDescription>
      </Field>
      <Field>
        <FieldLabel htmlFor="customer-tax-treatment">{t`Tratamento fiscal`}</FieldLabel>
        <Select
          value={value.taxTreatment}
          onValueChange={(next) => {
            const treatment = CUSTOMER_TAX_TREATMENTS.find(
              (candidate) => candidate === next,
            )
            if (treatment) onChange({ ...value, taxTreatment: treatment })
          }}
        >
          <SelectTrigger id="customer-tax-treatment" disabled={disabled}>
            {customerTaxTreatmentLabel(value.taxTreatment)}
          </SelectTrigger>
          <SelectContent>
            {CUSTOMER_TAX_TREATMENTS.map((treatment) => (
              <SelectItem key={treatment} value={treatment}>
                {customerTaxTreatmentLabel(treatment)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <FieldDescription>
          {t`No automático, um cliente empresa de outro país da UE com número de IVA recebe autoliquidação.`}
        </FieldDescription>
      </Field>
      {value.taxTreatment === 'exempt' ? (
        <Field className="sm:col-span-2">
          <FieldLabel htmlFor="customer-tax-exemption-reason">
            {t`Motivo da isenção`}
          </FieldLabel>
          <Input
            id="customer-tax-exemption-reason"
            value={value.taxExemptionReason}
            disabled={disabled}
            onChange={(event) =>
              onChange({ ...value, taxExemptionReason: event.target.value })
            }
          />
          <FieldDescription>
            {t`Sai no documento de cobrança, ao lado do imposto isento.`}
          </FieldDescription>
        </Field>
      ) : null}
    </div>
  )
}
