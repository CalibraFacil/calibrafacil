import { t } from '@lingui/core/macro'
import { useCallback, useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { toast } from '@calibra-facil/ui/toast-facade'

import type { CustomerRecord } from '@calibra-facil/contracts'

import { calibraApi } from '@/utils/api'
import type { CustomerDetail } from '@/features/customers/types'
import {
  Field,
  FieldDescription,
  FieldError,
  FieldGroup,
  FieldLabel,
} from '@calibra-facil/ui/field'
import { Input } from '@calibra-facil/ui/input'
import { MaskedInput } from '@/components/ui/masked-input'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
} from '@calibra-facil/ui/select'
import { FormActions } from '@calibra-facil/ui/form-actions'
import { brazilPhoneMask } from '@/lib/input-masks'
import { keepOrFill, type CnpjLookupResult } from '@/lib/cnpj-lookup'
import { formValuesEqual } from '@/shared/forms/form-equality'
import { VariantSection } from '@/shared/variant-section'
import { useLabCountry } from '@/hooks/use-lab-country'
import { addressSectionHint } from '@/shared/country/address-labels'
import { CertificateLanguageSelect } from '@/features/certificates/certificate-language'
import { customerKeys } from '@/features/customers/keys'
import { customerGroupKeys } from '@/features/customer-groups/keys'
import {
  parseCustomerForm,
  type CustomerFormData,
} from '@/features/customers/forms'
import {
  createCustomerPartyDraft,
  usesBrazilianTaxIdField,
  type CustomerPartyDraft,
} from '@/features/customers/party-model'
import { mergeCnpjIntoParty } from '@/features/customers/cnpj-fill'
import { CustomerTaxFields } from '@/features/customers/components/customer-tax-fields'
import { einvoiceFormatsForCountry } from '@calibra-facil/einvoice/codes'
import {
  CustomerAddressFields,
  CustomerCountryFields,
  CustomerIdentifierFields,
  RemovedFieldsNote,
} from '@/features/customers/components/customer-party-fields'

const NO_GROUP_VALUE = 'none'

export type CustomerGroupOption = { id: number; name: string }

export type UpdatedCustomer = CustomerRecord

type UpdateCustomerBody = Parameters<
  typeof calibraApi.customers.update
>[0]['body']

function formDataFrom(
  customer: CustomerDetail,
  labCountry: string | null,
): CustomerFormData {
  return {
    name: customer.name || '',
    tradeName: customer.tradeName || '',
    email: customer.email || '',
    phone: customer.phone || '',
    certificateLanguage: customer.certificateLanguage ?? null,
    party: createCustomerPartyDraft(customer, labCountry),
    tax: {
      partyKind: customer.partyKind ?? null,
      taxTreatment: customer.taxTreatment ?? 'auto',
      taxExemptionReason: customer.taxExemptionReason ?? '',
      buyerReference: customer.buyerReference ?? '',
      einvoiceEndpoint: customer.einvoiceEndpoint ?? '',
    },
  }
}

export function CustomerEditForm({
  customer,
  customerId,
  groups,
  showGroupField,
  onSaved,
  onCancel,
  variant = 'page',
}: {
  customer: CustomerDetail
  customerId: string
  groups: CustomerGroupOption[]
  showGroupField: boolean
  onSaved: (customer: UpdatedCustomer) => void
  onCancel?: () => void
  variant?: 'page' | 'sheet'
}) {
  const queryClient = useQueryClient()
  const { country: labCountry } = useLabCountry()
  const showTaxFields = (labCountry ?? 'BR') !== 'BR'
  const showEInvoiceFields = einvoiceFormatsForCountry(labCountry).length > 0
  const [initial] = useState(() => ({
    form: formDataFrom(customer, labCountry),
    groupId: customer.group?.id ?? customer.groupId ?? null,
  }))
  const [formData, setFormData] = useState<CustomerFormData>(initial.form)
  const [groupId, setGroupId] = useState<number | null>(initial.groupId)
  const [formError, setFormError] = useState<string | null>(null)
  const [identifiersError, setIdentifiersError] = useState<string | null>(null)
  const isDirty = !formValuesEqual(
    { form: initial.form, groupId: initial.groupId },
    { form: formData, groupId },
  )
  const hadIdentifiers =
    (customer.identifiers?.length ?? 0) > 0 || Boolean(customer.taxId)

  const updateMutation = useMutation({
    mutationFn: async (data: UpdateCustomerBody) =>
      calibraApi.customers.update({
        params: { id: customerId },
        body: data,
      }),
    onSuccess: (updated) => {
      queryClient.invalidateQueries({
        queryKey: customerKeys.detail(customerId),
      })
      queryClient.invalidateQueries({ queryKey: customerKeys.all })
      queryClient.invalidateQueries({ queryKey: customerGroupKeys.details })
      queryClient.invalidateQueries({ queryKey: customerGroupKeys.all })
      toast.success(t`Cliente atualizado com sucesso!`)
      onSaved(updated)
    },
    onError: (error) => {
      toast.error(error.message || t`Erro ao atualizar cliente`)
    },
  })
  const isSaving = updateMutation.isPending

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    setFormError(null)
    setIdentifiersError(null)

    if (!formData.name.trim()) {
      setFormError(t`Informe o nome ou razão social do cliente.`)
      return
    }

    const parsed = parseCustomerForm(formData, {
      hadIdentifiers,
      includeTax: showTaxFields,
      includeEInvoice: showEInvoiceFields,
    })
    if (!parsed.success) {
      const identifiers = parsed.fieldErrors.find(
        (error) => error.field === 'identifiers',
      )
      if (identifiers) setIdentifiersError(identifiers.message)
      else setFormError(parsed.message)
      toast.error(parsed.message)
      return
    }

    updateMutation.mutate({
      ...parsed.data,
      certificateLanguage: formData.certificateLanguage,
      ...(showGroupField ? { groupId } : {}),
    })
  }

  const setText = (
    field: 'name' | 'tradeName' | 'email' | 'phone',
    value: string,
  ) => setFormData((prev) => ({ ...prev, [field]: value }))

  const updateParty = useCallback(
    (update: (party: CustomerPartyDraft) => CustomerPartyDraft) => {
      setFormData((prev) => ({ ...prev, party: update(prev.party) }))
      setIdentifiersError(null)
    },
    [],
  )

  const handleCnpjResolved = useCallback((result: CnpjLookupResult) => {
    setFormData((prev) => ({
      ...prev,
      name: keepOrFill(prev.name, result.name),
      tradeName: keepOrFill(prev.tradeName, result.tradeName),
      email: keepOrFill(prev.email, result.email),
      phone: keepOrFill(prev.phone, result.phone),
      party: mergeCnpjIntoParty(prev.party, result),
    }))
  }, [])

  const brazilian = usesBrazilianTaxIdField(formData.party.country)

  return (
    <form
      id="client-info-form"
      onSubmit={handleSubmit}
      className="flex flex-col"
    >
      <VariantSection
        variant={variant}
        disabled={isSaving}
        title={t`Identificação`}
        description={t`Dados que identificam o cliente em propostas, ordens e certificados.`}
      >
        <FieldGroup className="gap-5">
          <CustomerCountryFields
            party={formData.party}
            onChange={updateParty}
            disabled={isSaving}
          />
          <Field>
            <FieldLabel htmlFor="name">{t`Nome / Razão Social`}</FieldLabel>
            <Input
              id="name"
              name="name"
              autoComplete="organization"
              value={formData.name}
              onChange={(e) => {
                setText('name', e.target.value)
                setFormError(null)
              }}
              disabled={isSaving}
              placeholder={t`Ex.: Empresa Modelo Ltda.…`}
              aria-invalid={formError ? true : undefined}
            />
            {formError && <FieldError>{formError}</FieldError>}
          </Field>

          <Field>
            <FieldLabel htmlFor="tradeName">{t`Nome fantasia`}</FieldLabel>
            <Input
              id="tradeName"
              name="tradeName"
              autoComplete="off"
              value={formData.tradeName}
              onChange={(e) => setText('tradeName', e.target.value)}
              disabled={isSaving}
              placeholder={t`Ex.: ACME…`}
            />
            <FieldDescription>
              {t`Opcional. A razão social continua sendo o nome oficial em certificados e documentos.`}
            </FieldDescription>
          </Field>

          <RemovedFieldsNote
            party={formData.party}
            initialCountry={initial.form.party.country}
          />

          <CustomerIdentifierFields
            party={formData.party}
            onChange={updateParty}
            disabled={isSaving}
            error={identifiersError ?? undefined}
            onCnpjResolved={handleCnpjResolved}
          />
        </FieldGroup>
      </VariantSection>

      <VariantSection
        variant={variant}
        disabled={isSaving}
        title={t`Contato`}
        description={t`Canal principal para atendimento e acesso ao portal do cliente.`}
      >
        <div className="grid gap-5 sm:grid-cols-2">
          <Field>
            <FieldLabel htmlFor="email">{t`E-mail`}</FieldLabel>
            <Input
              id="email"
              name="email"
              type="email"
              autoComplete="email"
              value={formData.email}
              onChange={(e) => setText('email', e.target.value)}
              disabled={isSaving}
              placeholder={t`Ex.: contato@empresa.com…`}
              spellCheck={false}
            />
          </Field>

          <Field>
            <FieldLabel htmlFor="phone">{t`Telefone`}</FieldLabel>
            {brazilian ? (
              <MaskedInput
                id="phone"
                name="tel"
                type="tel"
                inputMode="tel"
                autoComplete="tel"
                maskOptions={brazilPhoneMask}
                value={formData.phone}
                onInput={(e) => setText('phone', e.currentTarget.value)}
                disabled={isSaving}
                placeholder={t`Ex.: (11) 99999-9999…`}
              />
            ) : (
              <Input
                id="phone"
                name="tel"
                type="tel"
                inputMode="tel"
                autoComplete="tel"
                value={formData.phone}
                onChange={(e) => setText('phone', e.target.value)}
                disabled={isSaving}
              />
            )}
          </Field>
          <Field className="sm:col-span-2">
            <FieldLabel htmlFor="certificateLanguage">
              {t`Idioma dos certificados`}
            </FieldLabel>
            <CertificateLanguageSelect
              id="certificateLanguage"
              aria-describedby="certificateLanguage-description"
              value={formData.certificateLanguage}
              onChange={(language) =>
                setFormData((prev) => ({
                  ...prev,
                  certificateLanguage: language,
                }))
              }
              inheritLabel={t`Padrão do laboratório`}
              disabled={isSaving}
            />
            <FieldDescription id="certificateLanguage-description">
              {t`Os certificados deste cliente são emitidos neste idioma. Sem escolha, vale o padrão do laboratório. Um certificado já emitido não muda de idioma.`}
            </FieldDescription>
          </Field>
        </div>
      </VariantSection>

      {showTaxFields ? (
        <VariantSection
          variant={variant}
          disabled={isSaving}
          title={t`Impostos`}
          description={
            showEInvoiceFields
              ? t`Decide o imposto padrão dos documentos de cobrança deste cliente e as referências da fatura eletrônica.`
              : t`Decide o imposto padrão dos documentos de cobrança deste cliente.`
          }
        >
          <CustomerTaxFields
            value={formData.tax}
            onChange={(tax) => setFormData((prev) => ({ ...prev, tax }))}
            disabled={isSaving}
            showEInvoice={showEInvoiceFields}
          />
        </VariantSection>
      ) : null}

      {showGroupField ? (
        <VariantSection
          variant={variant}
          disabled={isSaving}
          title={t`Grupo / Rede`}
          description={t`Vincule este cliente a um grupo para dar ao gestor da rede uma visão consolidada de todas as unidades no portal.`}
        >
          <Field>
            <FieldLabel htmlFor="customer-group">{t`Grupo`}</FieldLabel>
            <Select
              value={groupId === null ? NO_GROUP_VALUE : String(groupId)}
              onValueChange={(value) =>
                setGroupId(
                  !value || value === NO_GROUP_VALUE ? null : Number(value),
                )
              }
            >
              <SelectTrigger id="customer-group">
                <span
                  className={groupId === null ? 'text-muted-foreground' : ''}
                >
                  {groups.find((group) => group.id === groupId)?.name ??
                    t`Sem grupo`}
                </span>
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={NO_GROUP_VALUE}>{t`Sem grupo`}</SelectItem>
                {groups.map((group) => (
                  <SelectItem key={group.id} value={String(group.id)}>
                    {group.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <FieldDescription>
              {t`Apenas grupos deste laboratório podem ser selecionados.`}
            </FieldDescription>
          </Field>
        </VariantSection>
      ) : null}

      <VariantSection
        variant={variant}
        disabled={isSaving}
        title={t`Endereço`}
        description={
          brazilian
            ? t`CEP, logradouro e localização para coleta, entrega e emissão de documentos.`
            : addressSectionHint(formData.party.country)
        }
      >
        <CustomerAddressFields
          party={formData.party}
          onChange={updateParty}
          disabled={isSaving}
        />
      </VariantSection>

      <FormActions
        sticky={variant === 'page'}
        onCancel={onCancel}
        submitLabel={t`Salvar alterações`}
        pending={isSaving}
        submitDisabled={!isDirty}
        status={isDirty ? t`Alterações não salvas` : undefined}
      />
    </form>
  )
}
