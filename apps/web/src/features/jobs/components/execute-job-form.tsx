import type { JobExecutionWarning } from '@calibra-facil/contracts'
import { useCallback, useMemo, useRef, useState } from 'react'
import { plural, t } from '@lingui/core/macro'
import { CalendarIcon, FilePenLineIcon, MapPinIcon } from 'lucide-react'
import {
  EnvironmentalConditionsIcon,
  ReferenceStandardIcon,
} from '@calibra-facil/ui/metrology-icons'
import { formatCalendarDate } from '@calibra-facil/shared/format'
import { Trans } from '@lingui/react/macro'
import { useNavigate } from '@tanstack/react-router'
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
import type { MethodEvaluator } from '@/features/methods/runtime/method-engine'
import { type SyncConflictReturnSearch } from '@/runtime/sync-conflict-return-search'
import { SyncConflictReturnNotice } from '@/runtime/sync-conflict-return'
import {
  buildEnvironmentWarnings,
  DEFAULT_PHASE_MODE,
  getAssetIndicatorPosition,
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
import { EccentricityIndicator } from '@/components/eccentricity-indicator'
import {
  renderExecuteMethodField,
  type ExecuteMethodFieldContext,
} from './execute-method-field'
import {
  ExecuteOfficialExecutionCard,
  ExecuteResultsCard,
  ExecuteValidationsCard,
  ExecuteCalculationDetailsCard,
} from './execute-results-panels'
import {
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
  decisionRuleStatementOf,
  fieldKeyOfStep,
  type BenchChecklistItem,
} from '../bench/bench-model'
import { decisionRuleKindOf } from '@calibra-facil/shared/decision-rule'
import {
  BenchInstrumentSummary,
  BenchSaveState,
  useBenchSaveTarget,
  type BenchLastSave,
} from '../bench/bench-header'
import {
  BenchSetupPills,
  type BenchPill,
  type BenchPillId,
} from '../bench/bench-setup-pills'
import { ExecuteSectionAs } from './execute-section'
import { KeyboardShortcuts } from '@calibra-facil/ui/shortcuts'
import { methodVariableGlossary } from '@/features/methods/variable-glossary'
import { BENCH_SAVE_SHORTCUT } from '../bench/bench-save-shortcut'
import {
  BenchResultRail,
  type BenchStandardInUse,
} from '../bench/bench-result-rail'
import { BenchGateBar, BenchSubmitChecklist } from '../bench/bench-gate-bar'

export function ExecuteJobForm({
  job,
  standardsData,
  envLimits,
  evaluator,
  jobId,
  conflictReturn,
  draftScope,
  UnsavedChangesGate,
}: {
  job: JobData
  standardsData: Array<ReferenceStandard>
  envLimits: EffectiveLimits | null
  evaluator: MethodEvaluator
  jobId: string
  conflictReturn: SyncConflictReturnSearch
  draftScope: ExecutionDraftOwner | null
  UnsavedChangesGate: UnsavedChangesGate
}) {
  const assetIndicatorPosition = getAssetIndicatorPosition(job)
  const assetBaseMeasurementUnit =
    job.assetSnapshot?.baseMeasurementUnit ?? null
  const { displayUnitFor, convertValueToDisplayUnit } = useAssetUnitConversion(
    assetBaseMeasurementUnit,
  )

  const [initialValues] = useState(() => executionInitialValues(job))
  const [formData, setFormData] = useState<Record<string, unknown>>(
    initialValues.formData,
  )
  const [selectedStandardIds, setSelectedStandardIds] = useState<number[]>(
    initialValues.selectedStandardIds,
  )
  const [standardWarnings, setStandardWarnings] = useState<
    JobExecutionWarning[]
  >([])
  const [environment, setEnvironment] = useState<{
    temperature: string | null
    humidity: string | null
    pressure: string | null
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
    results: false,
    validations: false,
    debug: false,
  })
  const [performedAt, setPerformedAt] = useState<string>(
    initialValues.performedAt,
  )
  const [backdateReason, setBackdateReason] = useState(
    initialValues.backdateReason,
  )
  // oxlint-disable-next-line react/purity
  const performedAtState = parseExecutionPerformedAt(
    { date: performedAt, backdateReason },
    new Date(),
  )
  const [methodDeviations, setMethodDeviations] = useState(
    initialValues.methodDeviations,
  )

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

  const saveTarget = useBenchSaveTarget()
  const [lastSave, setLastSave] = useState<BenchLastSave | null>(null)
  const recordSave = (values: ExecutionFormValues) => {
    setSavedValues(values)
    setLastSave({ at: new Date(), target: saveTarget })
  }

  const allowLeave = () => {
    leaveAllowed.current = true
  }

  const {
    assetSpecFields,
    manualFields,
    phaseBlocks,
    displayManualFields,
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
    compiledMethodMissing,
    execution,
    calculating,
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
    evaluator,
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

  const navigate = useNavigate()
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

  const [reportedPoint, setReportedPoint] = useState<BenchActivePoint | null>(
    null,
  )
  const [openPill, setOpenPill] = useState<BenchPillId | null>(null)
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

  const openSectionsFor = (stepId: string, elementId?: string) => {
    if (stepId === BENCH_STEP.environment) setOpenPill('environment')
    if (elementId === BENCH_ELEMENT.date) setOpenPill('date')
    if (stepId === BENCH_STEP.result) setSectionOpen('results')(true)
    if (elementId === BENCH_ELEMENT.standards) setOpenPill('standards')
    if (elementId === BENCH_ELEMENT.location) setOpenPill('location')
    if (stepId === BENCH_STEP.readings || fieldKeyOfStep(stepId) !== null) {
      setSectionOpen('data')(true)
    }
  }
  const jumpTo = (item: BenchChecklistItem) => {
    const { target } = item
    if (target.kind === 'point') {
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
    openSectionsFor(target.stepId, target.elementId)
    afterRender(() => focusBenchElement(target.elementId))
  }

  const moveToPoint = (index: number) => {
    const point = pointList[index]
    if (!point) return
    setReportedPoint(point)
    setSectionOpen('data')(true)
    afterRender(() => focusBenchPoint(point.fieldKey, point.rowIndex))
  }

  const exitBench = () => {
    void navigate({ to: '/dashboard/jobs/$id', params: { id: jobId } })
  }

  const firstStandard = standardsInUse[0]
  const moreStandards = standardsInUse.length - 1
  const standardName = firstStandard?.name ?? ''
  const dateDone =
    performedAt !== '' && isPerformedDateValid && isBackdateReasonSatisfied
  const performedDay = performedAt ? formatCalendarDate(performedAt) : ''
  const locationDone =
    validateCalibrationLocationForSubmit(calibrationLocation) === null
  const methodName = job.methodSnapshot.methodName
  const pointTotal = Math.max(0, ...pointGroups.map((group) => group.total))
  const methodLine =
    pointTotal > 0
      ? plural(pointTotal, {
          0: `${methodName} · 0 pontos`,
          one: `${methodName} · # ponto`,
          other: `${methodName} · # pontos`,
        })
      : methodName
  const setupPills: BenchPill[] = [
    {
      id: 'standards',
      elementId: BENCH_ELEMENT.standards,
      icon: ReferenceStandardIcon,
      label: firstStandard
        ? moreStandards > 0
          ? t`Padrões: ${standardName} +${moreStandards}`
          : t`Padrões: ${standardName}`
        : t`Escolher padrões`,
      state:
        selectedStandardIds.length === 0
          ? 'missing'
          : problemStandardIds.size > 0
            ? 'warning'
            : 'done',
      content: (
        <>
          <ExecuteStandardsCard
            complete={selectedStandardIds.length > 0}
            open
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
        </>
      ),
    },
    {
      id: 'date',
      elementId: BENCH_ELEMENT.date,
      icon: CalendarIcon,
      label: dateDone
        ? t`Calibrada em ${performedDay}`
        : performedAt
          ? t`Revisar a data da calibração`
          : t`Definir data da calibração`,
      state: dateDone ? 'done' : 'missing',
      content: (
        <ExecuteCalibrationDateCard
          part="date"
          complete={dateDone}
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
      ),
    },
    {
      id: 'environment',
      elementId: BENCH_ELEMENT.environment,
      icon: EnvironmentalConditionsIcon,
      label: environmentSummary ?? t`Registrar o ambiente`,
      state:
        envWarnings.length > 0
          ? 'warning'
          : environmentDone
            ? 'done'
            : 'missing',
      content: (
        <div
          id={stepElementId(BENCH_STEP.environment)}
          tabIndex={-1}
          className="outline-none"
        >
          <ExecuteEnvironmentCard
            complete={environmentDone}
            open
            onOpenChange={setSectionOpen('environment')}
            envWarnings={envWarnings}
            envLimits={envLimits}
            environment={environment}
            setEnvironment={setEnvironment}
            isEditable={isEditable}
          />
        </div>
      ),
    },
    {
      id: 'location',
      elementId: BENCH_ELEMENT.location,
      icon: MapPinIcon,
      label: locationDone
        ? locationLabel(calibrationLocation.type)
        : t`Definir o local`,
      state: locationDone ? 'done' : 'missing',
      content: (
        <ExecuteLocationCard
          complete={locationDone}
          open
          onOpenChange={setSectionOpen('location')}
          job={job}
          calibrationLocation={calibrationLocation}
          setCalibrationLocation={setCalibrationLocation}
        />
      ),
    },
    {
      id: 'deviations',
      elementId: 'bench-deviations',
      icon: FilePenLineIcon,
      label: methodDeviations.trim()
        ? t`Com desvios do método`
        : t`Sem desvios do método`,
      state: methodDeviations.trim() ? 'done' : 'optional',
      content: (
        <ExecuteCalibrationDateCard
          part="deviations"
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
      ),
    },
  ]

  const resultRail = (
    <BenchResultRail
      readout={readout}
      pointCount={activeGroup?.total ?? 0}
      hasPoints={pointList.length > 0}
      decisionRule={decisionRuleText}
      criteria={validationResults}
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
      {isEditable ? (
        <KeyboardShortcuts
          shortcuts={[
            {
              id: BENCH_SAVE_SHORTCUT,
              binding: { keys: ['s'], mod: true },
              label: t`Salvar rascunho`,
              group: t`Bancada`,
              anywhere: true,
              run: () => {
                if (
                  saveMutation.isPending ||
                  submitMutation.isPending ||
                  missingAssetSpecFields.length > 0
                ) {
                  return true
                }
                saveMutation.mutate(currentValues)
                return true
              },
            },
          ]}
        />
      ) : null}
      <FocusShell
        onExit={exitBench}
        exitLabel={t({ message: 'Sair', context: 'leave the bench' })}
        className="grid-cols-1 [&_[data-slot=focus-shell-aside]]:max-lg:hidden [&_[data-slot=focus-shell-rail-mobile]]:sticky [&_[data-slot=focus-shell-rail-mobile]]:top-0 [&_[data-slot=focus-shell-rail-mobile]]:z-10 [&_[data-slot=focus-shell-rail-mobile]]:bg-background"
        title={
          <h1 className="min-w-0 truncate text-sm">
            <span className="font-medium font-mono tabular-nums">
              {job.jobId}
            </span>
            <span className="text-muted-foreground">
              {[job.assetName, job.assetTag, job.customerName]
                .filter(Boolean)
                .map((part) => ` · ${part}`)
                .join('')}
            </span>
          </h1>
        }
        status={
          isEditable ? (
            <BenchSaveState
              isDirty={isDirty}
              isSaving={saveMutation.isPending}
              lastSave={lastSave}
              draftKept={scope !== null}
            />
          ) : undefined
        }
        actions={
          isEditable ? undefined : (
            <Badge variant="outline">
              <Trans>Somente leitura</Trans>
            </Badge>
          )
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

          <div className="flex flex-col gap-3">
            <div className="flex min-w-0 flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
              <h2 className="font-semibold text-xl tracking-tight">
                <Trans>Leituras</Trans>
              </h2>
              <p className="min-w-0 text-pretty text-muted-foreground text-sm">
                {methodLine}
              </p>
            </div>
            <div
              id={stepElementId(BENCH_STEP.preparation)}
              tabIndex={-1}
              className="scroll-mt-4 outline-none"
            >
              <BenchSetupPills
                pills={setupPills}
                openId={openPill}
                onOpenChange={setOpenPill}
              />
            </div>
          </div>

          <BenchInstrumentSummary
            missingAssetSpecFields={missingAssetSpecFields}
          />

          {staleStandardItems.length > 0 ? (
            <ExecuteStaleStandardsAlert
              items={staleStandardItems}
              isEditable={isEditable}
              onRemove={toggleStandard}
            />
          ) : null}

          <div
            id={stepElementId(BENCH_STEP.readings)}
            tabIndex={-1}
            className="flex scroll-mt-4 flex-col gap-5 outline-none"
          >
            {eccentricityIndicatorVariant !== null &&
            eccentricityFields.length === 0 ? (
              <EccentricityIndicator
                value={selectedIndicatorPosition}
                variant={eccentricityIndicatorVariant}
                readOnly
              />
            ) : null}
            {displayManualFields.map((field) =>
              renderExecuteMethodField(field, methodFieldContext),
            )}
          </div>

          <div
            id={stepElementId(BENCH_STEP.result)}
            tabIndex={-1}
            className="flex scroll-mt-4 flex-col gap-1 outline-none"
          >
            <ExecuteSectionAs presentation="line">
              <ExecuteResultsCard
                open={sectionsOpen.results}
                onOpenChange={setSectionOpen('results')}
                activeCalculationFormulas={activeCalculationFormulas}
                resultsSource={resultsSource}
                displayedFormulaResults={displayedFormulaResults}
                displayUnitFor={displayUnitFor}
                compiledMethodMissing={compiledMethodMissing}
                calculating={calculating}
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
              <ExecuteCalculationDetailsCard
                open={sectionsOpen.debug}
                onOpenChange={setSectionOpen('debug')}
                execution={execution}
                formulas={activeCalculationFormulas}
                identity={evaluator.identity}
                glossary={methodVariableGlossary({
                  dataFields: manualFields,
                  formulas: activeCalculationFormulas,
                  standards: standardsData,
                })}
              />
            </ExecuteSectionAs>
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
          <div className="min-h-0 overflow-y-auto px-6 pt-1 pb-[max(1.5rem,env(safe-area-inset-bottom))]">
            {resultRail}
          </div>
        </SheetPopup>
      </Sheet>
    </BenchActivePointProvider>
  )
}

function locationLabel(type: CalibrationLocationSnapshot['type']): string {
  if (type === 'customer_site') return t`No cliente`
  if (type === 'other') return t`Outro local`
  return t`Laboratório`
}

function environmentAnnouncement(environmentStatus: string) {
  const status = environmentStatus.toLowerCase()
  return t`Ambiente ${status}.`
}

function afterRender(run: () => void) {
  requestAnimationFrame(() => requestAnimationFrame(run))
}

function stepElementId(stepId: string) {
  return `bench-step-${stepId}`
}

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

function snapshotValidThrough(snapshot: StandardSnapshotItem): string | null {
  return 'nextCalibrationDate' in snapshot &&
    typeof snapshot.nextCalibrationDate === 'string' &&
    snapshot.nextCalibrationDate !== ''
    ? snapshot.nextCalibrationDate
    : null
}
