import { readReportValue, signOfDecimal } from '@calibra-facil/shared/decimal'
import { i18n, type MessageDescriptor } from '@lingui/core'
import { msg, t } from '@lingui/core/macro'
import { Badge } from '@calibra-facil/ui/badge'
import { StatusBadge } from '@calibra-facil/ui/status-badge'
import type { SignalTone } from '@calibra-facil/shared/status-vocabulary'
import { EmptyValue } from '@calibra-facil/ui/table-cells'
import { formatCalibrationValue } from '@calibra-facil/shared'
import { RepeatabilityTable } from '@/features/jobs/components/repeatability-table'
import { ReviewReadingsTable } from '@/features/jobs/components/review-readings-table'
import {
  buildJobReviewModel,
  formatCapturedReviewValue,
  type ReviewFormula,
  type ReviewMethodField,
} from '@/features/jobs/detail-model'

import { formatReportedReviewValue } from '@/features/jobs/detail-model/display'
import { findValidationFor } from '@/features/jobs/detail-model/validation-targets'

export type JobReviewModel = ReturnType<typeof buildJobReviewModel>

type ReviewValueContext = Pick<
  JobReviewModel,
  'displayReviewData' | 'displayUnitForReview'
>
type ReviewResultContext = Pick<
  JobReviewModel,
  | 'displayReviewResults'
  | 'reviewValidations'
  | 'displayUnitForReview'
  | 'reportedResultKinds'
>

export function renderReviewFieldValue(
  field: ReviewMethodField,
  { displayReviewData, displayUnitForReview }: ReviewValueContext,
) {
  const value = displayReviewData?.[field.key]

  if (
    field.type === 'table' &&
    field.tableRole === 'repeatability' &&
    field.columns &&
    Array.isArray(value)
  ) {
    return (
      <RepeatabilityTable
        columns={field.columns}
        value={value}
        displayUnit={displayUnitForReview}
      />
    )
  }

  if (field.type === 'table' && field.columns && Array.isArray(value)) {
    return (
      <ReviewReadingsTable
        label={field.label}
        tableRole={field.tableRole ?? null}
        columns={field.columns}
        value={value}
        displayUnit={displayUnitForReview}
      />
    )
  }

  return (
    <p className="font-mono text-sm tabular-nums">
      {formatCapturedReviewValue(value, displayUnitForReview(field.unit))}
    </p>
  )
}

export function renderReviewResult(
  formula: ReviewFormula,
  {
    displayReviewResults,
    reviewValidations,
    displayUnitForReview,
    reportedResultKinds,
  }: ReviewResultContext,
) {
  const value = displayReviewResults?.[formula.outputKey]
  const validation = findValidationFor(reviewValidations, formula.outputKey)
  const hasValue = value !== undefined && value !== null

  return (
    <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
      <div className="min-w-0">
        <p className="text-sm font-medium text-balance">
          {formula.label || formula.outputKey}
        </p>
        {validation && (
          <p className="mt-1 text-xs text-pretty text-muted-foreground">
            {validation.message}
          </p>
        )}
      </div>
      <div className="flex items-center gap-2">
        <span className="break-all font-mono text-base tabular-nums">
          {formatReportedReviewValue(
            value,
            reportedResultKinds.get(formula.outputKey),
            displayUnitForReview(formula.unit),
          )}
        </span>
        {validation && hasValue && (
          <Badge
            variant={validation.severity === 'error' ? 'error' : 'outline'}
            className="shrink-0"
          >
            {validation.severity === 'error' ? t`Critério` : t`Aviso`}
          </Badge>
        )}
      </div>
    </div>
  )
}

export function renderMarginBadge(margin: string | null, unit?: string) {
  const exact = readReportValue(margin)
  if (margin == null || exact === null) {
    return <EmptyValue />
  }

  const isInside = signOfDecimal(exact) >= 0
  return (
    <StatusBadge
      tone={isInside ? 'ok' : 'critical'}
      className="font-mono tabular-nums"
    >
      {isInside ? '+' : ''}
      {formatCalibrationValue(margin)}
      {unit ? ` ${unit}` : ''}
    </StatusBadge>
  )
}

const ACCEPTANCE_PRESENTATION: Record<
  'ok' | 'error' | 'warning' | 'unknown',
  { label: MessageDescriptor; tone: SignalTone }
> = {
  ok: { label: msg`OK`, tone: 'ok' },
  error: { label: msg`Atenção`, tone: 'critical' },
  warning: { label: msg`Aviso`, tone: 'warning' },
  unknown: { label: msg`Verificar`, tone: 'neutral' },
}

export function renderAcceptanceBadge(
  status: 'ok' | 'error' | 'warning' | 'unknown',
) {
  const item = ACCEPTANCE_PRESENTATION[status]
  return (
    <StatusBadge tone={item.tone} className="shrink-0">
      {i18n._(item.label)}
    </StatusBadge>
  )
}
