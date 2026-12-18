import { t } from '@lingui/core/macro'
import {
  denormalizeMethodDataForDisplay,
  denormalizeMethodResultsForDisplay,
  denormalizeSpecificationsForDisplay,
  parseNumericValue,
  resolveDisplayUnit,
} from '@calibra-facil/shared/units'
import { normalizeMethodValidations } from '@/features/methods/runtime/method-validations'
import { decisionRuleKindOf } from '@/features/jobs/bench/bench-model'
import { type AcceptanceItem, type ReviewJobDetailData } from './types'
import {
  buildReviewAssetSpecDefinitions,
  buildReviewEquipmentSpecItems,
  buildReviewSupportContextItems,
} from './approved-record'
import {
  PRIORITY_REVIEW_FIELD_KEYS,
  PRIORITY_REVIEW_FORMULA_KEYS,
  reportedResultKinds,
} from './display'
import { buildAcceptanceItems, buildAdjustmentSummaryRows } from './adjustments'
import {
  buildJobVerdictModel,
  formatCoverageFactor,
  formatExpandedUncertainty,
} from './verdict'

export function buildScopeComplianceWarnings(
  job: ReviewJobDetailData | null | undefined,
  usesSeal = true,
): AcceptanceItem[] {
  const status = job?.scopeComplianceStatus
  const findings = job?.scopeComplianceFindings ?? []

  if (status === 'NOT_EVALUATED') {
    return [
      {
        key: 'scope-compliance-not-evaluated',
        message: usesSeal
          ? t`O escopo da acreditação não pôde ser verificado automaticamente para esta calibração. O certificado será emitido sem o símbolo de acreditação. Confira os pontos e a incerteza manualmente contra o escopo antes de assinar.`
          : t`O escopo da acreditação não pôde ser verificado automaticamente para esta calibração. O certificado será emitido sem a acreditação. Confira os pontos e a incerteza manualmente contra o escopo antes de assinar.`,
        severity: 'warning',
        status: 'warning',
      },
    ]
  }

  if (status === 'NO_SCOPE_LINES') {
    return [
      {
        key: 'scope-compliance-no-scope-lines',
        message: usesSeal
          ? t`A unidade não tem linhas de escopo cadastradas: a calibração está fora do escopo da acreditação e o certificado será emitido sem o símbolo de acreditação.`
          : t`A unidade não tem linhas de escopo cadastradas: a calibração está fora do escopo da acreditação e o certificado será emitido sem a acreditação.`,
        severity: 'warning',
        status: 'warning',
      },
    ]
  }

  const sealNote =
    status === 'PARTIALLY_EVALUATED' ||
    (status === 'PASS' &&
      findings.some((finding) => finding?.kind === 'not_evaluated'))
      ? [
          {
            key: 'scope-compliance-partial',
            message: usesSeal
              ? t`Parte dos pontos não pôde ser comparada ao escopo da acreditação. O certificado será emitido sem o símbolo de acreditação.`
              : t`Parte dos pontos não pôde ser comparada ao escopo da acreditação. O certificado será emitido sem a acreditação.`,
            severity: 'warning' as const,
            status: 'warning' as const,
          },
        ]
      : []

  const relevant =
    status === 'OUT_OF_SCOPE' || status === 'U_BELOW_CMC'
      ? findings
      : status === 'PASS' || status === 'PARTIALLY_EVALUATED'
        ? findings.filter((finding) => finding?.kind === 'not_evaluated')
        : []
  const findingMessages = relevant.flatMap((finding) =>
    finding?.message ? [finding.message] : [],
  )
  if (findingMessages.length > 0) {
    return [
      ...sealNote,
      ...findingMessages.map((message, index) => ({
        key: `scope-compliance-${index}`,
        message,
        severity: 'warning' as const,
        status: 'warning' as const,
      })),
    ]
  }
  if (sealNote.length > 0) return sealNote
  if (status !== 'OUT_OF_SCOPE' && status !== 'U_BELOW_CMC') return []
  return [
    {
      key: 'scope-compliance',
      message:
        status === 'OUT_OF_SCOPE'
          ? t`Ponto calibrado fora do escopo da acreditação.`
          : t`Incerteza reportada menor que a CMC: fora do escopo da acreditação.`,
      severity: 'warning',
      status: 'warning',
    },
  ]
}

export function buildJobReviewModel(
  job: ReviewJobDetailData | null | undefined,
) {
  const methodSnapshot = job?.methodSnapshot ?? {}
  const reviewDataFields = methodSnapshot.dataFields ?? []
  const reviewFormulas = methodSnapshot.formulas ?? []
  const reviewValidations = normalizeMethodValidations(
    methodSnapshot.validations ?? [],
  )
  const reviewAssetBaseUnit = job?.assetSnapshot?.baseMeasurementUnit ?? null
  const reviewStandards = job?.standardsSnapshot ?? []
  const displayUnitForReview = (unit?: string | null) =>
    resolveDisplayUnit(reviewAssetBaseUnit, unit) ?? unit ?? undefined
  const assetSpecDefinitions = buildReviewAssetSpecDefinitions(reviewDataFields)
  const displayAssetSpecs =
    denormalizeSpecificationsForDisplay(
      job?.assetSnapshot?.specifications,
      assetSpecDefinitions,
      reviewAssetBaseUnit,
    ) ?? job?.assetSnapshot?.specifications
  const assetResolution = parseNumericValue(displayAssetSpecs?.resolution)
  const equipmentSpecItems = buildReviewEquipmentSpecItems({
    assetSpecDefinitions,
    displayAssetSpecs,
    displayUnitFor: displayUnitForReview,
  })

  const displayReviewData =
    denormalizeMethodDataForDisplay(
      job?.data,
      reviewDataFields,
      reviewAssetBaseUnit,
    ) ?? job?.data
  const displayReviewResults =
    denormalizeMethodResultsForDisplay(
      job?.results,
      reviewFormulas,
      reviewAssetBaseUnit,
    ) ?? job?.results

  const reviewHasData =
    reviewDataFields.length > 0 &&
    !!displayReviewData &&
    Object.keys(displayReviewData).length > 0
  const reviewHasResults =
    reviewFormulas.length > 0 &&
    !!displayReviewResults &&
    Object.keys(displayReviewResults).length > 0
  const criticalReviewFields = [
    ...reviewDataFields.filter((field) =>
      PRIORITY_REVIEW_FIELD_KEYS.includes(field.key),
    ),
    ...reviewDataFields.filter(
      (field) =>
        field.type === 'table' &&
        !PRIORITY_REVIEW_FIELD_KEYS.includes(field.key) &&
        hasTableRows(displayReviewData?.[field.key]),
    ),
  ]
  const supportContextItems = buildReviewSupportContextItems({
    dataFields: reviewDataFields,
    displayData: displayReviewData,
    displayUnitFor: displayUnitForReview,
    excludePriorityFields: true,
    excludeTableFields: true,
  })
  const reviewContextItems = [...equipmentSpecItems, ...supportContextItems]
  const priorityReviewFormulas = reviewFormulas
    .filter((formula) =>
      PRIORITY_REVIEW_FORMULA_KEYS.includes(formula.outputKey),
    )
    .sort(
      (a, b) =>
        PRIORITY_REVIEW_FORMULA_KEYS.indexOf(a.outputKey) -
        PRIORITY_REVIEW_FORMULA_KEYS.indexOf(b.outputKey),
    )
  const supportingReviewFormulas = reviewFormulas.filter(
    (formula) => !PRIORITY_REVIEW_FORMULA_KEYS.includes(formula.outputKey),
  )
  const orderedReviewFormulas = [
    ...priorityReviewFormulas,
    ...supportingReviewFormulas,
  ]
  const indicationRows = Array.isArray(displayReviewData?.pontos_indicacao)
    ? displayReviewData.pontos_indicacao.flatMap((row) =>
        row && typeof row === 'object' && !Array.isArray(row)
          ? [Object.fromEntries(Object.entries(row))]
          : [],
      )
    : []
  const unitOfOutput = (key: string) =>
    displayUnitForReview(
      reviewFormulas.find((formula) => formula.outputKey === key)?.unit,
    )
  const adjustmentSummaryRows = buildAdjustmentSummaryRows({
    indicationRows,
    displayReviewResults,
    uncertaintyComparable: {
      before:
        unitOfOutput('margem_conformidade_antes') ===
        unitOfOutput('incerteza_expandida_antes'),
      after:
        unitOfOutput('margem_conformidade_apos') ===
        unitOfOutput('incerteza_expandida_apos'),
    },
  })
  const acceptanceItems = buildAcceptanceItems({
    validations: reviewValidations,
    displayReviewData,
    displayReviewResults,
  })
  const environmentalWarning =
    job?.environmentalSnapshot && !job.environmentalSnapshot.withinLimits
      ? {
          key: 'environmental-limits',
          message: t`Condições ambientais fora dos limites do método.`,
          severity: 'warning' as const,
          status: 'warning' as const,
        }
      : null
  const scopeComplianceWarnings = buildScopeComplianceWarnings(job)
  const quickAlertItems = [
    ...acceptanceItems,
    ...(environmentalWarning ? [environmentalWarning] : []),
    ...scopeComplianceWarnings,
  ]

  const expandedUncertainty = formatExpandedUncertainty(
    displayReviewResults,
    reviewFormulas,
    displayUnitForReview,
  )
  const verdict = buildJobVerdictModel({
    acceptanceItems,
    adjustmentSummaryRows,
    reviewHasData,
    reviewHasResults,
    standardsCount: reviewStandards.length,
    environmentWithinLimits: job?.environmentalSnapshot?.withinLimits ?? null,
    expandedUncertainty,
    coverageFactor: formatCoverageFactor(displayReviewResults),
    decisionRule: decisionRuleKindOf(methodSnapshot),
  })

  return {
    assetResolution,
    reviewDataFields,
    reviewFormulas,
    reviewValidations,
    reviewStandards,
    displayUnitForReview,
    displayReviewData,
    displayReviewResults,
    reviewHasData,
    reviewHasResults,
    criticalReviewFields,
    reviewContextItems,
    equipmentSpecItems,
    supportContextItems,
    orderedReviewFormulas,
    reportedResultKinds: reportedResultKinds(reviewFormulas),
    adjustmentSummaryRows,
    acceptanceItems,
    quickAlertItems,
    expandedUncertainty,
    verdict,
  }
}

function hasTableRows(value: unknown): boolean {
  return Array.isArray(value) && value.length > 0
}
