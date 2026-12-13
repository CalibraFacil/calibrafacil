import { t } from '@lingui/core/macro'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useCallback, useState } from 'react'
import { toast } from '@calibra-facil/ui/toast-facade'
import type { CreateCustomerInput } from '@calibra-facil/schemas'

import { calibraApi } from '@/utils/api'
import {
  parseCustomerForm,
  type CustomerFormData,
  type CustomerFormField,
} from '@/features/customers/forms'
import { FormActions } from '@calibra-facil/ui/form-actions'
import { VariantSection } from '@/shared/variant-section'
import { Input } from '@calibra-facil/ui/input'
import { MaskedInput } from '@/components/ui/masked-input'
import { Spinner } from '@calibra-facil/ui/spinner'
import {
  Field,
  FieldDescription,
  FieldError,
  FieldLabel,
} from '@calibra-facil/ui/field'
import { brazilPhoneMask, cepMask, cpfCnpjMask } from '@/lib/input-masks'
import { EMPTY_ADDRESS_FORM } from '@calibra-facil/shared/address'
import { isValidCnpj, normalizeCnpj } from '@calibra-facil/shared/cnpj'
import {
  mergeViaCepAddress,
  type ViaCepAddress,
} from '@calibra-facil/shared/viacep'
import { useViaCepLookup } from '@/lib/viacep'
import {
  keepOrFill,
  useCnpjLookup,
  type CnpjLookupResult,
} from '@/lib/cnpj-lookup'
import { CertificateLanguageSelect } from '@/features/certificates/certificate-language'
import { customerKeys } from '@/features/customers/keys'

export type CreatedCustomer = Awaited<
  ReturnType<typeof calibraApi.customers.create>
>

export function getCustomerInvitationId(data: unknown): string | null {
  if (typeof data !== 'object' || data === null || !('invitationId' in data)) {
    return null
  }

  return typeof data.invitationId === 'string' ? data.invitationId : null
}

const initialFormData: CustomerFormData = {
  name: '',
  tradeName: '',
  taxId: '',
  email: '',
  phone: '',
  certificateLanguage: null,
  address: EMPTY_ADDRESS_FORM,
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

  const [formData, setFormData] = useState<CustomerFormData>(initialFormData)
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
      setErrors(
        Object.fromEntries(
          parsed.fieldErrors.map((error) => [error.field, error.message]),
        ),
      )
      toast.error(parsed.message)
      return
    }

    setErrors({})
    createMutation.mutate(parsed.data)
  }

  const updateField = <TKey extends keyof CustomerFormData>(
    field: TKey,
    value: CustomerFormData[TKey],
  ) => {
    setFormData((prev) => ({ ...prev, [field]: value }))
    if (errors[field]) {
      setErrors((prev) => ({ ...prev, [field]: undefined }))
    }
  }

  const updateAddressField = (
    field: keyof CustomerFormData['address'],
    value: string,
  ) => {
    setFormData((prev) => ({
      ...prev,
      address: { ...prev.address, [field]: value },
    }))
  }

  const handleViaCepResolved = useCallback((address: ViaCepAddress) => {
    setFormData((prev) => ({
      ...prev,
      address: mergeViaCepAddress(prev.address, address),
    }))
  }, [])

  const cepLookup = useViaCepLookup({
    cep: formData.address.cep,
    disabled: isSaving,
    onResolved: handleViaCepResolved,
  })

  const handleCnpjResolved = useCallback((result: CnpjLookupResult) => {
    setFormData((prev) => ({
      ...prev,
      name: keepOrFill(prev.name, result.name),
      tradeName: keepOrFill(prev.tradeName, result.tradeName),
      email: keepOrFill(prev.email, result.email),
      phone: keepOrFill(prev.phone, result.phone),
      address: {
        ...prev.address,
        cep: keepOrFill(prev.address.cep, result.address.cep),
        street: keepOrFill(prev.address.street, result.address.street),
        number: keepOrFill(prev.address.number, result.address.number),
        complement: keepOrFill(
          prev.address.complement,
          result.address.complement,
        ),
        neighbourhood: keepOrFill(
          prev.address.neighbourhood,
          result.address.neighbourhood,
        ),
        city: keepOrFill(prev.address.city, result.address.city),
        state: keepOrFill(prev.address.state, result.address.state),
      },
    }))
  }, [])

  const cnpjLookup = useCnpjLookup({
    cnpj: formData.taxId,
    disabled: isSaving,
    onResolved: handleCnpjResolved,
  })

  const invalidCnpjHint =
    normalizeCnpj(formData.taxId).length === 14 && !isValidCnpj(formData.taxId)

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
          <div className="grid gap-5 sm:grid-cols-2">
            <Field>
              <FieldLabel htmlFor="name">{t`Nome / Razão social *`}</FieldLabel>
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

            <Field>
              <FieldLabel htmlFor="taxId">CNPJ / CPF</FieldLabel>
              <MaskedInput
                id="taxId"
                name="taxId"
                maskOptions={cpfCnpjMask}
                value={formData.taxId}
                onInput={(e) => {
                  const nextTaxId = e.currentTarget.value
                  updateField('taxId', nextTaxId)
                  cnpjLookup.lookupCnpj(nextTaxId)
                }}
                placeholder={t`Ex.: 00.000.000/0000-00…`}
                disabled={isSaving}
                className="font-mono"
                autoComplete="off"
                spellCheck={false}
                aria-describedby={
                  cnpjLookup.message ? 'taxId-lookup-description' : undefined
                }
              />
              {invalidCnpjHint && (
                <FieldDescription className="text-warning-foreground">
                  {t`CNPJ inválido — verifique os dígitos. Você ainda pode salvar.`}
                </FieldDescription>
              )}
              {cnpjLookup.message && (
                <FieldDescription
                  id="taxId-lookup-description"
                  aria-live="polite"
                  className={
                    cnpjLookup.status === 'not-found' ||
                    cnpjLookup.status === 'error'
                      ? 'text-warning-foreground'
                      : undefined
                  }
                >
                  {cnpjLookup.isLoading && (
                    <Spinner className="mr-1.5 inline size-3" />
                  )}
                  {cnpjLookup.message}
                </FieldDescription>
              )}
            </Field>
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
                  updateField('certificateLanguage', language)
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
          description={t`Opcional, mas útil para documentos comerciais e entregas.`}
          disabled={isSaving}
        >
          <div className="grid gap-5 sm:grid-cols-2">
            <Field>
              <FieldLabel htmlFor="cep">CEP</FieldLabel>
              <MaskedInput
                id="cep"
                name="postalCode"
                maskOptions={cepMask}
                value={formData.address.cep}
                onInput={(e) => {
                  const nextCep = e.currentTarget.value
                  updateAddressField('cep', nextCep)
                  cepLookup.lookupCep(nextCep)
                }}
                placeholder={t`Ex.: 00000-000…`}
                disabled={isSaving}
                autoComplete="postal-code"
                spellCheck={false}
                aria-describedby={
                  cepLookup.message ? 'cep-lookup-description' : undefined
                }
              />
              {cepLookup.message && (
                <FieldDescription
                  id="cep-lookup-description"
                  aria-live="polite"
                  className={
                    cepLookup.status === 'not-found' ||
                    cepLookup.status === 'error'
                      ? 'text-destructive'
                      : undefined
                  }
                >
                  {cepLookup.isLoading && (
                    <Spinner className="mr-1.5 inline size-3" />
                  )}
                  {cepLookup.message}
                </FieldDescription>
              )}
            </Field>

            <Field>
              <FieldLabel htmlFor="number">{t`Número`}</FieldLabel>
              <Input
                id="number"
                name="addressNumber"
                value={formData.address.number}
                onChange={(e) => updateAddressField('number', e.target.value)}
                placeholder={t`Ex.: 123…`}
                disabled={isSaving}
                autoComplete="address-line2"
              />
            </Field>

            <Field className="md:col-span-2">
              <FieldLabel htmlFor="street">{t`Rua`}</FieldLabel>
              <Input
                id="street"
                name="street"
                value={formData.address.street}
                onChange={(e) => updateAddressField('street', e.target.value)}
                placeholder={t`Ex.: Rua das Flores…`}
                disabled={isSaving}
                autoComplete="address-line1"
              />
            </Field>

            <Field>
              <FieldLabel htmlFor="complement">{t`Complemento`}</FieldLabel>
              <Input
                id="complement"
                name="addressComplement"
                value={formData.address.complement}
                onChange={(e) =>
                  updateAddressField('complement', e.target.value)
                }
                placeholder={t`Ex.: Sala 4, bloco B…`}
                disabled={isSaving}
                autoComplete="address-line2"
              />
            </Field>

            <Field>
              <FieldLabel htmlFor="neighbourhood">{t`Bairro`}</FieldLabel>
              <Input
                id="neighbourhood"
                name="neighbourhood"
                value={formData.address.neighbourhood}
                onChange={(e) =>
                  updateAddressField('neighbourhood', e.target.value)
                }
                placeholder={t`Ex.: Centro…`}
                disabled={isSaving}
                autoComplete="address-level3"
              />
            </Field>

            <Field>
              <FieldLabel htmlFor="city">{t`Cidade`}</FieldLabel>
              <Input
                id="city"
                name="city"
                value={formData.address.city}
                onChange={(e) => updateAddressField('city', e.target.value)}
                placeholder={t`Ex.: São Paulo…`}
                disabled={isSaving}
                autoComplete="address-level2"
              />
            </Field>

            <Field>
              <FieldLabel htmlFor="state">{t`Estado`}</FieldLabel>
              <Input
                id="state"
                name="state"
                value={formData.address.state}
                onChange={(e) =>
                  updateAddressField('state', e.target.value.toUpperCase())
                }
                placeholder={t`Ex.: SP…`}
                disabled={isSaving}
                autoComplete="address-level1"
                spellCheck={false}
                maxLength={2}
              />
            </Field>
          </div>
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
