import { assetTypeLabel } from '@calibra-facil/shared/asset-type-catalog'
import { t } from '@lingui/core/macro'
import { isWeighingScaleAssetType } from '@calibra-facil/shared/mass-units'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useMemo, useState } from 'react'
import { toast } from '@calibra-facil/ui/toast-facade'
import { showFieldErrors } from '@calibra-facil/ui/field-errors'
import { ASSET_STATUS } from '@calibra-facil/schemas/machines'
import { LockIcon } from 'lucide-react'

import { calibraApi } from '@/utils/api'
import { dateOnlyToLocalDate } from '@calibra-facil/shared/calendar-date'
import type { AssetDetail } from '@/features/assets/types'
import {
  isAssetSpecificationErrorField,
  parseAssetEditForm,
  regulatedFormFieldsFromAsset,
  type AssetEditFormData,
  type AssetEditFormField,
} from '@/features/assets/forms'
import { MetrologyRegimeFields } from '@/features/assets/components/metrology-regime-fields'
import { Input } from '@calibra-facil/ui/input'
import { Textarea } from '@calibra-facil/ui/textarea'
import { Field, FieldError, FieldLabel } from '@calibra-facil/ui/field'
import { FormActions } from '@calibra-facil/ui/form-actions'
import { FormRow } from '@calibra-facil/ui/form-section'
import { formValuesEqual } from '@/shared/forms/form-equality'
import { VariantSection } from '@/shared/variant-section'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
} from '@calibra-facil/ui/select'
import { DatePicker } from '@calibra-facil/ui/date-picker'
import { DynamicSpecsForm } from '@/components/dynamic-specs-form'
import {
  ECCENTRICITY_INDICATOR_SPEC_KEY,
  EccentricityIndicator,
  type EccentricityIndicatorPosition,
  isEccentricityIndicatorPosition,
} from '@/components/eccentricity-indicator'
import { isMassAssetTypeDefinition } from '@calibra-facil/shared'
import type { UpdateAssetInput } from '@calibra-facil/schemas'
import {
  invalidateAfterAssetSave,
  useAssetModelApprovalsData,
} from '@/features/assets/queries'
import type { CatalogOption } from '@calibra-facil/contracts'
import { useOperationAvailability } from '@/runtime/use-operation-availability'
import { useInstrumentCatalogModel } from '@/features/assets/queries'
import {
  APPROVAL_SPEC_KEY,
  applyCatalogPatch,
  withCatalogOption,
  withoutCatalog,
} from '@/features/assets/catalog-form'
import { useCountryModuleEnabled } from '@/hooks/use-lab-country'
import { InstrumentModelPicker } from '@/features/assets/components/instrument-model-picker'
import {
  CatalogSuggestions,
  ModelApprovalRow,
} from '@/features/assets/components/catalog-suggestions'

export type UpdatedAsset = AssetDetail

function parseDate(date: string | Date | null | undefined): Date | undefined {
  return dateOnlyToLocalDate(date)
}

function LockedField({
  label,
  value,
  hint,
}: {
  label: string
  value: string
  hint?: string
}) {
  return (
    <div className="rounded-lg border bg-muted/40 p-3">
      <div className="flex items-center justify-between gap-2">
        <span className="text-muted-foreground text-xs">{label}</span>
        <LockIcon aria-hidden className="size-3.5 text-muted-foreground/60" />
      </div>
      <p className="mt-0.5 font-medium text-sm">{value || '—'}</p>
      {hint ? (
        <p className="mt-1 text-pretty text-muted-foreground text-xs">{hint}</p>
      ) : null}
    </div>
  )
}

export function AssetEditForm({
  asset,
  assetId,
  onSaved,
  onCancel,
  variant = 'page',
}: {
  asset: AssetDetail
  assetId: string
  onSaved: (asset: UpdatedAsset) => void
  onCancel: () => void
  variant?: 'page' | 'sheet'
}) {
  const queryClient = useQueryClient()

  const [initialFormData] = useState<AssetEditFormData>(() => ({
    name: asset.name,
    manufacturer: asset.manufacturer || '',
    model: asset.model || '',
    modelId: asset.modelId ?? null,
    serialNumber: asset.serialNumber,
    tag: asset.tag,
    status: asset.status,
    lastCalibrationDate: dateOnlyToLocalDate(asset.lastCalibrationDate),
    installedAt: parseDate(asset.installedAt),
    comments: asset.comments || '',
    ...regulatedFormFieldsFromAsset(asset),
    specifications: asset.specifications || {},
  }))
  const [formData, setFormData] = useState<AssetEditFormData>(initialFormData)
  const [pickedOption, setPickedOption] = useState<
    CatalogOption | null | undefined
  >(undefined)
  const inmetroEnabled = useCountryModuleEnabled('inmetro')
  const modelApprovals = useAssetModelApprovalsData(
    asset.id,
    !inmetroEnabled && formData.metrologyRegime === 'LEGAL',
  )
  const hasMexicanModelApproval = (modelApprovals.data ?? []).some(
    (approval) => approval.kind === 'MX_DGN_APROBACION',
  )
  const catalogAvailable =
    useOperationAvailability('instrumentCatalog', 'search').available &&
    inmetroEnabled
  const storedModel = useInstrumentCatalogModel(
    asset.modelId ?? null,
    catalogAvailable && pickedOption === undefined,
  )
  const linkedOption =
    pickedOption !== undefined
      ? pickedOption
      : formData.modelId
        ? (storedModel.data ?? null)
        : null
  const catalogUnit = asset.baseMeasurementUnit ?? 'g'
  const isDirty = !formValuesEqual(formData, initialFormData)
  const [errors, setErrors] = useState<
    Partial<Record<AssetEditFormField, string>>
  >({})

  const assetTypeDefinition = useMemo(() => {
    if (!asset.assetTypeDefinition) return []
    return asset.assetTypeDefinition
  }, [asset.assetTypeDefinition])

  const visibleAssetTypeDefinition = useMemo(() => {
    return assetTypeDefinition.filter(
      (field) => field.key !== ECCENTRICITY_INDICATOR_SPEC_KEY,
    )
  }, [assetTypeDefinition])
  const hasSpecs = visibleAssetTypeDefinition.length > 0

  const selectedIndicatorPosition = isEccentricityIndicatorPosition(
    formData.specifications[ECCENTRICITY_INDICATOR_SPEC_KEY],
  )
    ? formData.specifications[ECCENTRICITY_INDICATOR_SPEC_KEY]
    : null

  const showEccentricityIndicator = isWeighingScaleAssetType({
    name: asset.assetTypeName,
    slug: asset.assetTypeSlug,
  })
  const requiresMassBaseUnit = isMassAssetTypeDefinition(assetTypeDefinition, {
    name: asset.assetTypeName,
    slug: asset.assetTypeSlug,
  })

  const updateMutation = useMutation({
    mutationFn: (data: UpdateAssetInput) =>
      calibraApi.assets.update({ params: { id: assetId }, body: data }),
    onSuccess: (updated) => {
      void invalidateAfterAssetSave(queryClient, assetId)
      toast.success(t`Instrumento atualizado com sucesso!`)
      onSaved({
        ...asset,
        ...updated,
        baseMeasurementUnit: asset.baseMeasurementUnit,
      })
    },
    onError: (error) => {
      toast.error(error.message)
    },
  })

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()

    const parsed = parseAssetEditForm(formData, {
      specificationFields: assetTypeDefinition,
    })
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
    updateMutation.mutate(parsed.data)
  }

  const updateField = <TKey extends keyof AssetEditFormData>(
    field: TKey,
    value: AssetEditFormData[TKey],
  ) => {
    setFormData((prev) => ({ ...prev, [field]: value }))
    if (errors[field]) {
      setErrors((prev) => ({ ...prev, [field]: undefined }))
    }
  }

  const updateIndicatorPosition = (
    position: EccentricityIndicatorPosition | null,
  ) => {
    const specifications = { ...formData.specifications }

    if (position) {
      specifications[ECCENTRICITY_INDICATOR_SPEC_KEY] = position
    } else {
      delete specifications[ECCENTRICITY_INDICATOR_SPEC_KEY]
    }

    updateField('specifications', specifications)
  }

  const specErrors = useMemo(() => {
    const result: Record<string, string> = {}
    for (const [key, value] of Object.entries(errors)) {
      if (isAssetSpecificationErrorField(key) && value) {
        result[key.replace('spec_', '')] = value
      }
    }
    return result
  }, [errors])

  const isSaving = updateMutation.isPending

  return (
    <form onSubmit={handleSubmit} className="flex flex-col">
      <VariantSection
        variant={variant}
        title={t`Instrumento`}
        description={t`Cliente, tipo e unidade base são fixados no cadastro para preservar a rastreabilidade.`}
        disabled={isSaving}
      >
        <div className="grid gap-3 sm:grid-cols-2">
          <LockedField
            label={t`Cliente`}
            value={asset.customerName ?? ''}
            hint={t`Não pode ser alterado após o cadastro.`}
          />
          <LockedField
            label={t`Tipo de instrumento`}
            value={
              assetTypeLabel(asset.assetTypeSlug, asset.assetTypeName) ?? ''
            }
            hint={t`Não pode ser alterado após o cadastro.`}
          />
          {requiresMassBaseUnit ? (
            <LockedField
              label={t`Unidade base`}
              value={asset.baseMeasurementUnit ?? '—'}
              hint={t`Alterável apenas via migração explícita.`}
            />
          ) : null}
        </div>
      </VariantSection>

      <VariantSection
        variant={variant}
        title={t`Identificação`}
        description={t`Como o instrumento aparece na OS, na etiqueta e no certificado.`}
        disabled={isSaving}
      >
        <Field>
          <FieldLabel htmlFor="name">{t`Nome do instrumento *`}</FieldLabel>
          <Input
            id="name"
            value={formData.name}
            onChange={(e) => updateField('name', e.target.value)}
            placeholder={t`Ex: Balança Analítica`}
            aria-invalid={errors.name ? true : undefined}
          />
          {errors.name && <FieldError>{errors.name}</FieldError>}
        </Field>

        <FormRow>
          <Field>
            <FieldLabel htmlFor="tag">{t`Tag / ID interno *`}</FieldLabel>
            <Input
              id="tag"
              value={formData.tag}
              onChange={(e) => updateField('tag', e.target.value)}
              placeholder={t`Ex: BAL-001`}
              className="font-mono"
              aria-invalid={errors.tag ? true : undefined}
            />
            {errors.tag && <FieldError>{errors.tag}</FieldError>}
          </Field>

          <Field>
            <FieldLabel htmlFor="serialNumber">{t`Número de série *`}</FieldLabel>
            <Input
              id="serialNumber"
              value={formData.serialNumber}
              onChange={(e) => updateField('serialNumber', e.target.value)}
              placeholder={t`Número de série do fabricante`}
              className="font-mono"
              aria-invalid={errors.serialNumber ? true : undefined}
            />
            {errors.serialNumber && (
              <FieldError>{errors.serialNumber}</FieldError>
            )}
          </Field>
        </FormRow>

        {catalogAvailable ? (
          <InstrumentModelPicker
            assetTypeSlug={asset.assetTypeSlug ?? null}
            linked={linkedOption}
            disabled={isSaving}
            onPick={(option) => {
              setFormData((prev) => withCatalogOption(prev, option))
              setPickedOption(option.kind === 'model' ? option : null)
            }}
            onOther={() => {
              setFormData((prev) => withoutCatalog(prev))
              setPickedOption(null)
            }}
          />
        ) : null}

        <FormRow>
          <Field>
            <FieldLabel htmlFor="manufacturer">{t`Fabricante`}</FieldLabel>
            <Input
              id="manufacturer"
              value={formData.manufacturer}
              onChange={(e) => updateField('manufacturer', e.target.value)}
              placeholder={t`Ex: Mettler Toledo`}
            />
          </Field>

          <Field>
            <FieldLabel htmlFor="model">{t`Modelo`}</FieldLabel>
            <Input
              id="model"
              value={formData.model}
              onChange={(e) => updateField('model', e.target.value)}
              placeholder={t`Ex: XPE205`}
            />
          </Field>
        </FormRow>
      </VariantSection>

      {hasSpecs || showEccentricityIndicator ? (
        <VariantSection
          variant={variant}
          title={t`Especificações técnicas`}
          description={t`Parâmetros aplicados durante a calibração do instrumento.`}
          disabled={isSaving}
        >
          {hasSpecs ? (
            <DynamicSpecsForm
              definition={visibleAssetTypeDefinition}
              value={formData.specifications}
              onChange={(specs) => updateField('specifications', specs)}
              disabled={isSaving}
              errors={specErrors}
              activeMassUnit={asset.baseMeasurementUnit ?? null}
            />
          ) : null}
          {visibleAssetTypeDefinition.some(
            (field) => field.key === APPROVAL_SPEC_KEY,
          ) ? (
            <ModelApprovalRow
              value={String(formData.specifications[APPROVAL_SPEC_KEY] ?? '')}
              legal={formData.metrologyRegime === 'LEGAL'}
              disabled={isSaving}
            />
          ) : null}
          <CatalogSuggestions
            option={linkedOption}
            definition={visibleAssetTypeDefinition}
            form={{ ...formData, baseMeasurementUnit: catalogUnit }}
            disabled={isSaving}
            onTake={(patch) =>
              setFormData((prev) => ({
                ...prev,
                specifications: applyCatalogPatch(
                  { ...prev, baseMeasurementUnit: catalogUnit },
                  patch,
                ).specifications,
              }))
            }
          />
          {showEccentricityIndicator ? (
            <EccentricityIndicator
              value={selectedIndicatorPosition}
              onChange={updateIndicatorPosition}
              disabled={isSaving}
              className={hasSpecs ? undefined : 'border-t-0 pt-0'}
            />
          ) : null}
        </VariantSection>
      ) : null}

      <VariantSection
        variant={variant}
        title={t`Regime metrológico`}
        description={t`Enquadramento legal do instrumento e, quando aplicável, a periodicidade de verificação fixada por regulamento.`}
        disabled={isSaving}
      >
        <MetrologyRegimeFields
          values={formData}
          onChange={(patch) => setFormData((prev) => ({ ...prev, ...patch }))}
          disabled={isSaving}
          errors={errors}
          assetTypeSlug={asset.assetTypeSlug}
          lastVerificationDate={formData.lastCalibrationDate ?? null}
          installedAt={formData.installedAt ?? null}
          hasModelApproval={hasMexicanModelApproval}
        />
      </VariantSection>

      <VariantSection
        variant={variant}
        title={t`Calibração e situação`}
        description={t`Datas de referência usadas para acompanhar a validade do instrumento, situação e observações.`}
        disabled={isSaving}
      >
        <FormRow>
          <Field>
            <FieldLabel htmlFor="lastCalibrationDate">
              {t`Última calibração`}
            </FieldLabel>
            <DatePicker
              value={formData.lastCalibrationDate}
              onChange={(date) => updateField('lastCalibrationDate', date)}
              placeholder={t`Selecione a data`}
            />
          </Field>
          <Field>
            <FieldLabel htmlFor="installedAt">{t`Data de instalação`}</FieldLabel>
            <DatePicker
              value={formData.installedAt}
              onChange={(date) => updateField('installedAt', date)}
              placeholder={t`Selecione a data`}
            />
          </Field>
        </FormRow>

        <Field>
          <FieldLabel htmlFor="status">{t`Status`}</FieldLabel>
          <Select
            value={formData.status}
            onValueChange={(value) => {
              const status = ASSET_STATUS.parse(value)
              if (status) updateField('status', status)
            }}
          >
            <SelectTrigger id="status">
              <span>{ASSET_STATUS.label(formData.status)}</span>
            </SelectTrigger>
            <SelectContent>
              {ASSET_STATUS.options.map((option) => (
                <SelectItem key={option.value} value={option.value}>
                  {option.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>

        <Field>
          <FieldLabel htmlFor="comments">{t`Observações`}</FieldLabel>
          <Textarea
            id="comments"
            value={formData.comments}
            onChange={(e) => updateField('comments', e.target.value)}
            placeholder={t`Observações adicionais sobre o instrumento...`}
            rows={3}
          />
        </Field>
      </VariantSection>

      <FormActions
        sticky={variant === 'page'}
        onCancel={onCancel}
        submitLabel={t`Salvar alterações`}
        pending={isSaving}
        submitDisabled={!isDirty}
        status={
          isDirty
            ? t`Alterações não salvas`
            : t`As alterações ficam registradas no histórico de auditoria.`
        }
      />
    </form>
  )
}
