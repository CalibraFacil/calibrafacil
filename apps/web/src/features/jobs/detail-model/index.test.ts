import { describe, expect, it } from 'vitest'

import * as detailModel from './index'

const SURFACE = [
  'PHASE_DISPLAY_LABELS',
  'isPriorityReviewField',
  'priorityReviewFields',
  'REVIEW_ACTION_BUTTON_CLASS',
  'REVIEW_SURFACE_CLASS',
  'arrayValueAt',
  'buildAcceptanceItems',
  'buildAdjustmentSummaryRows',
  'buildApprovedJobRecordModel',
  'buildApprovedRecordTimelineContextItems',
  'buildJobReviewModel',
  'buildJobVerdictModel',
  'buildReviewAssetSpecDefinitions',
  'buildReviewEquipmentSpecItems',
  'buildReviewSupportContextItems',
  'buildScopeComplianceWarnings',
  'formatCapturedReviewValue',
  'formatDate',
  'formatDateTime',
  'formatExpandedUncertainty',
  'formatPointLabel',
  'formatReviewValue',
  'getApprovedReviewMeasurementFields',
  'jobCloudCommandTarget',
  'decimalValues',
  'methodNotValidatedText',
  'reviewColumnDisplayLabel',
]

describe('detail-model index', () => {
  it('REQ-SPLIT-2 re-exports exactly the original runtime surface', () => {
    expect(Object.keys(detailModel).sort()).toEqual([...SURFACE].sort())
  })
})
