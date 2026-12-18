import {
  assetTypeLabel,
  localizeAssetTypeDefinition,
} from '@calibra-facil/shared/asset-type-catalog'
import { plural, t } from '@lingui/core/macro'
import { formatLocale } from '@calibra-facil/shared/format'
import { foldText, lowercaseInSentence } from '@calibra-facil/shared/text'
import { isWeighingScaleAssetType } from '@calibra-facil/shared/mass-units'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useMemo, useState, type FormEvent } from 'react'
import { toast } from '@calibra-facil/ui/toast-facade'
import { ASSET_STATUS } from '@calibra-facil/schemas/machines'
import { CircleCheckIcon, LockIcon } from 'lucide-react'

import {
  Combobox,
  ComboboxContent,
  ComboboxEmpty,
  ComboboxInput,
  ComboboxItem,
  ComboboxList,
} from '@calibra-facil/ui/combobox'

import { calibraApi } from '@/utils/api'
import {
  useAssetTypesData,
  useNewAssetCustomersData,
} from '@/features/assets/queries'
import {
  baseMeasurementUnitOptions,
  DEFAULT_REGULATED_FORM_FIELDS,
  isAssetSpecificationErrorField,
  listMissingAssetRequirements,
  parseAssetForm,
  type AssetFormData,
  type AssetFormField,
} from '@/features/assets/forms'
import { MetrologyRegimeFields } from '@/features/assets/components/metrology-regime-fields'
import { Input } from '@calibra-facil/ui/input'
import { Textarea } from '@calibra-facil/ui/textarea'
import { FormActions } from '@calibra-facil/ui/form-actions'
import { FormRow } from '@calibra-facil/ui/form-section'
import { VariantSection } from '@/shared/variant-section'
import {
  Field,
  FieldDescription,
  FieldError,
  FieldLabel,
} from '@calibra-facil/ui/field'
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
import { isMassAssetTypeDefinition, isMassUnit } from '@calibra-facil/shared'
import {
  dominantKindForAssetType,
  isMeasurementUnit,
} from '@calibra-facil/shared/units'
import type { CreateAssetInput } from '@calibra-facil/schemas'
import { assetKeys } from '@/features/assets/keys'
import type { CatalogOption } from '@calibra-facil/contracts'
import { useOperationAvailability } from '@/runtime/use-operation-availability'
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
import { primaryIdentifierText } from '@/shared/country/identifiers-model'

export type CreatedAsset = Awaited<
  ReturnType<typeof calibraApi.assets.create>
> & { assetTypeName: string; assetTypeSlug: string | null }

const CHIP_CLASS =
  'inline-flex max-w-full items-center gap-2 rounded-lg border bg-muted/50 px-2.5 py-1.5 text-sm'

const initialFormData: AssetFormData = {
  customerId: null,
  assetTypeId: null,
  name: '',
  manufacturer: '',
  model: '',
  modelId: null,
  serialNumber: '',
  tag: '',
  status: 'ACTIVE',
  baseMeasurementUnit: null,
  lastCalibrationDate: undefined,
  installedAt: undefined,
  comments: '',
  metrologyRegime: 'INDUSTRIAL',
  ...DEFAULT_REGULATED_FORM_FIELDS,
  specifications: {},
}

function fieldElementId(field: AssetFormField): string {
  if (field === 'customerId') return 'customer'
  if (field === 'assetTypeId') return 'assetType'
  if (isAssetSpecificationErrorField(field)) {
    return `spec-${field.slice('spec_'.length)}`
  }
  return field
}

function focusField(field: AssetFormField) {
  const element = document.getElementById(fieldElementId(field))
  if (!(element instanceof HTMLElement)) return
  element.scrollIntoView({ behavior: 'smooth', block: 'center' })
  element.focus({ preventScroll: true })
}

export function AssetCreateForm({
  defaultCustomerId = null,
  defaultTag = '',
  lockCustomer = false,
  lockedCustomerName,
  onSaved,
  onCancel,
  variant = 'page',
}: {
  defaultCustomerId?: number | null
  defaultTag?: string
  lockCustomer?: boolean
  lockedCustomerName?: string
  onSaved: (asset: CreatedAsset) => void
  onCancel: () => void
  variant?: 'page' | 'sheet'
}) {
  const queryClient = useQueryClient()

  const [formData, setFormData] = useState<AssetFormData>(() => ({
    ...initialFormData,
    customerId: defaultCustomerId ?? null,
    tag: defaultTag,
  }))
  const [errors, setErrors] = useState<Partial<Record<AssetFormField, string>>>(
    {},
  )
  const [customerSearch, setCustomerSearch] = useState('')
  const [assetTypeSearch, setAssetTypeSearch] = useState('')
  const [catalogOption, setCatalogOption] = useState<CatalogOption | null>(null)
  const inmetroEnabled = useCountryModuleEnabled('inmetro')
  const catalogAvailable =
    useOperationAvailability('instrumentCatalog', 'search').available &&
    inmetroEnabled

  const { data: customersData, isLoading: customersLoading } =
    useNewAssetCustomersData(customerSearch)
  const { data: assetTypesData, isLoading: assetTypesLoading } =
    useAssetTypesData()

  const selectedCustomerName = useMemo(() => {
    if (lockCustomer) return lockedCustomerName ?? ''
    if (!formData.customerId || !customersData?.data) return ''
    const customer = customersData.data.find(
      (c) => c.id === formData.customerId,
    )
    return customer?.name || ''
  }, [lockCustomer, lockedCustomerName, formData.customerId, customersData])

  const selectedAssetType = useMemo(() => {
    if (!formData.assetTypeId || !assetTypesData?.data) return null
    return (
      assetTypesData.data.find((t) => t.id === formData.assetTypeId) || null
    )
  }, [formData.assetTypeId, assetTypesData])

  const filteredAssetTypes = useMemo(() => {
    const all = assetTypesData?.data ?? []
    const query = foldText(assetTypeSearch ?? '').trim()
    if (!query) return all
    return all.filter(
      (type) =>
        foldText(assetTypeLabel(type.slug, type.name ?? '')).includes(query) ||
        foldText(type.name ?? '').includes(query) ||
        foldText(type.slug ?? '').includes(query),
    )
  }, [assetTypesData?.data, assetTypeSearch])

  const localizedDefinition = useMemo(
    () =>
      selectedAssetType
        ? localizeAssetTypeDefinition(
            selectedAssetType.slug,
            selectedAssetType.definition,
          )
        : [],
    [selectedAssetType],
  )

  const visibleAssetTypeDefinition = useMemo(
    () =>
      localizedDefinition.filter(
        (field) => field.key !== ECCENTRICITY_INDICATOR_SPEC_KEY,
      ),
    [localizedDefinition],
  )

  const selectedIndicatorPosition = isEccentricityIndicatorPosition(
    formData.specifications[ECCENTRICITY_INDICATOR_SPEC_KEY],
  )
    ? formData.specifications[ECCENTRICITY_INDICATOR_SPEC_KEY]
    : null

  const showEccentricityIndicator =
    selectedAssetType !== null && isWeighingScaleAssetType(selectedAssetType)
  const requiresMassBaseUnit =
    selectedAssetType !== null &&
    isMassAssetTypeDefinition(selectedAssetType.definition, selectedAssetType)
  const offersBaseUnit =
    requiresMassBaseUnit ||
    (selectedAssetType !== null &&
      dominantKindForAssetType(selectedAssetType.definition) !== null)
  const baseUnitOptions = useMemo(
    () => baseMeasurementUnitOptions(selectedAssetType?.definition),
    [selectedAssetType?.definition],
  )
  const activeMassUnit = isMassUnit(formData.baseMeasurementUnit)
    ? formData.baseMeasurementUnit
    : null
  const hasSpecsSection =
    selectedAssetType !== null &&
    (offersBaseUnit ||
      visibleAssetTypeDefinition.length > 0 ||
      showEccentricityIndicator)

  const missingRequirements = useMemo(
    () =>
      listMissingAssetRequirements(formData, {
        requiresMassBaseUnit,
        specificationFields: localizedDefinition,
      }),
    [formData, requiresMassBaseUnit, localizedDefinition],
  )

  const createMutation = useMutation({
    mutationFn: (data: CreateAssetInput) =>
      calibraApi.assets.create({ body: data }),
    onSuccess: (created) => {
      queryClient.invalidateQueries({ queryKey: assetKeys.all })
      onSaved({
        ...created,
        assetTypeName: selectedAssetType?.name ?? '',
        assetTypeSlug: selectedAssetType?.slug ?? null,
      })
    },
    onError: (error) => {
      toast.error(error.message)
    },
  })
  const isSaving = createMutation.isPending

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault()

    const parsed = parseAssetForm(formData, {
      requiresMassBaseUnit,
      specificationFields: localizedDefinition,
    })
    if (!parsed.success) {
      setErrors(
        Object.fromEntries(
          parsed.fieldErrors.map((error) => [error.field, error.message]),
        ),
      )
      const firstError = parsed.fieldErrors[0]
      if (firstError) focusField(firstError.field)
      else toast.error(parsed.message)
      return
    }

    setErrors({})
    createMutation.mutate(parsed.data)
  }

  const updateField = <TKey extends keyof AssetFormData>(
    field: TKey,
    value: AssetFormData[TKey],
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

  const handleAssetTypeChange = (typeId: number | null) => {
    setFormData((prev) => ({
      ...prev,
      assetTypeId: typeId,
      baseMeasurementUnit: null,
      modelId: null,
      specifications: {},
    }))
    setCatalogOption(null)
    setAssetTypeSearch('')
    if (errors.assetTypeId) {
      setErrors((prev) => ({ ...prev, assetTypeId: undefined }))
    }
    const specErrorKeys = Object.keys(errors).filter(
      isAssetSpecificationErrorField,
    )
    if (specErrorKeys.length > 0) {
      setErrors((prev) => {
        const newErrors = { ...prev }
        for (const key of specErrorKeys) {
          delete newErrors[key]
        }
        return newErrors
      })
    }
  }

  const specErrors = useMemo(() => {
    const result: Record<string, string> = {}
    for (const [key, value] of Object.entries(errors)) {
      if (key.startsWith('spec_') && value) {
        result[key.replace('spec_', '')] = value
      }
    }
    return result
  }, [errors])

  const assetTypeName = selectedAssetType
    ? assetTypeLabel(selectedAssetType.slug, selectedAssetType.name)
    : ''
  const assetTypeNameLower = lowercaseInSentence(assetTypeName, formatLocale())
  const namePlaceholder = selectedAssetType
    ? t`Ex.: ${assetTypeName}…`
    : t`Ex.: Balança analítica…`

  const assetTypeField = (
    <Field>
      <FieldLabel htmlFor="assetType">{t`Tipo de instrumento *`}</FieldLabel>
      <Combobox
        value={formData.assetTypeId ? String(formData.assetTypeId) : ''}
        onValueChange={(value) => {
          handleAssetTypeChange(value ? Number(value) : null)
        }}
        disabled={isSaving || assetTypesLoading}
      >
        <ComboboxInput
          id="assetType"
          name="assetTypeId"
          placeholder={
            assetTypesLoading ? t`Carregando…` : t`Buscar tipo de instrumento…`
          }
          value={assetTypeName || assetTypeSearch}
          onChange={(e) => setAssetTypeSearch(e.target.value)}
          autoComplete="off"
          showClear={!!formData.assetTypeId}
          aria-invalid={errors.assetTypeId ? true : undefined}
        />
        <ComboboxContent>
          <ComboboxEmpty>{t`Nenhum tipo encontrado`}</ComboboxEmpty>
          <ComboboxList>
            {filteredAssetTypes.map((type) => (
              <ComboboxItem key={type.id} value={String(type.id)}>
                {assetTypeLabel(type.slug, type.name)}
              </ComboboxItem>
            ))}
          </ComboboxList>
        </ComboboxContent>
      </Combobox>
      <FieldDescription>
        {t`Define as especificações e o enquadramento do instrumento.`}
      </FieldDescription>
      {errors.assetTypeId && <FieldError>{errors.assetTypeId}</FieldError>}
    </Field>
  )
  return (
    <form
      onSubmit={handleSubmit}
      className={
        variant === 'sheet' ? 'flex min-h-0 flex-col' : 'flex flex-col'
      }
    >
      <VariantSection
        variant={variant}
        title={t`Instrumento`}
        description={
          lockCustomer
            ? t`O tipo define quais especificações o instrumento carrega.`
            : t`Quem é o proprietário e que tipo de instrumento está sendo cadastrado.`
        }
        disabled={isSaving}
      >
        {lockCustomer ? (
          <>
            <div className={CHIP_CLASS}>
              <LockIcon className="size-3.5 shrink-0 text-muted-foreground/70" />
              <span className="text-muted-foreground">{t`Cliente`}</span>
              <span className="truncate font-medium">
                {selectedCustomerName || '—'}
              </span>
            </div>
            {assetTypeField}
          </>
        ) : (
          <>
            {assetTypeField}
            <Field>
              <FieldLabel htmlFor="customer">{t`Cliente *`}</FieldLabel>
              <Combobox
                value={formData.customerId ? String(formData.customerId) : ''}
                onValueChange={(value) => {
                  updateField('customerId', value ? Number(value) : null)
                }}
                disabled={isSaving}
              >
                <ComboboxInput
                  id="customer"
                  name="customerId"
                  placeholder={t`Buscar cliente…`}
                  value={selectedCustomerName || customerSearch}
                  onChange={(e) => setCustomerSearch(e.target.value)}
                  autoComplete="off"
                  showClear={!!formData.customerId}
                  aria-invalid={errors.customerId ? true : undefined}
                />
                <ComboboxContent>
                  <ComboboxEmpty>
                    {customersLoading
                      ? t`Carregando…`
                      : t`Nenhum cliente encontrado`}
                  </ComboboxEmpty>
                  <ComboboxList>
                    {customersData?.data?.map((customer) => (
                      <ComboboxItem
                        key={customer.id}
                        value={String(customer.id)}
                      >
                        {customer.name}
                        {primaryIdentifierText(customer.identifiers) && (
                          <span className="ml-2 text-xs text-muted-foreground">
                            {primaryIdentifierText(customer.identifiers)}
                          </span>
                        )}
                      </ComboboxItem>
                    ))}
                  </ComboboxList>
                </ComboboxContent>
              </Combobox>
              {errors.customerId && (
                <FieldError>{errors.customerId}</FieldError>
              )}
            </Field>
          </>
        )}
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
            name="name"
            value={formData.name}
            onChange={(e) => updateField('name', e.target.value)}
            placeholder={namePlaceholder}
            autoComplete="off"
            aria-invalid={errors.name ? true : undefined}
          />
          {errors.name && <FieldError>{errors.name}</FieldError>}
        </Field>

        <FormRow>
          <Field>
            <FieldLabel htmlFor="tag">{t`Tag / ID interno *`}</FieldLabel>
            <Input
              id="tag"
              name="tag"
              value={formData.tag}
              onChange={(e) => updateField('tag', e.target.value)}
              placeholder={t`Ex.: BAL-001…`}
              className="font-mono"
              autoComplete="off"
              spellCheck={false}
              aria-invalid={errors.tag ? true : undefined}
            />
            {errors.tag && <FieldError>{errors.tag}</FieldError>}
          </Field>

          <Field>
            <FieldLabel htmlFor="serialNumber">{t`Número de série *`}</FieldLabel>
            <Input
              id="serialNumber"
              name="serialNumber"
              value={formData.serialNumber}
              onChange={(e) => updateField('serialNumber', e.target.value)}
              placeholder={t`Número de série do fabricante…`}
              className="font-mono"
              autoComplete="off"
              spellCheck={false}
              aria-invalid={errors.serialNumber ? true : undefined}
            />
            {errors.serialNumber && (
              <FieldError>{errors.serialNumber}</FieldError>
            )}
          </Field>
        </FormRow>

        {catalogAvailable ? (
          <InstrumentModelPicker
            assetTypeSlug={selectedAssetType?.slug ?? null}
            linked={catalogOption}
            disabled={isSaving}
            onPick={(option) => {
              setFormData((prev) => withCatalogOption(prev, option))
              setCatalogOption(option.kind === 'model' ? option : null)
            }}
            onOther={() => {
              setFormData((prev) => withoutCatalog(prev))
              setCatalogOption(null)
            }}
          />
        ) : null}

        <FormRow>
          <Field>
            <FieldLabel htmlFor="manufacturer">{t`Fabricante`}</FieldLabel>
            <Input
              id="manufacturer"
              name="manufacturer"
              value={formData.manufacturer}
              onChange={(e) => updateField('manufacturer', e.target.value)}
              placeholder={t`Ex.: Mettler Toledo…`}
              autoComplete="off"
            />
          </Field>

          <Field>
            <FieldLabel htmlFor="model">{t`Modelo`}</FieldLabel>
            <Input
              id="model"
              name="model"
              value={formData.model}
              onChange={(e) => updateField('model', e.target.value)}
              placeholder={t`Ex.: XPE205…`}
              autoComplete="off"
              spellCheck={false}
            />
          </Field>
        </FormRow>
      </VariantSection>

      {hasSpecsSection ? (
        <VariantSection
          variant={variant}
          key={selectedAssetType.id}
          title={t`Especificações técnicas`}
          description={t`Dados de ${assetTypeNameLower} que acompanham o instrumento nas calibrações e certificados.`}
          disabled={isSaving}
        >
          {offersBaseUnit ? (
            <Field>
              <FieldLabel htmlFor="baseMeasurementUnit">
                {t`Unidade base do instrumento`}
                {requiresMassBaseUnit ? ' *' : ''}
              </FieldLabel>
              <Select
                value={formData.baseMeasurementUnit ?? ''}
                onValueChange={(value) =>
                  updateField(
                    'baseMeasurementUnit',
                    isMeasurementUnit(value) ? value : null,
                  )
                }
                disabled={isSaving}
              >
                <SelectTrigger
                  id="baseMeasurementUnit"
                  aria-invalid={errors.baseMeasurementUnit ? true : undefined}
                >
                  <span>
                    {formData.baseMeasurementUnit || t`Selecione a unidade…`}
                  </span>
                </SelectTrigger>
                <SelectContent>
                  {baseUnitOptions.map((unit) => (
                    <SelectItem key={unit} value={unit}>
                      {unit}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <FieldDescription>
                {t`Usada em todo o ciclo do instrumento; não pode ser alterada após o cadastro.`}
              </FieldDescription>
              {errors.baseMeasurementUnit && (
                <FieldError>{errors.baseMeasurementUnit}</FieldError>
              )}
            </Field>
          ) : null}

          {visibleAssetTypeDefinition.length > 0 ? (
            <DynamicSpecsForm
              definition={visibleAssetTypeDefinition}
              value={formData.specifications}
              onChange={(specs) => updateField('specifications', specs)}
              disabled={isSaving}
              errors={specErrors}
              activeMassUnit={activeMassUnit}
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
            option={catalogOption}
            definition={visibleAssetTypeDefinition}
            form={formData}
            disabled={isSaving}
            onTake={(patch) =>
              setFormData((prev) => applyCatalogPatch(prev, patch))
            }
          />

          {showEccentricityIndicator ? (
            <EccentricityIndicator
              value={selectedIndicatorPosition}
              onChange={updateIndicatorPosition}
              disabled={isSaving}
              className={
                offersBaseUnit || visibleAssetTypeDefinition.length > 0
                  ? undefined
                  : 'border-t-0 pt-0'
              }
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
          assetTypeSlug={selectedAssetType?.slug}
          lastVerificationDate={formData.lastCalibrationDate ?? null}
          installedAt={formData.installedAt ?? null}
        />
      </VariantSection>

      <VariantSection
        variant={variant}
        title={t`Calibração e situação`}
        description={t`Datas de referência, situação e observações. Tudo opcional: dá para completar depois.`}
        disabled={isSaving}
      >
        <FormRow>
          <Field>
            <FieldLabel htmlFor="lastCalibrationDate">
              {t`Última calibração`}
            </FieldLabel>
            <DatePicker
              id="lastCalibrationDate"
              name="lastCalibrationDate"
              value={formData.lastCalibrationDate}
              onChange={(date) => updateField('lastCalibrationDate', date)}
              placeholder={t`Selecione a data…`}
              disabled={isSaving}
            />
            <FieldDescription>
              {t`Usada no histórico e nos alertas de recalibração.`}
            </FieldDescription>
          </Field>
          <Field>
            <FieldLabel htmlFor="installedAt">{t`Data de instalação`}</FieldLabel>
            <DatePicker
              id="installedAt"
              name="installedAt"
              value={formData.installedAt}
              onChange={(date) => updateField('installedAt', date)}
              placeholder={t`Selecione a data…`}
              disabled={isSaving}
            />
            <FieldDescription>
              {t`Âncora da verificação legal quando o regulamento conta a partir da instalação.`}
            </FieldDescription>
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
            disabled={isSaving}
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
            name="comments"
            value={formData.comments}
            onChange={(e) => updateField('comments', e.target.value)}
            placeholder={t`Observações adicionais sobre o instrumento…`}
            rows={3}
          />
        </Field>
      </VariantSection>

      <FormActions
        onCancel={onCancel}
        submitLabel={t`Criar instrumento`}
        pending={isSaving}
        status={
          <ReadinessSummary missing={missingRequirements.map((i) => i.label)} />
        }
      />
    </form>
  )
}

function ReadinessSummary({ missing }: { missing: string[] }) {
  if (missing.length === 0) {
    return (
      <p
        aria-live="polite"
        className="flex items-center gap-1.5 text-success-foreground text-xs"
      >
        <CircleCheckIcon className="size-3.5" />
        {t`Pronto para criar`}
      </p>
    )
  }
  const shown = missing.slice(0, 3)
  const missingCount = missing.length
  const rest = missing.length - shown.length
  return (
    <p aria-live="polite" className="truncate text-xs tabular-nums">
      <span className="font-medium text-foreground/80">
        {plural(missingCount, {
          0: 'Faltam 0 campos obrigatórios',
          one: 'Falta # campo obrigatório',
          other: 'Faltam # campos obrigatórios',
        })}
      </span>
      {': '}
      {shown.join(', ')}
      {rest > 0 ? ` +${rest}` : ''}
    </p>
  )
}
