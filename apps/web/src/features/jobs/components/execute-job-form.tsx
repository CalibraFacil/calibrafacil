import type { JobExecutionWarning } from '@calibra-facil/contracts'
import { useCallback, useMemo, useRef, useState } from 'react'
import { t } from '@lingui/core/macro'
import { Trans } from '@lingui/react/macro'
import { Link, useNavigate } from '@tanstack/react-router'
import { toRecordArray } from '@calibra-facil/shared/record'
import { DECISION_RULE_LABELS } from '@calibra-facil/shared/decision-rule'
import { translateUiText } from '@calibra-facil/shared/ui-text'
import { formatCalibrationValue } from '@calibra-facil/shared/calibration-format'
import { Badge } from '@calibra-facil/ui/badge'
import { FocusShell } from '@calibra-facil/ui/focus-shell'
import {
  Sheet,
  SheetHeader,
  SheetPopup,
  SheetTitle,
} from '@calibra-facil/ui/sheet'
import { createMethodCalculationEngine } from '@/features/methods/runtime/math-runtime'
import {
  SyncConflictReturnNotice,
  type SyncConflictReturnSearch,
} from '@/runtime/sync-conflict-return'
import {
  buildEnvironmentWarnings,
  DEFAULT_PHASE_MODE,
  getAssetIndicatorPosition,
  isAwaitingInputResult,
  isExecutionEditable,
  type CalibrationLocationSnapshot,
  type CalibrationPhaseSnapshot,
  type EffectiveLimits,
  type JobData,
  type ReferenceStandard,
  type StandardSnapshotItem,
} from '@/features/jobs/execution'
import { validateCalibrationLocationForSubmit } from '@calibra-facil/schemas'
import { parseExecutionPerformedAt } from '@/features/jobs/forms'
import { standardWarningItems } from '@/features/jobs/standard-warnings'
import {
  benchWorksheetWarnings,
  savedStandardWarnings,
} from '@/features/jobs/board/board-submit-warnings'
import {
  clearExecutionDraft,
  hashExecutionValues,
  isExecutionFormDirty,
  resolveExecutionDraftOffer,
  writeExecutionDraft,
  type ExecutionDraftOwner,
  type ExecutionFormValues,
} from '@/features/jobs/execution-draft'
import {
  ExecutionDraftRestoreDialog,
  ExecutionDraftSync,
  ExecutionNavigationGuard,
} from '@/features/jobs/components/execution-unsaved-guard'
import { type UnsavedChangesGate } from '@/lib/unsaved-changes-gate'
import { ExecuteCalibrationDateCard } from './execute-calibration-date-card'
import { ExecuteStaleStandardsAlert } from './execute-stale-standards-alert'
import { ExecuteStandardsCard } from './execute-standards-card'
import { ExecuteLocationCard } from './execute-location-card'
import { ExecuteEnvironmentCard } from './execute-environment-card'
import { ExecuteMeasurementCard } from './execute-measurement-card'
import {
  renderExecuteMethodField,
  type ExecuteMethodFieldContext,
} from './execute-method-field'
import {
  ExecuteOfficialExecutionCard,
  ExecuteResultsCard,
  ExecuteValidationsCard,
  ExecuteCalculationContextCard,
} from './execute-results-panels'
import {
  buildAssetSpecSummaryItems,
  executionInitialValues,
  getEnvironmentStatus,
  summarizeRequiredFields,
  executionSubmitGate,
  isEnvironmentStepComplete,
} from '../execute-page-helpers'
import { useAssetUnitConversion } from '../use-asset-unit-conversion'
import { useExecutionFieldModel } from '../use-execution-field-model'
import { useExecutionCalculation } from '../use-execution-calculation'
import { useExecutionSubmission } from '../use-execution-submission'
import {
  BenchActivePointProvider,
  focusBenchElement,
  focusBenchPoint,
  isSameBenchPoint,
  type BenchActivePoint,
} from '../bench/active-point'
import {
  BENCH_ELEMENT,
  BENCH_STEP,
  benchGateSummary,
  benchIncompletePoints,
  benchPointGroups,
  benchPointReadout,
  benchSubmitChecklist,
  buildBenchSteps,
  decisionRuleKindOf,
  decisionRuleStatementOf,
  fieldKeyOfStep,
  readingsStepId,
  type BenchChecklistItem,
} from '../bench/bench-model'
import {
  BenchInstrumentSummary,
  BenchMetaStrip,
  BenchSaveState,
  useBenchSaveTarget,
  type BenchLastSave,
} from '../bench/bench-header'
import { BenchStepHeader, BenchStepRail } from '../bench/bench-steps'
import {
  BenchResultRail,
  type BenchStandardInUse,
} from '../bench/bench-result-rail'
import { BenchGateBar, BenchSubmitChecklist } from '../bench/bench-gate-bar'

export function ExecuteJobForm({
  job,
  standardsData,
  envLimits,
  engine,
  jobId,
  conflictReturn,
  draftScope,
  UnsavedChangesGate,
}: {
  job: JobData
  standardsData: Array<ReferenceStandard>
  envLimits: EffectiveLimits | null
  engine: ReturnType<typeof createMethodCalculationEngine>
  jobId: string
  conflictReturn: SyncConflictReturnSearch
  draftScope: ExecutionDraftOwner | null
  UnsavedChangesGate: UnsavedChangesGate
}) {
  const assetIndicatorPosition = getAssetIndicatorPosition(job)
  const assetBaseMeasurementUnit =
    job.assetSnapshot?.baseMeasurementUnit ?? null
  const {
    displayUnitFor,
    convertValueToDisplayUnit,
    convertCanonicalValueToDisplayUnit,
  } = useAssetUnitConversion(assetBaseMeasurementUnit)

  // The worksheet as the server saved it: the one loader the board's submit
  // check judges too, so both read the same values.
  const [initialValues] = useState(() => executionInitialValues(job))
  const [formData, setFormData] = useState<Record<string, unknown>>(
    initialValues.formData,
  )
  const [selectedStandardIds, setSelectedStandardIds] = useState<number[]>(
    initialValues.selectedStandardIds,
  )
  // What the last draft save answered about standards the job carries that are
  // no longer valid: the save went through, the submit will refuse.
  const [standardWarnings, setStandardWarnings] = useState<
    JobExecutionWarning[]
  >([])
  const [environment, setEnvironment] = useState<{
    temperature: number | null
    humidity: number | null
    pressure: number | null
  }>(initialValues.environment)
  const [calibrationLocation, setCalibrationLocation] =
    useState<CalibrationLocationSnapshot>(initialValues.calibrationLocation)
  const [calibrationPhases, setCalibrationPhases] =
    useState<CalibrationPhaseSnapshot>(initialValues.calibrationPhases)
  const [sectionsOpen, setSectionsOpen] = useState({
    standards: false,
    location: true,
    environment: true,
    data: true,
    results: true,
    validations: true,
    debug: false,
  })
  const [performedAt, setPerformedAt] = useState<string>(
    initialValues.performedAt,
  )
  const [backdateReason, setBackdateReason] = useState(
    initialValues.backdateReason,
  )
  // The execution date follows the cloud's submit rules (not in the future, a
  // reason beyond 7 days back); see parseExecutionPerformedAt in ./forms.
  // Deliberate live-clock read: the rules are measured against the real clock
  // at the moment the technician submits, not a value frozen at mount. This
  // project does not run React Compiler, so nothing memoizes it.
  // oxlint-disable-next-line react/purity
  const performedAtState = parseExecutionPerformedAt(
    { date: performedAt, backdateReason },
    new Date(),
  )
  // ISO/IEC 17025 §7.8.2.1(n) — printed on the certificate when filled.
  const [methodDeviations, setMethodDeviations] = useState(
    initialValues.methodDeviations,
  )

  // --- Unsaved-readings protection -----------------------------------------
  // Everything the technician can type, as one comparable value. Dirty is
  // derived from it (current vs last saved/loaded), never tracked by effects.
  const currentValues = useMemo(
    (): ExecutionFormValues => ({
      formData,
      selectedStandardIds,
      environment,
      calibrationLocation,
      calibrationPhases,
      performedAt,
      backdateReason,
      methodDeviations,
    }),
    [
      formData,
      selectedStandardIds,
      environment,
      calibrationLocation,
      calibrationPhases,
      performedAt,
      backdateReason,
      methodDeviations,
    ],
  )
  // The values last loaded from / saved to the server; the first render's
  // values are exactly what was loaded from the job.
  const [savedValues, setSavedValues] = useState(currentValues)
  const isDirty = useMemo(
    () => isExecutionFormDirty(currentValues, savedValues),
    [currentValues, savedValues],
  )
  const draftKey = useMemo(
    () => (isDirty ? hashExecutionValues(currentValues) : 'clean'),
    [currentValues, isDirty],
  )
  const scope = useMemo(
    () => (draftScope ? { ...draftScope, jobId: String(job.id) } : null),
    [draftScope, job.id],
  )
  const serverUpdatedAt = job.updatedAt ?? null
  // A local draft newer than the server's data is offered, never auto-applied.
  const [draftOffer, setDraftOffer] = useState<ExecutionFormValues | null>(
    () =>
      scope && isExecutionEditable(job.status)
        ? resolveExecutionDraftOffer({
            scope,
            baseline: currentValues,
            serverUpdatedAt,
          })
        : null,
  )
  // Set right before this page navigates itself away after a save/submit, since
  // the render that clears the dirt has not committed when navigate() runs.
  const leaveAllowed = useRef(false)

  const restoreDraft = () => {
    if (!draftOffer) return
    setFormData(draftOffer.formData)
    setSelectedStandardIds(draftOffer.selectedStandardIds)
    setEnvironment(draftOffer.environment)
    setCalibrationLocation(draftOffer.calibrationLocation)
    setCalibrationPhases(draftOffer.calibrationPhases)
    setPerformedAt(draftOffer.performedAt)
    setBackdateReason(draftOffer.backdateReason)
    setMethodDeviations(draftOffer.methodDeviations)
    setDraftOffer(null)
  }
  const discardDraft = () => {
    if (scope) clearExecutionDraft(scope)
    setDraftOffer(null)
  }
  // Keep the readings recoverable even though the debounce has not fired.
  const flushDraftBeforeLeaving = () => {
    if (scope) {
      writeExecutionDraft({
        scope,
        values: currentValues,
        baseUpdatedAt: serverUpdatedAt,
      })
    }
  }

  const setSectionOpen =
    (section: keyof typeof sectionsOpen) => (open: boolean) =>
      setSectionsOpen((s) => ({ ...s, [section]: open }))

  // The last save THIS session made, and where it landed. Nothing on open:
  // the job's `updatedAt` moves on any write (assignment, a status move, a
  // sync), so it never stands in for "the readings were saved", and the job
  // carries no separate execution-save time.
  const saveTarget = useBenchSaveTarget()
  const [lastSave, setLastSave] = useState<BenchLastSave | null>(null)
  const recordSave = (values: ExecutionFormValues) => {
    setSavedValues(values)
    setLastSave({ at: new Date(), target: saveTarget })
  }

  // The submission hook cannot write the ref it is handed (hook arguments are
  // read-only), so the form hands it this instead.
  const allowLeave = () => {
    leaveAllowed.current = true
  }

  const {
    assetSpecFields,
    manualFields,
    phaseBlocks,
    displayManualFields,
    displayAssetSpecFields,
    displayAssetSpecifications,
    hasMassCompositionColumns,
    eccentricityFields,
    eccentricityIndicatorVariant,
    selectedIndicatorPosition,
  } = useExecutionFieldModel({
    job,
    assetBaseMeasurementUnit,
    assetIndicatorPosition,
  })

  const {
    parsedFormData,
    missingAssetSpecFields,
    selectedStandardsMissingCertificatePdf,
    context,
    officialExecution,
    officialDiagnosticCount,
    resultsSource,
    activeCalculationFormulas,
    formulaResults,
    displayedFormulaResults,
    validationResults,
    certifiedValueOptions,
    massCompositionOptions,
    standardCertifiedValueOptions,
  } = useExecutionCalculation({
    job,
    engine,
    standardsData,
    formData,
    selectedStandardIds,
    environment,
    calibrationPhases,
    assetBaseMeasurementUnit,
    assetSpecFields,
    manualFields,
    displayManualFields,
    displayAssetSpecifications,
    convertValueToDisplayUnit,
    displayUnitFor,
    unsavedEdits: isDirty,
  })

  const updateField = useCallback(
    (key: string, value: unknown) => {
      setFormData((prev) => ({ ...prev, [key]: value }))
    },
    [setFormData],
  )

  const updateCalibrationPhase = useCallback(
    (
      blockKey: string,
      patch: Partial<CalibrationPhaseSnapshot['blocks'][string]>,
    ) => {
      setCalibrationPhases((prev) => ({
        ...prev,
        blocks: {
          ...prev.blocks,
          [blockKey]: {
            mode: prev.blocks[blockKey]?.mode ?? DEFAULT_PHASE_MODE,
            reason: prev.blocks[blockKey]?.reason ?? null,
            ...patch,
          },
        },
      }))
    },
    [setCalibrationPhases],
  )

  const envWarnings = useMemo(
    () => buildEnvironmentWarnings({ environment, envLimits }),
    [environment, envLimits],
  )

  const { missingNotPerformedPhaseReasons, saveMutation, submitMutation } =
    useExecutionSubmission({
      jobId,
      conflictReturn,
      scope,
      allowLeave,
      selectedStandardIds,
      parsedFormData,
      formulaResults,
      environment,
      calibrationLocation,
      calibrationPhases,
      phaseBlocks,
      methodDeviations,
      performedAtState,
      setSavedValues: recordSave,
      setStandardWarnings,
    })

  const staleStandardItems = standardWarningItems(
    standardWarnings,
    selectedStandardIds,
  )

  const toggleStandard = (standardId: number) => {
    setSelectedStandardIds((prev) =>
      prev.includes(standardId)
        ? prev.filter((id) => id !== standardId)
        : [...prev, standardId],
    )
  }

  const { requiresBackdateReason, backdateDays } = performedAtState
  const isPerformedDateValid = performedAtState.field !== 'performedAt'
  const isBackdateReasonSatisfied = performedAtState.field !== 'backdateReason'

  // One source for the submit button, the reason next to it and the bar's
  // counter (date + location + required readings).
  const submitGate = executionSubmitGate({
    manualFields,
    formData,
    calibrationPhases,
    missingAssetSpecFields,
    calibrationLocation,
    missingNotPerformedPhaseReasons,
    performedAt,
    performedAtField: performedAtState.field,
  })
  const { canSubmit } = submitGate

  const isEditable = isExecutionEditable(job.status)
  const submitted = !isEditable && job.status !== 'CANCELED'
  const { requiredFields, completedRequiredFields } = summarizeRequiredFields(
    manualFields,
    formData,
    calibrationPhases,
  )
  const environmentStatus = getEnvironmentStatus(
    envWarnings.length,
    environment,
    envLimits,
  )
  const environmentDone = isEnvironmentStepComplete({
    environment,
    envLimits,
    envWarningCount: envWarnings.length,
  })
  const environmentSummary = formatEnvironmentSummary(environment)
  const assetSpecSummaryItems = buildAssetSpecSummaryItems({
    displayAssetSpecFields,
    job,
    convertCanonicalValueToDisplayUnit,
  })
  const methodFieldContext: ExecuteMethodFieldContext = {
    formData,
    calibrationPhases,
    isEditable,
    updateField,
    updateCalibrationPhase,
    certifiedValueOptions,
    massCompositionOptions,
    standardCertifiedValueOptions,
    displayAssetSpecifications,
    assetBaseMeasurementUnit,
    selectedIndicatorPosition,
  }

  // --- Bench: points, steps, gating, live result ---------------------------
  const navigate = useNavigate()
  // Deliberate live-clock read, as for the execution date above.
  // oxlint-disable-next-line react/purity
  const now = new Date()

  const pointGroups = benchPointGroups({
    fields: displayManualFields,
    formData,
    calibrationPhases,
    missingPhaseReasons: missingNotPerformedPhaseReasons,
  })
  const pointList = pointGroups.flatMap((group) =>
    Array.from({ length: group.total }, (_, rowIndex) => ({
      fieldKey: group.fieldKey,
      rowIndex,
    })),
  )
  const scalarRequired = requiredFields.filter(
    (field) => field.type !== 'table',
  )
  const scalarReadings =
    scalarRequired.length > 0
      ? {
          done: completedRequiredFields.filter(
            (field) => field.type !== 'table',
          ).length,
          total: scalarRequired.length,
        }
      : null

  // The row the grid reports as focused; until then, the first point.
  const [reportedPoint, setReportedPoint] = useState<BenchActivePoint | null>(
    null,
  )
  const [currentStepId, setCurrentStepId] = useState<string | null>(null)
  const activePoint =
    pointList.find((point) => isSameBenchPoint(point, reportedPoint)) ??
    pointList[0] ??
    null
  const activePointIndex = activePoint
    ? pointList.findIndex((point) => isSameBenchPoint(point, activePoint))
    : -1
  const reportActivePoint = useCallback((point: BenchActivePoint) => {
    setReportedPoint((previous) =>
      isSameBenchPoint(previous, point) ? previous : point,
    )
    setCurrentStepId(readingsStepId(point.fieldKey))
  }, [])
  const activeField = activePoint
    ? displayManualFields.find((field) => field.key === activePoint.fieldKey)
    : undefined
  const activeGroup = activePoint
    ? pointGroups.find((group) => group.fieldKey === activePoint.fieldKey)
    : undefined
  const decisionRuleKind = decisionRuleKindOf(job.methodSnapshot)
  const decisionRuleText =
    decisionRuleStatementOf(job.methodSnapshot) ??
    (decisionRuleKind
      ? translateUiText(DECISION_RULE_LABELS[decisionRuleKind])
      : null)
  const readout = activePoint
    ? benchPointReadout({
        point: activePoint,
        field: activeField,
        rows: toRecordArray(formData[activePoint.fieldKey]),
        formulas: activeCalculationFormulas,
        results: displayedFormulaResults,
        displayUnitFor,
        decisionRule: decisionRuleKind,
      })
    : null

  const savedStandardProblems = savedStandardWarnings({
    selectedStandardIds,
    snapshot: job.standardsSnapshot ?? null,
    activeStandards: standardsData,
    // The bench's list may be paged: never call a standard missing from it.
    activeListComplete: false,
    performedAt: performedAtState.instant
      ? new Date(performedAtState.instant)
      : null,
    now,
  })
  const problemStandardIds = new Set([
    ...staleStandardItems.map((item) => item.standardId),
    ...savedStandardProblems.map((warning) =>
      Number(warning.id.replace('standard-', '')),
    ),
  ])
  const standardsInUse: BenchStandardInUse[] = selectedStandardIds.flatMap(
    (standardId) => {
      const standard = standardsData.find((item) => item.id === standardId)
      const snapshot = job.standardsSnapshot?.find(
        (item) => Number(item.id) === standardId,
      )
      if (!standard && !snapshot) return []
      return [
        {
          id: standardId,
          name: standard?.name ?? snapshot?.name ?? `#${standardId}`,
          certificateNumber:
            standard?.certificateNumber ?? snapshot?.certificateNumber ?? '',
          validThrough:
            standard?.nextCalibrationDate ||
            (snapshot ? snapshotValidThrough(snapshot) : null),
          problem: problemStandardIds.has(standardId) ? 'not_accepted' : null,
        },
      ]
    },
  )

  const resultAwaitingCount = activeCalculationFormulas.filter((formula) => {
    const result = displayedFormulaResults[formula.outputKey]
    return result ? isAwaitingInputResult(result) : false
  }).length
  const formulaAlertCount = benchWorksheetWarnings({
    envWarnings: [],
    validationResults,
    formulaResults,
    formulas: activeCalculationFormulas,
  }).length

  const steps = buildBenchSteps(
    {
      isEditable,
      performedAt,
      performedAtField: performedAtState.field,
      locationDone:
        validateCalibrationLocationForSubmit(calibrationLocation) === null,
      selectedStandardCount: selectedStandardIds.length,
      standardProblemCount: problemStandardIds.size,
      missingAssetSpecCount: missingAssetSpecFields.length,
      environment: {
        done: environmentDone,
        warnings: envWarnings,
        summary: environmentSummary,
      },
      pointGroups,
      scalarReadings,
      result: {
        formulaCount: activeCalculationFormulas.length,
        awaitingCount: resultAwaitingCount,
        alertCount: formulaAlertCount,
      },
      canSubmit,
      blockedReason: submitGate.blockedReason,
      submitted,
    },
    currentStepId,
  )

  const checklistAlerts = benchWorksheetWarnings({
    envWarnings,
    validationResults,
    formulaResults,
    formulas: activeCalculationFormulas,
  })
  const gateSummary = benchGateSummary({
    pointGroups,
    scalarReadings,
    environmentDone,
    environmentWarningCount: envWarnings.length,
    selectedStandardCount: selectedStandardIds.length,
    standardProblemCount: problemStandardIds.size,
    // The alerts the checklist lists, one for one. A missing "not performed"
    // reason is a submit blocker (the gate refuses it), listed and counted
    // there, never also as an alert.
    alertCount: checklistAlerts.length,
  })

  const [checklistOpen, setChecklistOpen] = useState(false)
  const [resultSheetOpen, setResultSheetOpen] = useState(false)
  const checklistBlockers = benchSubmitChecklist({
    performedAt,
    performedAtField: performedAtState.field,
    missingAssetSpecLabels: missingAssetSpecFields.map((field) => field.label),
    locationDone:
      validateCalibrationLocationForSubmit(calibrationLocation) === null,
    missingPhaseReasons: missingNotPerformedPhaseReasons,
    pointGroups,
    fields: displayManualFields,
    formData,
    calibrationPhases,
  })
  const checklistRefusals: BenchChecklistItem[] = [
    ...staleStandardItems.map((item) => ({
      id: `stale-${item.standardId}`,
      label: item.message,
      target: {
        kind: 'step' as const,
        stepId: BENCH_STEP.preparation,
        elementId: BENCH_ELEMENT.standards,
      },
    })),
    ...savedStandardProblems
      .filter(
        (warning) =>
          !staleStandardItems.some(
            (item) => `standard-${item.standardId}` === warning.id,
          ),
      )
      .map((warning) => ({
        id: warning.id,
        label: warning.message,
        target: {
          kind: 'step' as const,
          stepId: BENCH_STEP.preparation,
          elementId: BENCH_ELEMENT.standards,
        },
      })),
  ]

  // Open the section a step lives in, then move there once it has rendered.
  const openSectionsFor = (stepId: string, elementId?: string) => {
    if (stepId === BENCH_STEP.environment) setSectionOpen('environment')(true)
    if (stepId === BENCH_STEP.result) setSectionOpen('results')(true)
    if (elementId === BENCH_ELEMENT.standards) {
      setSectionOpen('standards')(true)
    }
    if (elementId === BENCH_ELEMENT.location) setSectionOpen('location')(true)
    if (stepId === BENCH_STEP.readings || fieldKeyOfStep(stepId) !== null) {
      setSectionOpen('data')(true)
    }
  }
  const goToStep = (stepId: string) => {
    setCurrentStepId(stepId)
    setResultSheetOpen(false)
    if (stepId === BENCH_STEP.submit) {
      setChecklistOpen(true)
      return
    }
    openSectionsFor(stepId)
    const fieldKey = fieldKeyOfStep(stepId)
    afterRender(() => {
      if (fieldKey !== null) {
        const group = pointGroups.find((item) => item.fieldKey === fieldKey)
        const row = group?.firstIncompleteRow ?? (group?.total ? 0 : null)
        if (row !== null && row !== undefined) {
          setReportedPoint({ fieldKey, rowIndex: row })
        }
        focusBenchPoint(fieldKey, row ?? null)
        return
      }
      focusBenchElement(stepElementId(stepId))
    })
  }

  const jumpTo = (item: BenchChecklistItem) => {
    const { target } = item
    if (target.kind === 'point') {
      setCurrentStepId(readingsStepId(target.fieldKey))
      setSectionOpen('data')(true)
      afterRender(() => {
        if (target.rowIndex !== null) {
          setReportedPoint({
            fieldKey: target.fieldKey,
            rowIndex: target.rowIndex,
          })
        }
        focusBenchPoint(target.fieldKey, target.rowIndex)
      })
      return
    }
    setCurrentStepId(target.stepId)
    openSectionsFor(target.stepId, target.elementId)
    afterRender(() => focusBenchElement(target.elementId))
  }

  const moveToPoint = (index: number) => {
    const point = pointList[index]
    if (!point) return
    setReportedPoint(point)
    setCurrentStepId(readingsStepId(point.fieldKey))
    setSectionOpen('data')(true)
    afterRender(() => focusBenchPoint(point.fieldKey, point.rowIndex))
  }

  const exitBench = () => {
    void navigate({ to: '/dashboard/jobs/$id', params: { id: jobId } })
  }

  const resultRail = (
    <BenchResultRail
      readout={readout}
      pointCount={activeGroup?.total ?? 0}
      hasPoints={pointList.length > 0}
      decisionRule={decisionRuleText}
      criteria={validationResults}
      standards={standardsInUse}
      environment={{ summary: environmentSummary, warnings: envWarnings }}
    />
  )

  return (
    <BenchActivePointProvider
      fieldKey={activePoint?.fieldKey ?? null}
      rowIndex={activePoint?.rowIndex ?? null}
      onReport={reportActivePoint}
    >
      <ExecutionDraftSync
        key={`${draftKey}:${draftOffer !== null}`}
        scope={scope}
        values={currentValues}
        dirty={isDirty}
        suspended={draftOffer !== null}
        baseUpdatedAt={serverUpdatedAt}
      />
      <ExecutionNavigationGuard
        Gate={UnsavedChangesGate}
        shouldBlock={() => {
          // The permission a save/submit grants is for ONE navigation, the one
          // it starts: consumed here, so a later navigation (after that one
          // was cancelled, or the next edit) is guarded again.
          if (leaveAllowed.current) {
            leaveAllowed.current = false
            return false
          }
          return isDirty
        }}
        draftKept={scope !== null}
        onBeforeLeave={flushDraftBeforeLeaving}
      />
      <ExecutionDraftRestoreDialog
        open={draftOffer !== null}
        onRestore={restoreDraft}
        onDiscard={discardDraft}
      />
      <FocusShell
        onExit={exitBench}
        exitLabel={t({ message: 'Sair', context: 'leave the bench' })}
        // Under `lg`: the result rail is a bottom sheet and the step header
        // stays at the top of the work while it scrolls.
        className="grid-cols-1 [&_[data-slot=focus-shell-aside]]:max-lg:hidden [&_[data-slot=focus-shell-rail-mobile]]:sticky [&_[data-slot=focus-shell-rail-mobile]]:top-0 [&_[data-slot=focus-shell-rail-mobile]]:z-10 [&_[data-slot=focus-shell-rail-mobile]]:bg-background"
        title={
          <div className="flex min-w-0 flex-wrap items-center gap-x-5 gap-y-1">
            <nav
              aria-label={t`Trilha`}
              className="flex items-center gap-1.5 text-sm max-sm:hidden"
            >
              <Link
                to="/dashboard/jobs"
                className="text-muted-foreground outline-none hover:text-foreground focus-visible:underline"
              >
                <Trans>Calibrações</Trans>
              </Link>
              <span aria-hidden className="text-muted-foreground/64">
                /
              </span>
            </nav>
            <h1 className="font-mono font-semibold text-sm tabular-nums">
              {job.jobId}
            </h1>
            <BenchMetaStrip
              job={job}
              point={
                activePoint && activeGroup
                  ? { index: activePoint.rowIndex, total: activeGroup.total }
                  : null
              }
              environmentSummary={environmentSummary}
            />
          </div>
        }
        status={
          <BenchSaveState
            isDirty={isDirty}
            isSaving={saveMutation.isPending}
            lastSave={lastSave}
            draftKept={scope !== null && isEditable}
          />
        }
        actions={
          isEditable ? undefined : (
            <Badge variant="outline">
              <Trans>Somente leitura</Trans>
            </Badge>
          )
        }
        rail={<BenchStepRail steps={steps} onSelect={goToStep} />}
        railMobile={
          <BenchStepHeader
            steps={steps}
            selectedId={currentStepId}
            onSelect={goToStep}
          />
        }
        aside={resultRail}
        asideLabel={t`Resultado ao vivo`}
        bottomBar={
          <BenchGateBar
            recordCode={job.jobId}
            summary={gateSummary}
            isEditable={isEditable}
            canSubmit={canSubmit}
            blockedReason={submitGate.blockedReason}
            saveDisabled={missingAssetSpecFields.length > 0}
            isSaving={saveMutation.isPending}
            isSubmitting={submitMutation.isPending}
            onSave={() => saveMutation.mutate(currentValues)}
            onSubmit={() => submitMutation.mutate(currentValues)}
            onOpenChecklist={() => setChecklistOpen(true)}
            pointNav={
              pointList.length > 1
                ? {
                    onPrevious:
                      activePointIndex > 0
                        ? () => moveToPoint(activePointIndex - 1)
                        : null,
                    onNext:
                      activePointIndex < pointList.length - 1
                        ? () => moveToPoint(activePointIndex + 1)
                        : null,
                  }
                : null
            }
            onOpenResult={
              pointList.length > 0 ? () => setResultSheetOpen(true) : null
            }
          />
        }
      >
        <div className="mx-auto flex w-full max-w-6xl flex-col gap-6">
          <SyncConflictReturnNotice search={conflictReturn} />

          {/* Preparação: the instrument, the date, the standards, the place */}
          <div
            id={stepElementId(BENCH_STEP.preparation)}
            tabIndex={-1}
            className="flex scroll-mt-4 flex-col gap-4 outline-none"
          >
            <BenchInstrumentSummary
              job={job}
              assetSpecSummaryItems={assetSpecSummaryItems}
              missingAssetSpecFields={missingAssetSpecFields}
            />
            <div
              id={BENCH_ELEMENT.date}
              tabIndex={-1}
              className="scroll-mt-4 outline-none"
            >
              <ExecuteCalibrationDateCard
                complete={
                  performedAt !== '' &&
                  isPerformedDateValid &&
                  isBackdateReasonSatisfied
                }
                performedAt={performedAt}
                requiresBackdateReason={requiresBackdateReason}
                backdateDays={backdateDays}
                backdateReason={backdateReason}
                methodDeviations={methodDeviations}
                isEditable={isEditable}
                onPerformedAtChange={setPerformedAt}
                onBackdateReasonChange={setBackdateReason}
                onMethodDeviationsChange={setMethodDeviations}
              />
            </div>

            {/* A standard the job carries went stale: the save kept the readings */}
            {staleStandardItems.length > 0 && (
              <ExecuteStaleStandardsAlert
                items={staleStandardItems}
                isEditable={isEditable}
                onRemove={toggleStandard}
              />
            )}

            <div
              id={BENCH_ELEMENT.standards}
              tabIndex={-1}
              className="scroll-mt-4 outline-none"
            >
              <ExecuteStandardsCard
                complete={selectedStandardIds.length > 0}
                open={sectionsOpen.standards}
                onOpenChange={setSectionOpen('standards')}
                hasMassCompositionColumns={hasMassCompositionColumns}
                selectedStandardIds={selectedStandardIds}
                selectedStandardsMissingCertificatePdf={
                  selectedStandardsMissingCertificatePdf
                }
                standardsData={standardsData}
                onToggleStandard={toggleStandard}
                convertValueToDisplayUnit={convertValueToDisplayUnit}
                displayUnitFor={displayUnitFor}
              />
            </div>

            <div
              id={BENCH_ELEMENT.location}
              tabIndex={-1}
              className="scroll-mt-4 outline-none"
            >
              <ExecuteLocationCard
                complete={
                  validateCalibrationLocationForSubmit(calibrationLocation) ===
                  null
                }
                open={sectionsOpen.location}
                onOpenChange={setSectionOpen('location')}
                job={job}
                calibrationLocation={calibrationLocation}
                setCalibrationLocation={setCalibrationLocation}
              />
            </div>
          </div>

          {/* Condições ambientais */}
          <div
            id={stepElementId(BENCH_STEP.environment)}
            tabIndex={-1}
            className="scroll-mt-4 outline-none"
          >
            <ExecuteEnvironmentCard
              complete={environmentDone}
              open={sectionsOpen.environment}
              onOpenChange={setSectionOpen('environment')}
              envWarnings={envWarnings}
              envLimits={envLimits}
              environment={environment}
              setEnvironment={setEnvironment}
              isEditable={isEditable}
            />
          </div>

          {/* Leituras: one wrapper per table (`data-bench-field-wrapper`) */}
          <div
            id={stepElementId(BENCH_STEP.readings)}
            tabIndex={-1}
            className="scroll-mt-4 outline-none"
          >
            <ExecuteMeasurementCard
              complete={
                requiredFields.length > 0 &&
                completedRequiredFields.length >= requiredFields.length
              }
              open={sectionsOpen.data}
              onOpenChange={setSectionOpen('data')}
              job={job}
              manualFieldCount={manualFields.length}
              eccentricityFieldCount={eccentricityFields.length}
              selectedIndicatorPosition={selectedIndicatorPosition}
              eccentricityIndicatorVariant={eccentricityIndicatorVariant}
            >
              {displayManualFields.map((field) =>
                renderExecuteMethodField(field, methodFieldContext),
              )}
            </ExecuteMeasurementCard>
          </div>

          {/* Resultado: every formula, the criteria, the audit pins */}
          <div
            id={stepElementId(BENCH_STEP.result)}
            tabIndex={-1}
            className="flex scroll-mt-4 flex-col gap-4 outline-none"
          >
            <ExecuteResultsCard
              open={sectionsOpen.results}
              onOpenChange={setSectionOpen('results')}
              activeCalculationFormulas={activeCalculationFormulas}
              resultsSource={resultsSource}
              displayedFormulaResults={displayedFormulaResults}
              displayUnitFor={displayUnitFor}
            />
            <ExecuteValidationsCard
              open={sectionsOpen.validations}
              onOpenChange={setSectionOpen('validations')}
              validationResults={validationResults}
            />
            {officialExecution ? (
              <ExecuteOfficialExecutionCard
                officialExecution={officialExecution}
                officialDiagnosticCount={officialDiagnosticCount}
              />
            ) : null}
            <ExecuteCalculationContextCard
              open={sectionsOpen.debug}
              onOpenChange={setSectionOpen('debug')}
              context={context}
            />
          </div>
          <p className="sr-only" aria-live="polite">
            {environmentAnnouncement(environmentStatus)}
          </p>
        </div>
      </FocusShell>

      <BenchSubmitChecklist
        open={checklistOpen}
        onOpenChange={setChecklistOpen}
        blockers={checklistBlockers}
        refusals={checklistRefusals}
        incompletePoints={benchIncompletePoints(pointGroups)}
        alerts={checklistAlerts}
        progress={{ done: submitGate.done, total: submitGate.total }}
        onJump={jumpTo}
      />

      <Sheet open={resultSheetOpen} onOpenChange={setResultSheetOpen}>
        <SheetPopup side="bottom" className="max-h-[85dvh] max-w-[100vw]">
          <SheetHeader>
            <SheetTitle>
              <Trans>Resultado ao vivo</Trans>
            </SheetTitle>
          </SheetHeader>
          {/* A plain vertical scroller: text wraps to the sheet's width. */}
          <div className="min-h-0 overflow-y-auto px-6 pt-1 pb-[max(1.5rem,env(safe-area-inset-bottom))]">
            {resultRail}
          </div>
        </SheetPopup>
      </Sheet>
    </BenchActivePointProvider>
  )
}

/** "Ambiente registrado.", read out when the conditions' state changes. */
function environmentAnnouncement(environmentStatus: string) {
  const status = environmentStatus.toLowerCase()
  return t`Ambiente ${status}.`
}

/** Run after the next paint: a section opened now has rendered by then. */
function afterRender(run: () => void) {
  requestAnimationFrame(() => requestAnimationFrame(run))
}

/** The element a step scrolls to. */
function stepElementId(stepId: string) {
  return `bench-step-${stepId}`
}

/** "20,1 °C · 48 %UR · 1013 hPa", the conditions recorded so far. */
function formatEnvironmentSummary(
  environment: ExecutionFormValues['environment'],
): string | null {
  const parts = [
    environment.temperature != null
      ? `${formatCalibrationValue(environment.temperature)} °C`
      : null,
    environment.humidity != null
      ? humidityText(formatCalibrationValue(environment.humidity))
      : null,
    environment.pressure != null
      ? `${formatCalibrationValue(environment.pressure)} hPa`
      : null,
  ].filter((part): part is string => part !== null)
  return parts.length > 0 ? parts.join(' · ') : null
}

function humidityText(humidity: string) {
  return t`${humidity} %UR`
}

/**
 * The validity the job's standards snapshot froze, when it carries one (the
 * snapshot contract has `nextCalibrationDate`; the bench's type predates it).
 */
function snapshotValidThrough(snapshot: StandardSnapshotItem): string | null {
  return 'nextCalibrationDate' in snapshot &&
    typeof snapshot.nextCalibrationDate === 'string' &&
    snapshot.nextCalibrationDate !== ''
    ? snapshot.nextCalibrationDate
    : null
}
