import { Link, useNavigate } from '@tanstack/react-router'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { t } from '@lingui/core/macro'
import { currencySymbol, formatNumber } from '@calibra-facil/shared/format'
import { toast } from '@calibra-facil/ui/toast-facade'
import type { CreateMaterialInput } from '@calibra-facil/schemas'

import { calibraApi } from '@/utils/api'
import {
  parseMaterialForm,
  type MaterialFormData,
  type MaterialFormField,
} from '@/features/materials/forms'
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
import { materialKeys } from '@/features/materials/keys'
import { useLabCurrency } from '@/hooks/use-lab-currency'

const initialFormData: MaterialFormData = {
  name: '',
  description: '',
  sku: '',
  unit: '',
  unitCostCents: '',
  unitPriceCents: '',
  controlsStock: false,
  isActive: true,
}

export function NewMaterialPage() {
  const labCurrency = useLabCurrency()
  const navigate = useNavigate()
  const queryClient = useQueryClient()

  const [formData, setFormData] = useState<MaterialFormData>(initialFormData)
  const [errors, setErrors] = useState<
    Partial<Record<MaterialFormField, string>>
  >({})

  const createMutation = useMutation({
    mutationFn: (data: CreateMaterialInput) =>
      calibraApi.materials.create({ body: data }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: materialKeys.all })
      toast.success(t`Material criado com sucesso!`)
      navigate({ to: '/dashboard/materials' })
    },
    onError: (error) => {
      toast.error(error.message)
    },
  })
  const isSaving = createMutation.isPending

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()

    const parsed = parseMaterialForm(formData)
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

  const updateField = <TKey extends keyof MaterialFormData>(
    field: TKey,
    value: MaterialFormData[TKey],
  ) => {
    setFormData((prev) => ({ ...prev, [field]: value }))
    if (errors[field]) {
      setErrors((prev) => ({ ...prev, [field]: undefined }))
    }
  }

  return (
    <PageContainer>
      <PageHeader
        back={{
          label: t`Peças e materiais`,
          render: <Link to="/dashboard/materials" />,
        }}
        title={t`Novo material`}
        description={t`Cadastre uma peça ou material do catálogo para uso em ordens de serviço.`}
      />

      <form onSubmit={handleSubmit} className="flex flex-col">
        <MaterialFormFields
          formData={formData}
          errors={errors}
          disabled={isSaving}
          updateField={updateField}
          currency={labCurrency}
        />

        <FormActions
          onCancel={() => navigate({ to: '/dashboard/materials' })}
          submitLabel={t`Criar material`}
          pending={isSaving}
          status={t`Materiais ativos ficam disponíveis em ordens de serviço.`}
        />
      </form>
    </PageContainer>
  )
}

/**
 * The material form body — shared field layout used by both new and edit pages
 * so the two stay visually and structurally identical.
 */
export function MaterialFormFields({
  formData,
  errors,
  disabled,
  updateField,
  currency,
}: {
  formData: MaterialFormData
  errors: Partial<Record<MaterialFormField, string>>
  disabled: boolean
  /**
   * ISO 4217 code of the cost and price: the material's own when editing, the
   * laboratory's when creating one. BRL when absent.
   */
  currency?: string
  updateField: <TKey extends keyof MaterialFormData>(
    field: TKey,
    value: MaterialFormData[TKey],
  ) => void
}) {
  const symbol = currencySymbol(currency)
  return (
    <>
      <FormSection
        title={t`Identificação`}
        description={t`Como a peça aparece no catálogo e nos itens das ordens de serviço.`}
        disabled={disabled}
      >
        <Field label={t`Nome do material *`} error={errors.name}>
          <Input
            id="name"
            name="name"
            value={formData.name}
            onChange={(e) => updateField('name', e.target.value)}
            placeholder={t`Ex.: Célula de carga 500 kg`}
            autoComplete="off"
          />
        </Field>

        <Field label={t`Descrição`}>
          <Textarea
            id="description"
            name="description"
            value={formData.description}
            onChange={(e) => updateField('description', e.target.value)}
            placeholder={t`Observações técnicas ou comerciais…`}
            rows={3}
          />
        </Field>

        <FormRow>
          <Field label={t`Código (SKU)`} error={errors.sku}>
            <Input
              id="sku"
              name="sku"
              value={formData.sku}
              onChange={(e) => updateField('sku', e.target.value)}
              placeholder={t`Ex.: SC-500`}
              autoComplete="off"
              className="font-mono"
            />
          </Field>

          <Field label={t`Unidade`} description={t`Em branco = "un".`}>
            <Input
              id="unit"
              name="unit"
              value={formData.unit}
              onChange={(e) => updateField('unit', e.target.value)}
              placeholder={t`un`}
              autoComplete="off"
            />
          </Field>
        </FormRow>
      </FormSection>

      <FormSection
        title={t`Condições comerciais`}
        description={t`Custo de aquisição e preço de venda por unidade.`}
        disabled={disabled}
      >
        <FormRow>
          <Field>
            <FieldLabel htmlFor="unitCostCents">{t`Custo`}</FieldLabel>
            <InputGroup>
              <InputGroupAddon>
                <InputGroupText>{symbol}</InputGroupText>
              </InputGroupAddon>
              <InputGroupInput
                id="unitCostCents"
                name="unitCostCents"
                type="text"
                inputMode="decimal"
                value={formData.unitCostCents}
                onChange={(e) => updateField('unitCostCents', e.target.value)}
                placeholder={formatNumber(120.5, {
                  decimals: 2,
                  grouping: false,
                })}
                className="tabular-nums"
                aria-invalid={errors.unitCostCents ? true : undefined}
                aria-describedby={
                  errors.unitCostCents
                    ? 'unitCostCents-error'
                    : 'unitCostCents-description'
                }
              />
            </InputGroup>
            <FieldDescription id="unitCostCents-description">
              {t`Custo unitário de aquisição. Em branco = não informado.`}
            </FieldDescription>
            {errors.unitCostCents && (
              <FieldError id="unitCostCents-error">
                {errors.unitCostCents}
              </FieldError>
            )}
          </Field>

          <Field>
            <FieldLabel htmlFor="unitPriceCents">{t`Preço`}</FieldLabel>
            <InputGroup>
              <InputGroupAddon>
                <InputGroupText>{symbol}</InputGroupText>
              </InputGroupAddon>
              <InputGroupInput
                id="unitPriceCents"
                name="unitPriceCents"
                type="text"
                inputMode="decimal"
                value={formData.unitPriceCents}
                onChange={(e) => updateField('unitPriceCents', e.target.value)}
                placeholder={formatNumber(199.9, {
                  decimals: 2,
                  grouping: false,
                })}
                className="tabular-nums"
                aria-invalid={errors.unitPriceCents ? true : undefined}
                aria-describedby={
                  errors.unitPriceCents
                    ? 'unitPriceCents-error'
                    : 'unitPriceCents-description'
                }
              />
            </InputGroup>
            <FieldDescription id="unitPriceCents-description">
              {t`Preço de venda unitário. Em branco = "Sob consulta".`}
            </FieldDescription>
            {errors.unitPriceCents && (
              <FieldError id="unitPriceCents-error">
                {errors.unitPriceCents}
              </FieldError>
            )}
          </Field>
        </FormRow>
      </FormSection>

      <FormSection
        title={t`Disponibilidade`}
        description={t`Estoque e visibilidade do material nas ordens de serviço.`}
        disabled={disabled}
      >
        <SwitchRow
          id="controlsStock"
          title={t`Controla estoque`}
          description={t`Habilita o controle de saldo em estoque para este material.`}
          checked={formData.controlsStock}
          onCheckedChange={(checked) => updateField('controlsStock', checked)}
        />
        <SwitchRow
          id="isActive"
          title={t`Material ativo`}
          description={t`Materiais inativos ficam ocultos para novos itens de OS.`}
          checked={formData.isActive}
          onCheckedChange={(checked) => updateField('isActive', checked)}
        />
      </FormSection>
    </>
  )
}

function SwitchRow({
  id,
  title,
  description,
  checked,
  onCheckedChange,
}: {
  id: string
  title: string
  description: string
  checked: boolean
  onCheckedChange: (checked: boolean) => void
}) {
  return (
    <div className="flex items-center justify-between gap-4 rounded-lg border p-3.5">
      <div className="min-w-0 space-y-0.5">
        <FieldLabel htmlFor={id} className="text-sm">
          {title}
        </FieldLabel>
        <p className="text-muted-foreground text-xs">{description}</p>
      </div>
      <Switch id={id} checked={checked} onCheckedChange={onCheckedChange} />
    </div>
  )
}
