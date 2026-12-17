import { assetTypeLabel } from '@calibra-facil/shared/asset-type-catalog'
import { Link, useNavigate } from '@tanstack/react-router'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useMemo, useState } from 'react'
import { toast } from '@calibra-facil/ui/toast-facade'
import { showFieldErrors } from '@calibra-facil/ui/field-errors'
import { InfoIcon } from 'lucide-react'
import { t } from '@lingui/core/macro'
import { currencySymbol, formatNumber } from '@calibra-facil/shared/format'
import { useLabCurrency } from '@/hooks/use-lab-currency'
import type { CreateServiceInput } from '@calibra-facil/schemas'

import { calibraApi } from '@/utils/api'
import {
  usePublishedMethodsData,
  useServiceAssetTypesData,
} from '@/features/services/queries'
import {
  parseServiceForm,
  type ServiceFormData,
  type ServiceFormField,
} from '@/features/services/forms'
import { Input } from '@calibra-facil/ui/input'
import {
  InputGroup,
  InputGroupAddon,
  InputGroupInput,
  InputGroupText,
} from '@calibra-facil/ui/input-group'
import { Textarea } from '@calibra-facil/ui/textarea'
import { Switch } from '@calibra-facil/ui/switch'
import {
  Field,
  FieldDescription,
  FieldError,
  FieldLabel,
} from '@calibra-facil/ui/field'
import { FormActions } from '@calibra-facil/ui/form-actions'
import { FormRow, FormSection } from '@calibra-facil/ui/form-section'
import { PageContainer } from '@calibra-facil/ui/page-container'
import { PageHeader } from '@calibra-facil/ui/page-header'
import {
  Combobox,
  ComboboxContent,
  ComboboxEmpty,
  ComboboxInput,
  ComboboxItem,
  ComboboxList,
} from '@calibra-facil/ui/combobox'
import { serviceKeys } from '@/features/services/keys'

const initialFormData: ServiceFormData = {
  name: '',
  description: '',
  methodId: null,
  assetTypeId: null,
  price: '',
  tat: '',
  isActive: true,
}

export function NewServicePage() {
  const labCurrency = useLabCurrency()
  const navigate = useNavigate()
  const queryClient = useQueryClient()

  const [formData, setFormData] = useState<ServiceFormData>(initialFormData)
  const [errors, setErrors] = useState<
    Partial<Record<ServiceFormField, string>>
  >({})
  const [isAssetTypeLocked, setIsAssetTypeLocked] = useState(false)

  const { data: methodsData, isLoading: methodsLoading } =
    usePublishedMethodsData()
  const { data: assetTypesData, isLoading: assetTypesLoading } =
    useServiceAssetTypesData()

  const selectedMethod = useMemo(() => {
    if (!formData.methodId || !methodsData?.data) return null
    return methodsData.data.find((m) => m.id === formData.methodId) ?? null
  }, [formData.methodId, methodsData])

  const selectedAssetType = useMemo(() => {
    if (!formData.assetTypeId || !assetTypesData?.data) return null
    return (
      assetTypesData.data.find((at) => at.id === formData.assetTypeId) ?? null
    )
  }, [formData.assetTypeId, assetTypesData])

  const selectedMethodName = selectedMethod?.name || ''
  const selectedAssetTypeName = selectedAssetType?.name || ''

  const createMutation = useMutation({
    mutationFn: (data: CreateServiceInput) =>
      calibraApi.services.create({ body: data }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: serviceKeys.all })
      toast.success(t`Serviço criado com sucesso!`)
      navigate({ to: '/dashboard/services' })
    },
    onError: (error) => {
      toast.error(error.message)
    },
  })
  const isSaving = createMutation.isPending

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()

    const parsed = parseServiceForm(formData, labCurrency)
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

  const updateField = <TKey extends keyof ServiceFormData>(
    field: TKey,
    value: ServiceFormData[TKey],
  ) => {
    setFormData((prev) => ({ ...prev, [field]: value }))
    if (errors[field]) {
      setErrors((prev) => ({ ...prev, [field]: undefined }))
    }
  }

  const updateMethodId = (methodId: number | null) => {
    const method = methodsData?.data?.find((m) => m.id === methodId)
    setIsAssetTypeLocked(!!method?.assetTypeId)
    setFormData((prev) => ({
      ...prev,
      methodId,
      assetTypeId: method?.assetTypeId ?? prev.assetTypeId,
    }))
    if (errors.methodId || errors.assetTypeId) {
      setErrors((prev) => ({
        ...prev,
        methodId: undefined,
        assetTypeId: undefined,
      }))
    }
  }

  return (
    <PageContainer>
      <PageHeader
        back={{
          label: t`Catálogo de serviços`,
          render: <Link to="/dashboard/services" />,
        }}
        title={t`Novo serviço`}
        description={t`Cadastre um item do catálogo, vincule a um método publicado e defina as condições usadas em ordens de serviço.`}
      />

      <form onSubmit={handleSubmit} className="flex flex-col">
        <ServiceFormFields
          formData={formData}
          errors={errors}
          disabled={isSaving}
          methods={methodsData?.data ?? []}
          assetTypes={assetTypesData?.data ?? []}
          methodsLoading={methodsLoading}
          assetTypesLoading={assetTypesLoading}
          isAssetTypeLocked={isAssetTypeLocked}
          currency={labCurrency}
          selectedMethodName={selectedMethodName}
          selectedAssetTypeName={selectedAssetTypeName}
          updateField={updateField}
          updateMethodId={updateMethodId}
        />

        <FormActions
          onCancel={() => navigate({ to: '/dashboard/services' })}
          submitLabel={t`Criar serviço`}
          pending={isSaving}
          status={t`Serviços ativos ficam disponíveis para orçamentos e ordens.`}
        />
      </form>
    </PageContainer>
  )
}

export function ServiceFormFields({
  formData,
  errors,
  disabled,
  methods,
  assetTypes,
  methodsLoading,
  assetTypesLoading,
  isAssetTypeLocked,
  selectedMethodName,
  selectedAssetTypeName,
  updateField,
  updateMethodId,
  currency,
}: {
  currency: string
  formData: ServiceFormData
  errors: Partial<Record<ServiceFormField, string>>
  disabled: boolean
  methods: Array<{
    id: number
    name: string
    assetTypeName: string | null
    assetTypeSlug?: string | null
  }>
  assetTypes: Array<{ id: number; name: string; slug: string }>
  methodsLoading: boolean
  assetTypesLoading: boolean
  isAssetTypeLocked: boolean
  selectedMethodName: string
  selectedAssetTypeName: string
  updateField: <TKey extends keyof ServiceFormData>(
    field: TKey,
    value: ServiceFormData[TKey],
  ) => void
  updateMethodId: (methodId: number | null) => void
}) {
  return (
    <>
      <FormSection
        title={t`Identificação`}
        description={t`Como o serviço aparece no catálogo, nos orçamentos e nas ordens de serviço.`}
        disabled={disabled}
      >
        <Field label={t`Nome do serviço *`} error={errors.name}>
          <Input
            id="name"
            name="name"
            value={formData.name}
            onChange={(e) => updateField('name', e.target.value)}
            placeholder={t`Ex.: Calibração de balança digital 0-220 g`}
            autoComplete="off"
          />
        </Field>

        <Field label={t`Descrição`}>
          <Textarea
            id="description"
            name="description"
            value={formData.description}
            onChange={(e) => updateField('description', e.target.value)}
            placeholder={t`Escopo, observações comerciais ou condições técnicas…`}
            rows={3}
          />
        </Field>
      </FormSection>

      <FormSection
        title={t`Método e instrumento`}
        description={t`O método publicado define o cálculo e o certificado; o tipo de instrumento filtra o serviço ao abrir uma ordem.`}
        disabled={disabled}
      >
        <FormRow>
          <Field>
            <FieldLabel htmlFor="method">{t`Método de calibração`}</FieldLabel>
            <Combobox
              value={formData.methodId ? String(formData.methodId) : ''}
              onValueChange={(value) =>
                updateMethodId(value ? Number(value) : null)
              }
              disabled={disabled}
            >
              <ComboboxInput
                id="method"
                name="methodId"
                placeholder={t`Selecionar método…`}
                value={selectedMethodName}
                autoComplete="off"
                showClear={Boolean(formData.methodId)}
              />
              <ComboboxContent>
                <ComboboxEmpty>
                  {methodsLoading
                    ? t`Carregando…`
                    : t`Nenhum método publicado encontrado`}
                </ComboboxEmpty>
                <ComboboxList>
                  {methods.map((method) => (
                    <ComboboxItem key={method.id} value={String(method.id)}>
                      <div className="flex min-w-0 flex-col">
                        <span className="truncate">{method.name}</span>
                        {method.assetTypeName && (
                          <span className="truncate text-xs text-muted-foreground">
                            {assetTypeLabel(
                              method.assetTypeSlug,
                              method.assetTypeName,
                            )}
                          </span>
                        )}
                      </div>
                    </ComboboxItem>
                  ))}
                </ComboboxList>
              </ComboboxContent>
            </Combobox>
            <FieldDescription>
              {t`Apenas métodos publicados são exibidos.`}
            </FieldDescription>
          </Field>

          <Field>
            <FieldLabel htmlFor="assetType">
              {t`Tipo de instrumento`}
              {isAssetTypeLocked && (
                <span className="ml-2 text-xs font-normal text-muted-foreground">
                  {t`definido pelo método`}
                </span>
              )}
            </FieldLabel>
            <Combobox
              value={formData.assetTypeId ? String(formData.assetTypeId) : ''}
              onValueChange={(value) =>
                updateField('assetTypeId', value ? Number(value) : null)
              }
              disabled={disabled || isAssetTypeLocked}
            >
              <ComboboxInput
                id="assetType"
                name="assetTypeId"
                placeholder={t`Selecionar tipo…`}
                value={selectedAssetTypeName}
                autoComplete="off"
                disabled={isAssetTypeLocked}
                showClear={Boolean(formData.assetTypeId)}
              />
              <ComboboxContent>
                <ComboboxEmpty>
                  {assetTypesLoading
                    ? t`Carregando…`
                    : t`Nenhum tipo encontrado`}
                </ComboboxEmpty>
                <ComboboxList>
                  {assetTypes.map((assetType) => (
                    <ComboboxItem
                      key={assetType.id}
                      value={String(assetType.id)}
                    >
                      {assetTypeLabel(assetType.slug, assetType.name)}
                    </ComboboxItem>
                  ))}
                </ComboboxList>
              </ComboboxContent>
            </Combobox>
            {isAssetTypeLocked ? (
              <p className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
                <InfoIcon className="size-3" />
                {t`Acompanha o método selecionado.`}
              </p>
            ) : (
              <FieldDescription>
                {t`Filtra serviços ao criar uma ordem de serviço.`}
              </FieldDescription>
            )}
          </Field>
        </FormRow>
      </FormSection>

      <FormSection
        title={t`Condições comerciais`}
        description={t`Valores de referência usados ao montar orçamentos e ordens de serviço.`}
        disabled={disabled}
      >
        <FormRow>
          <Field>
            <FieldLabel htmlFor="price">{t`Preço`}</FieldLabel>
            <InputGroup>
              <InputGroupAddon>
                <InputGroupText>{currencySymbol(currency)}</InputGroupText>
              </InputGroupAddon>
              <InputGroupInput
                id="price"
                name="price"
                type="text"
                inputMode="decimal"
                value={formData.price}
                onChange={(e) => updateField('price', e.target.value)}
                placeholder={formatNumber(150, {
                  decimals: 2,
                  grouping: false,
                })}
                className="tabular-nums"
                aria-invalid={errors.price ? true : undefined}
                aria-describedby={
                  errors.price ? 'price-error' : 'price-description'
                }
              />
            </InputGroup>
            <FieldDescription id="price-description">
              {t`Em branco = "Sob consulta".`}
            </FieldDescription>
            {errors.price && (
              <FieldError id="price-error">{errors.price}</FieldError>
            )}
          </Field>

          <Field>
            <FieldLabel htmlFor="tat">
              {t({ message: 'Prazo', context: 'service turnaround' })}
            </FieldLabel>
            <InputGroup>
              <InputGroupInput
                id="tat"
                name="tat"
                type="number"
                min="1"
                value={formData.tat}
                onChange={(e) => updateField('tat', e.target.value)}
                placeholder="5"
                className="tabular-nums"
                aria-invalid={errors.tat ? true : undefined}
                aria-describedby={errors.tat ? 'tat-error' : 'tat-description'}
              />
              <InputGroupAddon align="inline-end">
                <InputGroupText>{t`dias`}</InputGroupText>
              </InputGroupAddon>
            </InputGroup>
            <FieldDescription id="tat-description">
              {t`Tempo de execução estimado.`}
            </FieldDescription>
            {errors.tat && <FieldError id="tat-error">{errors.tat}</FieldError>}
          </Field>
        </FormRow>
      </FormSection>

      <FormSection
        title={t`Disponibilidade`}
        description={t`Controla se o serviço pode ser escolhido em novos orçamentos e ordens.`}
        disabled={disabled}
      >
        <div className="flex items-center justify-between gap-4 rounded-lg border p-3.5">
          <div className="min-w-0 space-y-0.5">
            <FieldLabel htmlFor="isActive" className="text-sm">
              {t`Serviço ativo`}
            </FieldLabel>
            <p className="text-xs text-muted-foreground">
              {t`Serviços inativos ficam fora do catálogo para novos itens.`}
            </p>
          </div>
          <Switch
            id="isActive"
            checked={formData.isActive}
            onCheckedChange={(checked) => updateField('isActive', checked)}
          />
        </div>
      </FormSection>
    </>
  )
}
