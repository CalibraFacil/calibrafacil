import { completeCurveFits, curveFitForEditing } from './curve-fit-forms'
import {
  measurementModelForEditing,
  methodCoverageForEditing,
  methodCoverageForSaving,
  measurementModelForSaving,
  pooledRepeatabilityForEditing,
  pooledRepeatabilityForSaving,
} from './measurement-model-forms'
import {
  emptyMethodDraft,
  type MethodRecordData,
  type MethodDraft,
  type MethodDraftSavePayload,
} from './types'

export function methodDataToDraft(
  method?: MethodRecordData | null,
): MethodDraft {
  if (!method) {
    return emptyMethodDraft()
  }

  return {
    id: method.id,
    name: method.name ?? '',
    description: method.description ?? '',
    assetTypeId: method.assetTypeId ?? undefined,
    version: method.version ?? 1,
    status: method.status ?? 'DRAFT',
    inputs: method.dataFields ?? [],
    variables: method.variableBindings ?? [],
    formulas: method.formulas ?? [],
    measurementModels: (method.measurementModels ?? []).map(
      measurementModelForEditing,
    ),
    pooledRepeatabilities: (method.pooledRepeatabilities ?? []).map(
      pooledRepeatabilityForEditing,
    ),
    curveFits: (method.curveFits ?? []).map(curveFitForEditing),
    ...(method.coverage
      ? { coverage: methodCoverageForEditing(method.coverage) }
      : {}),
    validations: method.validations ?? [],
    uncertainty: method.uncertaintyParams ?? [],
    certificate: method.certificateContent ?? {
      referenceStandards: [],
      sections: [],
    },
  }
}

export function draftToMethodSavePayload(
  draft: MethodDraft,
): MethodDraftSavePayload {
  return {
    name: draft.name.trim(),
    description: draft.description?.trim() || null,
    assetTypeId: draft.assetTypeId ?? null,
    dataFields: draft.inputs,
    variableBindings: draft.variables,
    formulas: draft.formulas,
    measurementModels: draft.measurementModels.map(measurementModelForSaving),
    pooledRepeatabilities: draft.pooledRepeatabilities.map(
      pooledRepeatabilityForSaving,
    ),
    curveFits: completeCurveFits(draft.curveFits),
    coverage: draft.coverage ? methodCoverageForSaving(draft.coverage) : null,
    validations: draft.validations,
    uncertaintyParams: draft.uncertainty,
    certificateContent: draft.certificate,
  }
}

export function cloneMethodDraft(draft: MethodDraft): MethodDraft {
  return structuredClone(draft)
}
