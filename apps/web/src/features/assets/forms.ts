import { pickedDayToCalendarDayKey } from '@calibra-facil/shared/calendar-date'
import { t } from '@lingui/core/macro'
import {
  CreateAssetSchema,
  RegulatedIntervalSchema,
  UpdateAssetSchema,
  type AssetStatus,
  type CreateAssetInput,
  type MeasurementUnit,
  type MetrologyRegime,
  type RegulatedInterval,
  type UpdateAssetInput,
} from '@calibra-facil/schemas'
import {
  METROLOGY_REGIMES,
  REGULATED_INTERVAL_KINDS,
} from '@calibra-facil/shared'
import { isRecord } from '@calibra-facil/shared/record'
import { translateUiText } from '@calibra-facil/shared/ui-text'
import {
  dominantKindForAssetType,
  MEASUREMENT_UNITS,
  unitsForKind,
  type SpecificationFieldLike,
} from '@calibra-facil/shared/units'

import {
  zodFormError,
  type FeatureFormValidationResult,
} from '@/shared/forms/validation'

export function baseMeasurementUnitOptions(
  definition: SpecificationFieldLike[] | null | undefined,
): readonly MeasurementUnit[] {
  const kind = dominantKindForAssetType(definition)
  return kind ? unitsForKind(kind) : MEASUREMENT_UNITS
}

export type AssetFormData = {
  customerId: number | null
  assetTypeId: number | null
  name: string
  manufacturer: string
  model: string
  modelId?: string | null
  serialNumber: string
  tag: string
  status: AssetStatus
  baseMeasurementUnit: MeasurementUnit | null
  lastCalibrationDate: Date | undefined
  installedAt: Date | undefined
  comments: string
  metrologyRegime: MetrologyRegime
  regulatedKind: RegulatedInterval['kind']
  regulatedValueMonths: string
  regulatedAnchor: string
  regulationReference: string
  regulatedOperationalizedByDelegate: boolean
  regulatedTechnology: string
  regulatedNote: string
  specifications: Record<string, unknown>
}

export type AssetEditFormData = Omit<
  AssetFormData,
  'customerId' | 'assetTypeId' | 'baseMeasurementUnit'
>

export type AssetFormField = keyof AssetFormData | `spec_${string}`
export type AssetEditFormField = keyof AssetEditFormData | `spec_${string}`

export const DEFAULT_REGULATED_FORM_FIELDS = {
  regulatedKind: 'fixed_months',
  regulatedValueMonths: '',
  regulatedAnchor: 'last_verification',
  regulationReference: '',
  regulatedOperationalizedByDelegate: false,
  regulatedTechnology: '',
  regulatedNote: '',
} satisfies Pick<
  AssetFormData,
  | 'regulatedKind'
  | 'regulatedValueMonths'
  | 'regulatedAnchor'
  | 'regulationReference'
  | 'regulatedOperationalizedByDelegate'
  | 'regulatedTechnology'
  | 'regulatedNote'
>

export type MetrologyRegimeFormValues = Pick<
  AssetFormData,
  | 'metrologyRegime'
  | 'regulatedKind'
  | 'regulatedValueMonths'
  | 'regulatedAnchor'
  | 'regulationReference'
  | 'regulatedOperationalizedByDelegate'
  | 'regulatedTechnology'
  | 'regulatedNote'
>

export const METROLOGY_REGIME_LABELS: Record<MetrologyRegime, string> = {
  get INDUSTRIAL() {
    return t`Industrial (fora da metrologia legal)`
  },
  get LEGAL() {
    return t`Metrologia legal (Inmetro)`
  },
  get UNKNOWN() {
    return t`A determinar`
  },
}

export const REGULATED_KIND_LABELS: Record<RegulatedInterval['kind'], string> =
  {
    get fixed_months() {
      return t`Período fixo (meses)`
    },
    get max_months_from_install() {
      return t`Limite a partir da instalação`
    },
    get per_technology() {
      return t`Por tecnologia`
    },
    get not_nationally_fixed() {
      return t`Sem periodicidade nacional fixa`
    },
  }

export const REGULATED_ANCHOR_LABELS: Record<string, string> = {
  get last_verification() {
    return t`Última verificação`
  },
  get calendar_year() {
    return t`Ano-calendário (até o fim do ano seguinte)`
  },
  get first_verification() {
    return t`Primeira verificação`
  },
  get install_year() {
    return t`Ano de instalação`
  },
}

export const METROLOGY_REGIME_SHORT_LABELS: Record<MetrologyRegime, string> = {
  get INDUSTRIAL() {
    return t`Industrial`
  },
  get LEGAL() {
    return t`Metrologia legal`
  },
  get UNKNOWN() {
    return t`A determinar`
  },
}

export function isMetrologyRegime(value: string): value is MetrologyRegime {
  return METROLOGY_REGIMES.some((regime) => regime === value)
}

export function isRegulatedKind(
  value: string,
): value is RegulatedInterval['kind'] {
  return REGULATED_INTERVAL_KINDS.some((kind) => kind === value)
}

export type LegalMetrologyRegulationCatalogEntry = {
  id: number
  category: string
  kind: RegulatedInterval['kind']
  valueMonths: number | null
  byTechnology: Record<string, number> | null
  anchor: string | null
  operationalizedByDelegate: boolean
  regulationReference: string
  provenance: 'primary' | 'secondary'
  note: string | null
}

export const REGULATION_CATALOG_SECONDARY_CAVEAT = '(verificar artigo no DOU)'

export function regulationCatalogSecondaryCaveat(): string {
  return t`(verificar artigo no DOU)`
}

export function isSecondaryRegulationProvenance(entry: {
  provenance: 'primary' | 'secondary'
}): boolean {
  return entry.provenance === 'secondary'
}

export function regulationCatalogToRegimePatch(
  entry: LegalMetrologyRegulationCatalogEntry,
): Partial<MetrologyRegimeFormValues> {
  const patch: Partial<MetrologyRegimeFormValues> = {
    metrologyRegime: 'LEGAL',
    regulatedKind: entry.kind,
    regulationReference: entry.regulationReference,
    regulatedOperationalizedByDelegate: entry.operationalizedByDelegate,
  }
  if (entry.anchor !== null) {
    patch.regulatedAnchor = entry.anchor
  }
  if (
    entry.kind === 'fixed_months' ||
    entry.kind === 'max_months_from_install'
  ) {
    patch.regulatedValueMonths =
      entry.valueMonths !== null ? String(entry.valueMonths) : ''
  }
  if (entry.kind === 'per_technology') {
    patch.regulatedTechnology = ''
    patch.regulatedValueMonths = ''
  }
  if (entry.kind === 'not_nationally_fixed' && entry.note !== null) {
    patch.regulatedNote = entry.note
  }
  return patch
}

export function regulationTechnologyPatch(
  entry: LegalMetrologyRegulationCatalogEntry,
  technology: string,
): Partial<MetrologyRegimeFormValues> {
  const months = entry.byTechnology?.[technology]
  return {
    regulatedTechnology: technology,
    regulatedValueMonths: months !== undefined ? String(months) : '',
  }
}

type RegulatedFormFieldKey =
  | 'regulationReference'
  | 'regulatedValueMonths'
  | 'regulatedTechnology'
  | 'regulatedAnchor'

export function buildRegulatedIntervalFromForm(
  data: MetrologyRegimeFormValues,
): RegulatedInterval | null {
  if (data.metrologyRegime !== 'LEGAL') return null
  const regulationReference = data.regulationReference.trim()
  const operationalizedByDelegate = data.regulatedOperationalizedByDelegate
  const valueMonths = Number(data.regulatedValueMonths)
  switch (data.regulatedKind) {
    case 'fixed_months':
      return {
        kind: 'fixed_months',
        valueMonths,
        anchor:
          data.regulatedAnchor === 'calendar_year'
            ? 'calendar_year'
            : 'last_verification',
        regulationReference,
        operationalizedByDelegate,
      }
    case 'max_months_from_install':
      return {
        kind: 'max_months_from_install',
        valueMonths,
        anchor: 'install_year',
        regulationReference,
        operationalizedByDelegate,
      }
    case 'per_technology':
      return {
        kind: 'per_technology',
        valueMonths,
        anchor:
          data.regulatedAnchor === 'first_verification'
            ? 'first_verification'
            : 'last_verification',
        technology: data.regulatedTechnology.trim(),
        regulationReference,
        operationalizedByDelegate,
      }
    case 'not_nationally_fixed':
      return {
        kind: 'not_nationally_fixed',
        regulationReference,
        operationalizedByDelegate,
        ...(data.regulatedNote.trim()
          ? { note: data.regulatedNote.trim() }
          : {}),
      }
  }
}

function regulatedFieldFor(
  path: PropertyKey | undefined,
): RegulatedFormFieldKey {
  switch (path) {
    case 'valueMonths':
      return 'regulatedValueMonths'
    case 'technology':
      return 'regulatedTechnology'
    case 'anchor':
      return 'regulatedAnchor'
    default:
      return 'regulationReference'
  }
}

export type StoredRegulatedInterval = {
  kind: RegulatedInterval['kind']
  valueMonths?: number
  anchor?: string
  technology?: string
  regulationReference: string
  operationalizedByDelegate: boolean
  note?: string
}

export function readStoredRegulatedInterval(
  value: unknown,
): StoredRegulatedInterval | null {
  if (!isRecord(value)) return null
  const { kind, regulationReference, operationalizedByDelegate } = value
  if (
    typeof kind !== 'string' ||
    !isRegulatedKind(kind) ||
    typeof regulationReference !== 'string' ||
    typeof operationalizedByDelegate !== 'boolean'
  ) {
    return null
  }
  return {
    kind,
    regulationReference,
    operationalizedByDelegate,
    ...(typeof value.valueMonths === 'number'
      ? { valueMonths: value.valueMonths }
      : {}),
    ...(typeof value.anchor === 'string' ? { anchor: value.anchor } : {}),
    ...(typeof value.technology === 'string'
      ? { technology: value.technology }
      : {}),
    ...(typeof value.note === 'string' ? { note: value.note } : {}),
  }
}

export function regulatedFormFieldsFromAsset(asset: {
  metrologyRegime?: 'INDUSTRIAL' | 'LEGAL' | 'UNKNOWN'
  regulatedInterval?: StoredRegulatedInterval | null
}): MetrologyRegimeFormValues {
  const metrologyRegime: MetrologyRegime = asset.metrologyRegime ?? 'INDUSTRIAL'
  const r = asset.regulatedInterval
  if (!r) {
    return { metrologyRegime, ...DEFAULT_REGULATED_FORM_FIELDS }
  }
  return {
    metrologyRegime,
    regulatedKind: r.kind,
    regulatedValueMonths: r.valueMonths != null ? String(r.valueMonths) : '',
    regulatedAnchor: r.anchor ?? 'last_verification',
    regulationReference: r.regulationReference,
    regulatedOperationalizedByDelegate: r.operationalizedByDelegate,
    regulatedTechnology: r.technology ?? '',
    regulatedNote: r.note ?? '',
  }
}

type AssetSpecificationField = {
  key: string
  label: string
  type?: string
  required?: boolean
}

export type ParseAssetFormOptions = {
  requiresMassBaseUnit?: boolean
  specificationFields?: readonly AssetSpecificationField[]
}

export function isAssetSpecificationErrorField(
  field: string,
): field is `spec_${string}` {
  return field.startsWith('spec_')
}

export type AssetFormMissingRequirement = {
  field: AssetFormField
  label: string
}

export function listMissingAssetRequirements(
  data: Pick<
    AssetFormData,
    | 'customerId'
    | 'assetTypeId'
    | 'name'
    | 'tag'
    | 'serialNumber'
    | 'baseMeasurementUnit'
    | 'specifications'
  >,
  options: ParseAssetFormOptions = {},
): AssetFormMissingRequirement[] {
  const missing: AssetFormMissingRequirement[] = []
  if (!(typeof data.assetTypeId === 'number' && data.assetTypeId > 0)) {
    missing.push({ field: 'assetTypeId', label: t`Tipo de instrumento` })
  }
  if (!(typeof data.customerId === 'number' && data.customerId > 0)) {
    missing.push({ field: 'customerId', label: t`Cliente` })
  }
  if (!data.name.trim()) missing.push({ field: 'name', label: t`Nome` })
  if (!data.tag.trim()) missing.push({ field: 'tag', label: t`Tag` })
  if (!data.serialNumber.trim()) {
    missing.push({ field: 'serialNumber', label: t`Número de série` })
  }
  if (options.requiresMassBaseUnit && !data.baseMeasurementUnit) {
    missing.push({ field: 'baseMeasurementUnit', label: t`Unidade base` })
  }
  for (const error of collectSpecificationErrors(
    data.specifications,
    options.specificationFields,
  )) {
    const field = options.specificationFields?.find(
      (candidate) => `spec_${candidate.key}` === error.field,
    )
    missing.push({ field: error.field, label: field?.label ?? error.field })
  }
  return missing
}

export function parseAssetForm(
  data: AssetFormData,
  options: ParseAssetFormOptions = {},
): FeatureFormValidationResult<CreateAssetInput, AssetFormField> {
  const fieldErrors: Array<{ field: AssetFormField; message: string }> = []

  const hasCustomerId =
    typeof data.customerId === 'number' && data.customerId > 0
  const hasAssetTypeId =
    typeof data.assetTypeId === 'number' && data.assetTypeId > 0
  const name = data.name.trim()
  const manufacturer = optionalText(data.manufacturer)
  const model = optionalText(data.model)
  const lastCalibrationDate = pickedDayToCalendarDayKey(
    data.lastCalibrationDate,
  )
  const installedAt = pickedDayToCalendarDayKey(data.installedAt)
  const comments = optionalText(data.comments)
  const specifications =
    Object.keys(data.specifications).length > 0
      ? data.specifications
      : undefined

  if (!hasCustomerId) {
    fieldErrors.push({
      field: 'customerId',
      message: t`Cliente é obrigatório`,
    })
  }

  if (!hasAssetTypeId) {
    fieldErrors.push({
      field: 'assetTypeId',
      message: t`Tipo de instrumento é obrigatório`,
    })
  }

  if (!name) {
    fieldErrors.push({
      field: 'name',
      message: t`Nome é obrigatório`,
    })
  }

  const regulatedInterval = buildRegulatedIntervalFromForm(data)
  if (data.metrologyRegime === 'LEGAL') {
    const regCheck = RegulatedIntervalSchema.safeParse(regulatedInterval)
    if (!regCheck.success) {
      for (const issue of regCheck.error.issues) {
        fieldErrors.push({
          field: regulatedFieldFor(issue.path[0]),
          message: issue.message,
        })
      }
    }
  }

  const parsed = CreateAssetSchema.safeParse({
    customerId: hasCustomerId ? data.customerId : 1,
    assetTypeId: hasAssetTypeId ? data.assetTypeId : 1,
    name: name || 'Instrumento',
    serialNumber: data.serialNumber.trim(),
    tag: data.tag.trim(),
    status: data.status,
    baseMeasurementUnit: data.baseMeasurementUnit,
    metrologyRegime: data.metrologyRegime,
    ...(regulatedInterval ? { regulatedInterval } : {}),
    ...(manufacturer ? { manufacturer } : {}),
    ...(model ? { model } : {}),
    ...(data.modelId ? { modelId: data.modelId } : {}),
    ...(lastCalibrationDate ? { lastCalibrationDate } : {}),
    ...(installedAt ? { installedAt } : {}),
    ...(comments ? { comments } : {}),
    ...(specifications ? { specifications } : {}),
  })

  if (!parsed.success) {
    const schemaErrors = zodFormError(parsed.error.issues, [
      'customerId',
      'assetTypeId',
      'name',
      'manufacturer',
      'model',
      'serialNumber',
      'tag',
      'status',
      'baseMeasurementUnit',
      'lastCalibrationDate',
      'installedAt',
      'comments',
      'specifications',
    ])
    if (!schemaErrors.success) {
      fieldErrors.push(
        ...schemaErrors.fieldErrors.map((error) => ({
          ...error,
          message: translateUiText(error.message),
        })),
      )
    }
  }

  if (options.requiresMassBaseUnit && !data.baseMeasurementUnit) {
    fieldErrors.push({
      field: 'baseMeasurementUnit',
      message: t`Selecione a unidade base do instrumento`,
    })
  }

  fieldErrors.push(
    ...collectSpecificationErrors(
      data.specifications,
      options.specificationFields,
    ),
  )

  if (fieldErrors.length > 0) {
    return {
      success: false,
      message: fieldErrors[0]?.message ?? t`Dados inválidos`,
      fieldErrors,
    }
  }

  if (!parsed.success) {
    return {
      success: false,
      message: translateUiText(
        parsed.error.issues[0]?.message ?? t`Dados inválidos`,
      ),
      fieldErrors,
    }
  }

  return { success: true, data: parsed.data }
}

export function parseAssetEditForm(
  data: AssetEditFormData,
  options: ParseAssetFormOptions = {},
): FeatureFormValidationResult<UpdateAssetInput, AssetEditFormField> {
  const fieldErrors: Array<{ field: AssetEditFormField; message: string }> = []
  const name = data.name.trim()
  const manufacturer = optionalText(data.manufacturer)
  const model = optionalText(data.model)
  const lastCalibrationDate = pickedDayToCalendarDayKey(
    data.lastCalibrationDate,
  )
  const installedAt = pickedDayToCalendarDayKey(data.installedAt)
  const comments = optionalText(data.comments)
  const specifications =
    Object.keys(data.specifications).length > 0
      ? data.specifications
      : undefined

  if (!name) {
    fieldErrors.push({
      field: 'name',
      message: t`Nome é obrigatório`,
    })
  }

  const regulatedInterval = buildRegulatedIntervalFromForm(data)
  if (data.metrologyRegime === 'LEGAL') {
    const regCheck = RegulatedIntervalSchema.safeParse(regulatedInterval)
    if (!regCheck.success) {
      for (const issue of regCheck.error.issues) {
        fieldErrors.push({
          field: regulatedFieldFor(issue.path[0]),
          message: issue.message,
        })
      }
    }
  }

  const parsed = UpdateAssetSchema.safeParse({
    name: name || 'Instrumento',
    serialNumber: data.serialNumber.trim(),
    tag: data.tag.trim(),
    status: data.status,
    metrologyRegime: data.metrologyRegime,
    ...(regulatedInterval ? { regulatedInterval } : {}),
    ...(manufacturer ? { manufacturer } : {}),
    ...(model ? { model } : {}),
    ...(data.modelId === undefined ? {} : { modelId: data.modelId }),
    ...(lastCalibrationDate ? { lastCalibrationDate } : {}),
    ...(installedAt ? { installedAt } : {}),
    ...(comments ? { comments } : {}),
    ...(specifications ? { specifications } : {}),
  })

  if (!parsed.success) {
    const schemaErrors = zodFormError(parsed.error.issues, [
      'name',
      'manufacturer',
      'model',
      'serialNumber',
      'tag',
      'status',
      'lastCalibrationDate',
      'installedAt',
      'comments',
      'specifications',
    ])
    if (!schemaErrors.success) {
      fieldErrors.push(
        ...schemaErrors.fieldErrors.map((error) => ({
          ...error,
          message: translateUiText(error.message),
        })),
      )
    }
  }

  fieldErrors.push(
    ...collectSpecificationErrors(
      data.specifications,
      options.specificationFields,
    ),
  )

  if (fieldErrors.length > 0) {
    return {
      success: false,
      message: fieldErrors[0]?.message ?? t`Dados inválidos`,
      fieldErrors,
    }
  }

  if (!parsed.success) {
    return {
      success: false,
      message: translateUiText(
        parsed.error.issues[0]?.message ?? t`Dados inválidos`,
      ),
      fieldErrors,
    }
  }

  return { success: true, data: parsed.data }
}

function optionalText(value: string) {
  const trimmed = value.trim()
  return trimmed ? trimmed : undefined
}

function isMissingSpecificationValue(
  value: unknown,
  field: AssetSpecificationField,
) {
  if (value === undefined || value === null || value === '') {
    return true
  }

  return (
    field.type === 'weighing_ranges' &&
    (!Array.isArray(value) || value.length === 0)
  )
}

function collectSpecificationErrors(
  specifications: Record<string, unknown>,
  fields: readonly AssetSpecificationField[] | undefined,
): Array<{ field: `spec_${string}`; message: string }> {
  const fieldErrors: Array<{ field: `spec_${string}`; message: string }> = []

  for (const field of fields ?? []) {
    if (!field.required) {
      continue
    }

    if (isMissingSpecificationValue(specifications[field.key], field)) {
      const fieldLabel = field.label
      fieldErrors.push({
        field: `spec_${field.key}`,
        message: t`${fieldLabel} é obrigatório`,
      })
    }
  }

  return fieldErrors
}
