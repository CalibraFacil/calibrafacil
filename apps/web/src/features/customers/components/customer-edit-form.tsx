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
import { Spinner } from '@calibra-facil/ui/spinner'
import { brazilPhoneMask, cepMask, cpfCnpjMask } from '@/lib/input-masks'
import type { Address } from '@calibra-facil/shared/address'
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
import { formValuesEqual } from '@/shared/forms/form-equality'
import { VariantSection } from '@/shared/variant-section'
import type { CertificateLanguage } from '@calibra-facil/shared/certificate-language'
import { CertificateLanguageSelect } from '@/features/certificates/certificate-language'
import { customerKeys } from '@/features/customers/keys'
import { customerGroupKeys } from '@/features/customer-groups/keys'

const NO_GROUP_VALUE = 'none'

export type CustomerGroupOption = { id: number; name: string }

export type UpdatedCustomer = CustomerRecord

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

  const [name, setName] = useState(customer.name || '')
  const [tradeName, setTradeName] = useState(customer.tradeName || '')
  const [taxId, setTaxId] = useState(customer.taxId || '')
  const [email, setEmail] = useState(customer.email || '')
  const [phone, setPhone] = useState(customer.phone || '')
  const [address, setAddress] = useState<Address>(customer.address || {})
  const [certificateLanguage, setCertificateLanguage] =
    useState<CertificateLanguage | null>(customer.certificateLanguage ?? null)
  const [groupId, setGroupId] = useState<number | null>(
    customer.group?.id ?? customer.groupId ?? null,
  )
  const [formError, setFormError] = useState<string | null>(null)
  const [initial] = useState(() => ({
    name: customer.name || '',
    tradeName: customer.tradeName || '',
    taxId: customer.taxId || '',
    email: customer.email || '',
    phone: customer.phone || '',
    address: customer.address || {},
    certificateLanguage: customer.certificateLanguage ?? null,
    groupId: customer.group?.id ?? customer.groupId ?? null,
  }))
  const isDirty = !formValuesEqual(initial, {
    name,
    tradeName,
    taxId,
    email,
    phone,
    address,
    certificateLanguage,
    groupId,
  })

  const updateMutation = useMutation({
    mutationFn: async (data: {
      name?: string
      tradeName?: string
      taxId?: string
      email?: string
      phone?: string
      address?: Address
      certificateLanguage?: CertificateLanguage | null
      groupId?: number | null
    }) => {
      return calibraApi.customers.update({
        params: { id: customerId },
        body: data,
      })
    },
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

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    setFormError(null)

    if (!name.trim()) {
      setFormError(t`Informe o nome ou razão social do cliente.`)
      return
    }

    const hasAddressData = Object.values(address).some(
      (v) => typeof v === 'string' && v.trim() !== '',
    )

    updateMutation.mutate({
      name: name.trim(),
      tradeName: tradeName.trim() || undefined,
      taxId: taxId.trim() || undefined,
      email: email.trim() || undefined,
      phone: phone.trim() || undefined,
      address: hasAddressData ? address : undefined,
      certificateLanguage,
      ...(showGroupField ? { groupId } : {}),
    })
  }

  const updateAddress = (field: keyof Address, value: string) => {
    setAddress((prev) => ({ ...prev, [field]: value }))
  }

  const handleViaCepResolved = useCallback((lookupAddress: ViaCepAddress) => {
    setAddress((prev) => mergeViaCepAddress(prev, lookupAddress))
  }, [])

  const cepLookup = useViaCepLookup({
    cep: address.cep || '',
    disabled: updateMutation.isPending,
    onResolved: handleViaCepResolved,
  })

  const isSaving = updateMutation.isPending

  const handleCnpjResolved = useCallback((result: CnpjLookupResult) => {
    setName((prev) => keepOrFill(prev, result.name))
    setTradeName((prev) => keepOrFill(prev, result.tradeName))
    setEmail((prev) => keepOrFill(prev, result.email))
    setPhone((prev) => keepOrFill(prev, result.phone))
    setAddress((prev) => ({
      ...prev,
      cep: keepOrFill(prev.cep || '', result.address.cep),
      street: keepOrFill(prev.street || '', result.address.street),
      number: keepOrFill(prev.number || '', result.address.number),
      complement: keepOrFill(prev.complement || '', result.address.complement),
      neighbourhood: keepOrFill(
        prev.neighbourhood || '',
        result.address.neighbourhood,
      ),
      city: keepOrFill(prev.city || '', result.address.city),
      state: keepOrFill(prev.state || '', result.address.state),
    }))
  }, [])

  const cnpjLookup = useCnpjLookup({
    cnpj: taxId,
    disabled: isSaving,
    onResolved: handleCnpjResolved,
  })

  const invalidCnpjHint =
    normalizeCnpj(taxId).length === 14 && !isValidCnpj(taxId)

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
          <Field>
            <FieldLabel htmlFor="name">{t`Nome / Razão Social`}</FieldLabel>
            <Input
              id="name"
              name="name"
              autoComplete="organization"
              value={name}
              onChange={(e) => {
                setName(e.target.value)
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
              value={tradeName}
              onChange={(e) => setTradeName(e.target.value)}
              disabled={isSaving}
              placeholder={t`Ex.: ACME…`}
            />
            <FieldDescription>
              {t`Opcional. A razão social continua sendo o nome oficial em certificados e documentos.`}
            </FieldDescription>
          </Field>

          <Field>
            <FieldLabel htmlFor="taxId">CNPJ / CPF</FieldLabel>
            <MaskedInput
              id="taxId"
              name="tax-id"
              autoComplete="off"
              maskOptions={cpfCnpjMask}
              value={taxId}
              onInput={(e) => {
                const nextTaxId = e.currentTarget.value
                setTaxId(nextTaxId)
                cnpjLookup.lookupCnpj(nextTaxId)
              }}
              disabled={isSaving}
              placeholder={t`Ex.: 00.000.000/0000-00…`}
              spellCheck={false}
              aria-describedby={
                cnpjLookup.message
                  ? 'client-info-taxId-lookup-description'
                  : undefined
              }
            />
            {invalidCnpjHint ? (
              <FieldDescription className="text-warning-foreground">
                {t`CNPJ inválido — verifique os dígitos. Você ainda pode salvar.`}
              </FieldDescription>
            ) : cnpjLookup.message ? (
              <FieldDescription
                id="client-info-taxId-lookup-description"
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
            ) : (
              <FieldDescription>
                {t`Documento de identificação fiscal.`}
              </FieldDescription>
            )}
          </Field>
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
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              disabled={isSaving}
              placeholder={t`Ex.: contato@empresa.com…`}
              spellCheck={false}
            />
          </Field>

          <Field>
            <FieldLabel htmlFor="phone">{t`Telefone`}</FieldLabel>
            <MaskedInput
              id="phone"
              name="tel"
              type="tel"
              inputMode="tel"
              autoComplete="tel"
              maskOptions={brazilPhoneMask}
              value={phone}
              onInput={(e) => setPhone(e.currentTarget.value)}
              disabled={isSaving}
              placeholder={t`Ex.: (11) 99999-9999…`}
            />
          </Field>
          <Field className="sm:col-span-2">
            <FieldLabel htmlFor="certificateLanguage">
              {t`Idioma dos certificados`}
            </FieldLabel>
            <CertificateLanguageSelect
              id="certificateLanguage"
              aria-describedby="certificateLanguage-description"
              value={certificateLanguage}
              onChange={setCertificateLanguage}
              inheritLabel={t`Padrão do laboratório`}
              disabled={isSaving}
            />
            <FieldDescription id="certificateLanguage-description">
              {t`Os certificados deste cliente são emitidos neste idioma. Sem escolha, vale o padrão do laboratório. Um certificado já emitido não muda de idioma.`}
            </FieldDescription>
          </Field>
        </div>
      </VariantSection>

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
        description={t`CEP, logradouro e localização para coleta, entrega e emissão de documentos.`}
      >
        <div className="space-y-5">
          <div className="grid gap-5 sm:grid-cols-[minmax(0,1fr)_8rem_minmax(0,1fr)]">
            <Field>
              <FieldLabel htmlFor="cep">CEP</FieldLabel>
              <MaskedInput
                id="cep"
                name="postal-code"
                autoComplete="postal-code"
                inputMode="numeric"
                maskOptions={cepMask}
                value={address.cep || ''}
                onInput={(e) => {
                  const nextCep = e.currentTarget.value
                  updateAddress('cep', nextCep)
                  cepLookup.lookupCep(nextCep)
                }}
                disabled={isSaving}
                placeholder={t`Ex.: 00000-000…`}
                aria-describedby={
                  cepLookup.message
                    ? 'client-info-cep-lookup-description'
                    : undefined
                }
              />
              {cepLookup.message && (
                <FieldDescription
                  id="client-info-cep-lookup-description"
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
                name="address-line2"
                autoComplete="address-line2"
                value={address.number || ''}
                onChange={(e) => updateAddress('number', e.target.value)}
                disabled={isSaving}
                placeholder={t`Ex.: 123…`}
              />
            </Field>

            <Field>
              <FieldLabel htmlFor="complement">{t`Complemento`}</FieldLabel>
              <Input
                id="complement"
                name="address-complement"
                autoComplete="off"
                value={address.complement || ''}
                onChange={(e) => updateAddress('complement', e.target.value)}
                disabled={isSaving}
                placeholder={t`Ex.: Sala 4, bloco B…`}
              />
            </Field>
          </div>

          <Field>
            <FieldLabel htmlFor="street">{t`Rua`}</FieldLabel>
            <Input
              id="street"
              name="street-address"
              autoComplete="street-address"
              value={address.street || ''}
              onChange={(e) => updateAddress('street', e.target.value)}
              disabled={isSaving}
              placeholder={t`Ex.: Rua das Calibrações…`}
            />
          </Field>

          <div className="grid gap-5 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_6rem]">
            <Field>
              <FieldLabel htmlFor="neighbourhood">{t`Bairro`}</FieldLabel>
              <Input
                id="neighbourhood"
                name="address-level3"
                autoComplete="address-level3"
                value={address.neighbourhood || ''}
                onChange={(e) => updateAddress('neighbourhood', e.target.value)}
                disabled={isSaving}
                placeholder={t`Ex.: Centro…`}
              />
            </Field>

            <Field>
              <FieldLabel htmlFor="city">{t`Cidade`}</FieldLabel>
              <Input
                id="city"
                name="address-level2"
                autoComplete="address-level2"
                value={address.city || ''}
                onChange={(e) => updateAddress('city', e.target.value)}
                disabled={isSaving}
                placeholder={t`Ex.: São Paulo…`}
              />
            </Field>

            <Field>
              <FieldLabel htmlFor="state">{t`Estado`}</FieldLabel>
              <Input
                id="state"
                name="address-level1"
                autoComplete="address-level1"
                value={address.state || ''}
                onChange={(e) =>
                  updateAddress('state', e.target.value.toUpperCase())
                }
                disabled={isSaving}
                placeholder={t`Ex.: SP…`}
                maxLength={2}
              />
            </Field>
          </div>
        </div>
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
