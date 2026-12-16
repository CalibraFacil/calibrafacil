import { t } from '@lingui/core/macro'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useCallback, useState } from 'react'
import { toast } from '@calibra-facil/ui/toast-facade'
import { showFieldErrors } from '@calibra-facil/ui/field-errors'
import type { CreateCustomerInput } from '@calibra-facil/schemas'

import { calibraApi } from '@/utils/api'
import {
  DEFAULT_CUSTOMER_TAX,
  parseCustomerForm,
  type CustomerFormData,
  type CustomerFormField,
} from '@/features/customers/forms'
import { FormActions } from '@calibra-facil/ui/form-actions'
import { VariantSection } from '@/shared/variant-section'
import { Input } from '@calibra-facil/ui/input'
import { MaskedInput } from '@/components/ui/masked-input'
import {
  Field,
  FieldDescription,
  FieldError,
  FieldLabel,
} from '@calibra-facil/ui/field'
import { brazilPhoneMask } from '@/lib/input-masks'
import { keepOrFill, type CnpjLookupResult } from '@/lib/cnpj-lookup'
import { useLabCountry } from '@/hooks/use-lab-country'
import { addressSectionHint } from '@/shared/country/address-labels'
import { CertificateLanguageSelect } from '@/features/certificates/certificate-language'
import { customerKeys } from '@/features/customers/keys'
import {
  createCustomerPartyDraft,
  usesBrazilianTaxIdField,
  type CustomerPartyDraft,
} from '@/features/customers/party-model'
import {
  CustomerAddressFields,
  CustomerCountryFields,
  CustomerIdentifierFields,
  RemovedFieldsNote,
} from '@/features/customers/components/customer-party-fields'
import { mergeCnpjIntoParty } from '@/features/customers/cnpj-fill'

export type CreatedCustomer = Awaited<
  ReturnType<typeof calibraApi.customers.create>
>

export function getCustomerInvitationId(data: unknown): string | null {
  if (typeof data !== 'object' || data === null || !('invitationId' in data)) {
    return null
  }

  return typeof data.invitationId === 'string' ? data.invitationId : null
}

function initialFormData(labCountry: string | null): CustomerFormData {
  return {
    name: '',
    tradeName: '',
    email: '',
    phone: '',
    certificateLanguage: null,
    tax: DEFAULT_CUSTOMER_TAX,
    party: createCustomerPartyDraft(null, labCountry),
  }
}

export function CustomerCreateForm({
  onSaved,
  onCancel,
  variant = 'page',
}: {
  onSaved: (customer: CreatedCustomer) => void
  onCancel: () => void
  variant?: 'page' | 'sheet'
}) {
  const queryClient = useQueryClient()

  const { country: labCountry } = useLabCountry()
  const [formData, setFormData] = useState<CustomerFormData>(() =>
    initialFormData(labCountry),
  )
  const [initialCountry] = useState(() => formData.party.country)
  const [errors, setErrors] = useState<
    Partial<Record<CustomerFormField, string>>
  >({})

  const createMutation = useMutation({
    mutationFn: (data: CreateCustomerInput) =>
      calibraApi.customers.create({ body: data }),
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: customerKeys.all })
      onSaved(data)
    },
    onError: (error) => {
      toast.error(error.message)
    },
  })
  const isSaving = createMutation.isPending

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()

    const parsed = parseCustomerForm(formData)
    if (!parsed.success) {
      showFieldErrors(
        e.currentTarget,
        () =>
          setErrors(
            Object.fromEntries(
              parsed.fieldErrors.map((error) => [error.field, error.message]),
            ),
          ),
        parsed.message,
      )
      return
    }

    setErrors({})
    createMutation.mutate(parsed.data)
  }

  const updateField = (
    field: Exclude<keyof CustomerFormData, 'party' | 'tax'>,
    value: string,
  ) => {
    setFormData((prev) => ({ ...prev, [field]: value }))
    if (errors[field]) {
      setErrors((prev) => ({ ...prev, [field]: undefined }))
    }
  }

  const updateParty = useCallback(
    (update: (party: CustomerPartyDraft) => CustomerPartyDraft) => {
      setFormData((prev) => ({ ...prev, party: update(prev.party) }))
      setErrors((prev) => ({ ...prev, identifiers: undefined }))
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
      onSubmit={handleSubmit}
      className={
        variant === 'sheet' ? 'flex min-h-0 flex-col' : 'flex flex-col'
      }
    >
      <div className="flex flex-col">
        <VariantSection
          variant={variant}
          title={t`Dados do cliente`}
          description={t`Nome público e documento usados em ordens, instrumentos e certificados.`}
          disabled={isSaving}
        >
          <div className="flex flex-col gap-5">
            <CustomerCountryFields
              party={formData.party}
              onChange={updateParty}
              disabled={isSaving}
            />
            <div className="grid gap-5 sm:grid-cols-2">
              <Field>
                <FieldLabel htmlFor="name">
                  {t`Nome / Razão social *`}
                </FieldLabel>
                <Input
                  id="name"
                  name="name"
                  value={formData.name}
                  onChange={(e) => updateField('name', e.target.value)}
                  placeholder={t`Ex.: Empresa ACME…`}
                  disabled={isSaving}
                  autoComplete="organization"
                  aria-invalid={errors.name ? true : undefined}
                  aria-describedby={errors.name ? 'name-error' : undefined}
                />
                {errors.name && (
                  <FieldError id="name-error">{errors.name}</FieldError>
                )}
              </Field>

              <Field>
                <FieldLabel htmlFor="tradeName">{t`Nome fantasia`}</FieldLabel>
                <Input
                  id="tradeName"
                  name="tradeName"
                  value={formData.tradeName}
                  onChange={(e) => updateField('tradeName', e.target.value)}
                  placeholder={t`Ex.: ACME…`}
                  disabled={isSaving}
                  autoComplete="off"
                />
                <FieldDescription>
                  {t`Opcional. A razão social continua sendo o nome oficial em certificados e documentos.`}
                </FieldDescription>
              </Field>
            </div>
            <RemovedFieldsNote
              party={formData.party}
              initialCountry={initialCountry}
            />
            <CustomerIdentifierFields
              party={formData.party}
              onChange={updateParty}
              disabled={isSaving}
              error={errors.identifiers}
              onCnpjResolved={handleCnpjResolved}
            />
          </div>
        </VariantSection>
        <VariantSection
          variant={variant}
          title={t`Contato e portal`}
          description={t`Canal principal de atendimento e convite de acesso do cliente.`}
          disabled={isSaving}
        >
          <div className="grid gap-5 sm:grid-cols-2">
            <Field>
              <FieldLabel htmlFor="email">{t`Email`}</FieldLabel>
              <Input
                id="email"
                name="email"
                type="email"
                value={formData.email}
                onChange={(e) => updateField('email', e.target.value)}
                placeholder={t`Ex.: contato@empresa.com…`}
                disabled={isSaving}
                autoComplete="email"
                spellCheck={false}
                aria-invalid={errors.email ? true : undefined}
                aria-describedby={
                  errors.email ? 'email-error' : 'email-description'
                }
              />
              <FieldDescription id="email-description">
                {t`Enviaremos o convite do portal para este endereço.`}
              </FieldDescription>
              {errors.email && (
                <FieldError id="email-error">{errors.email}</FieldError>
              )}
            </Field>

            <Field>
              <FieldLabel htmlFor="phone">{t`Telefone`}</FieldLabel>
              {brazilian ? (
                <MaskedInput
                  id="phone"
                  name="phone"
                  type="tel"
                  inputMode="tel"
                  maskOptions={brazilPhoneMask}
                  value={formData.phone}
                  onInput={(e) => updateField('phone', e.currentTarget.value)}
                  placeholder={t`Ex.: (11) 99999-9999…`}
                  disabled={isSaving}
                  autoComplete="tel"
                />
              ) : (
                <Input
                  id="phone"
                  name="phone"
                  type="tel"
                  inputMode="tel"
                  value={formData.phone}
                  onChange={(e) => updateField('phone', e.target.value)}
                  disabled={isSaving}
                  autoComplete="tel"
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
        <VariantSection
          variant={variant}
          title={t`Endereço`}
          description={
            brazilian
              ? t`Opcional, mas útil para documentos comerciais e entregas.`
              : addressSectionHint(formData.party.country)
          }
          disabled={isSaving}
        >
          <CustomerAddressFields
            party={formData.party}
            onChange={updateParty}
            disabled={isSaving}
          />
        </VariantSection>
      </div>

      <CustomerCreateActions isSaving={isSaving} onCancel={onCancel} />
    </form>
  )
}

function CustomerCreateActions({
  isSaving,
  onCancel,
}: {
  isSaving: boolean
  onCancel: () => void
}) {
  return (
    <FormActions
      onCancel={onCancel}
      submitLabel={t`Criar cliente`}
      pending={isSaving}
      status={t`Com e-mail informado, o convite do portal é enviado automaticamente.`}
    />
  )
}
