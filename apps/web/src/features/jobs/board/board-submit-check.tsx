import { useMemo, useState } from 'react'
import { i18n } from '@lingui/core'
import { msg, plural, t } from '@lingui/core/macro'
import { Trans } from '@lingui/react/macro'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import {
  CircleCheckIcon,
  CircleMinusIcon,
  CircleXIcon,
  SendIcon,
  TriangleAlertIcon,
} from 'lucide-react'

import { Alert, AlertDescription, AlertTitle } from '@calibra-facil/ui/alert'
import { Button } from '@calibra-facil/ui/button'
import {
  Dialog,
  DialogClose,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogPanel,
  DialogPopup,
  DialogTitle,
} from '@calibra-facil/ui/dialog'
import { Spinner } from '@calibra-facil/ui/spinner'
import { STATUS_TONE } from '@calibra-facil/ui/status-tone'
import { toast } from '@calibra-facil/ui/toast-facade'
import { cn } from '@calibra-facil/ui/utils'
import { calibraApi } from '@/utils/api'
import { apiRouteParam } from '@/lib/route-identifiers'
import {
  MethodEngineLoadFailure,
  useMethodEvaluator,
  type MethodEvaluator,
} from '@/features/methods/runtime/method-engine'
import {
  attachCompositionProfiles,
  buildCalibrationLocationPayload,
  buildCalibrationPhasesPayload,
  buildEnvironmentPayload,
  buildEnvironmentWarnings,
  buildExecutionMutationPayload,
  findMissingNotPerformedPhaseReasons,
  getAssetIndicatorPosition,
  isExecutionEditable,
  type EffectiveLimits,
  type JobData,
  type ReferenceStandard,
} from '@/features/jobs/execution'
import {
  executionInitialValues,
  executionSubmitGate,
} from '@/features/jobs/execute-page-helpers'
import {
  clearExecutionDraft,
  resolveExecutionDraftOffer,
  type ExecutionDraftOwner,
} from '@/features/jobs/execution-draft'
import { parseExecutionPerformedAt } from '@/features/jobs/forms'
import { jobKeys } from '@/features/jobs/keys'
import {
  useActiveReferenceStandardsData,
  useCompositionProfilesData,
  useEffectiveEnvironmentalLimitsData,
  useJobDetailData,
} from '@/features/jobs/queries'
import { useAssetUnitConversion } from '@/features/jobs/use-asset-unit-conversion'
import { useExecutionCalculation } from '@/features/jobs/use-execution-calculation'
import { useExecutionDraftOwner } from '@/features/jobs/use-execution-draft-owner'
import { useExecutionFieldModel } from '@/features/jobs/use-execution-field-model'

import {
  benchWorksheetWarnings,
  savedStandardWarnings,
  submitChecklist,
  formulaProgress,
  type BenchWarning,
  type SubmitCheck,
} from './board-submit-warnings'
import { certificateRefusalText } from '../render-failure-text'

export type BoardSubmitCheckProps = {
  jobId: string
  jobCode: string
  open: boolean
  onOpenChange: (open: boolean) => void
  onSubmitted: (jobCode: string) => void
  onOpenBench: (jobId: string) => void
}

export function BoardSubmitCheck({
  jobId,
  jobCode,
  open,
  onOpenChange,
  onSubmitted,
  onOpenBench,
}: BoardSubmitCheckProps) {
  const evaluator = useMethodEvaluator()
  const draftOwner = useExecutionDraftOwner()
  const {
    data: job,
    error,
    isLoading,
  } = useJobDetailData({ id: jobId, apiJobId: apiRouteParam(jobId) })
  const { data: standardsData, isPending: standardsPending } =
    useActiveReferenceStandardsData()
  const { data: compositionProfilesData } = useCompositionProfilesData()
  const { data: envLimitsData, isLoading: envLimitsLoading } =
    useEffectiveEnvironmentalLimitsData({
      assetTypeId: job?.assetTypeId,
      unitId: job?.unitId,
      enabled: !!job?.assetTypeId && !!job?.unitId,
    })
  const activeListComplete =
    !!standardsData &&
    standardsData.pagination.total <= standardsData.data.length
  const standards = useMemo(
    () =>
      attachCompositionProfiles(
        standardsData?.data ?? [],
        compositionProfilesData?.data ?? [],
      ),
    [standardsData, compositionProfilesData],
  )
  const [pending, setPending] = useState(false)

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next && pending) return
        onOpenChange(next)
      }}
    >
      <DialogPopup closeProps={{ disabled: pending }}>
        <DialogHeader>
          <DialogTitle>
            <Trans>Enviar para revisão</Trans>
          </DialogTitle>
          <DialogDescription>
            <Trans>
              <span className="font-mono tabular-nums">{jobCode}</span> passa a
              aguardar a revisão técnica de um aprovador.
            </Trans>
          </DialogDescription>
        </DialogHeader>
        {error ? (
          <>
            <DialogPanel>
              <Alert variant="error">
                <AlertTitle>
                  <Trans>Não foi possível verificar a calibração</Trans>
                </AlertTitle>
                <AlertDescription>{error.message}</AlertDescription>
              </Alert>
            </DialogPanel>
            <DialogFooter>
              <DialogClose render={<Button variant="ghost" />}>
                <Trans>Fechar</Trans>
              </DialogClose>
            </DialogFooter>
          </>
        ) : evaluator.isError ? (
          <>
            <DialogPanel>
              <MethodEngineLoadFailure
                error={evaluator.error}
                retrying={evaluator.isFetching}
                onRetry={() => void evaluator.refetch()}
              />
            </DialogPanel>
            <DialogFooter>
              <DialogClose render={<Button variant="ghost" />}>
                <Trans>Fechar</Trans>
              </DialogClose>
            </DialogFooter>
          </>
        ) : isLoading ||
          !job ||
          standardsPending ||
          envLimitsLoading ||
          evaluator.isPending ? (
          <>
            <DialogPanel>
              <p
                role="status"
                className="flex items-center gap-2 text-muted-foreground text-sm"
              >
                <Spinner className="size-4" />
                <Trans>Verificando o que a bancada exige para enviar…</Trans>
              </p>
            </DialogPanel>
            <DialogFooter>
              <DialogClose render={<Button variant="ghost" />}>
                <Trans>Cancelar</Trans>
              </DialogClose>
            </DialogFooter>
          </>
        ) : (
          <SubmitCheckBody
            key={`${job.id}:${draftOwner?.organizationId ?? ''}:${draftOwner?.userId ?? ''}`}
            job={job}
            jobId={jobId}
            standards={standards}
            activeListComplete={activeListComplete}
            envLimits={envLimitsData?.limits ?? null}
            evaluator={evaluator.data}
            draftOwner={draftOwner}
            onPendingChange={setPending}
            onSubmitted={() => onSubmitted(job.jobId)}
            onOpenBench={() => onOpenBench(jobId)}
          />
        )}
      </DialogPopup>
    </Dialog>
  )
}

function SubmitCheckBody({
  job,
  jobId,
  standards,
  activeListComplete,
  envLimits,
  evaluator,
  draftOwner,
  onPendingChange,
  onSubmitted,
  onOpenBench,
}: {
  job: JobData
  jobId: string
  standards: ReferenceStandard[]
  activeListComplete: boolean
  envLimits: EffectiveLimits | null
  evaluator: MethodEvaluator
  draftOwner: ExecutionDraftOwner | null
  onPendingChange: (pending: boolean) => void
  onSubmitted: () => void
  onOpenBench: () => void
}) {
  const queryClient = useQueryClient()
  const [values] = useState(() => executionInitialValues(job))
  const scope = draftOwner ? { ...draftOwner, jobId: String(job.id) } : null
  const [unsavedDraft] = useState(() =>
    scope
      ? resolveExecutionDraftOffer({
          scope,
          baseline: values,
          serverUpdatedAt: job.updatedAt ?? null,
        }) !== null
      : false,
  )

  const assetBaseMeasurementUnit =
    job.assetSnapshot?.baseMeasurementUnit ?? null
  const { displayUnitFor, convertValueToDisplayUnit } = useAssetUnitConversion(
    assetBaseMeasurementUnit,
  )
  const {
    assetSpecFields,
    manualFields,
    phaseBlocks,
    displayManualFields,
    displayAssetSpecifications,
  } = useExecutionFieldModel({
    job,
    assetBaseMeasurementUnit,
    assetIndicatorPosition: getAssetIndicatorPosition(job),
  })
  const {
    parsedFormData,
    missingAssetSpecFields,
    formulaResults,
    displayedFormulaResults,
    validationResults,
    activeCalculationFormulas,
  } = useExecutionCalculation({
    job,
    evaluator,
    standardsData: standards,
    formData: values.formData,
    selectedStandardIds: values.selectedStandardIds,
    environment: values.environment,
    calibrationPhases: values.calibrationPhases,
    assetBaseMeasurementUnit,
    assetSpecFields,
    manualFields,
    displayManualFields,
    displayAssetSpecifications,
    convertValueToDisplayUnit,
    displayUnitFor,
    unsavedEdits: false,
  })
  const missingNotPerformedPhaseReasons = findMissingNotPerformedPhaseReasons({
    phaseBlocks,
    calibrationPhases: values.calibrationPhases,
  })
  // oxlint-disable-next-line react/purity
  const performedAtState = parseExecutionPerformedAt(
    { date: values.performedAt, backdateReason: values.backdateReason },
    new Date(),
  )
  const gate = executionSubmitGate({
    manualFields,
    formData: values.formData,
    calibrationPhases: values.calibrationPhases,
    missingAssetSpecFields,
    calibrationLocation: values.calibrationLocation,
    missingNotPerformedPhaseReasons,
    performedAt: values.performedAt,
    performedAtField: performedAtState.field,
  })
  const warnings: BenchWarning[] = [
    ...savedStandardWarnings({
      selectedStandardIds: values.selectedStandardIds,
      snapshot: job.standardsSnapshot ?? null,
      activeStandards: standards,
      activeListComplete,
      performedAt: job.performedAt ? new Date(job.performedAt) : null,
      // oxlint-disable-next-line react/purity
      now: new Date(),
    }),
    ...benchWorksheetWarnings({
      envWarnings: buildEnvironmentWarnings({
        environment: values.environment,
        envLimits,
      }),
      validationResults,
      formulaResults,
      formulas: activeCalculationFormulas,
    }),
  ]
  const submitRefused = warnings.some((warning) => warning.blocksSubmit)
  const checks = submitChecklist({
    gate,
    warnings,
    standardsCount: new Set(values.selectedStandardIds).size,
    hasEnvironmentLimits:
      envLimits !== null && Object.values(envLimits).some((v) => v != null),
    criteriaCount: validationResults.length,
    formulas: formulaProgress({
      formulas: activeCalculationFormulas,
      formulaResults: displayedFormulaResults,
    }),
  })

  const submit = useMutation({
    mutationFn: async () => {
      if (!performedAtState.payload) {
        throw new Error(performedAtState.message ?? 'Data de execução inválida')
      }
      return calibraApi.jobs.submitExecution({
        params: { id: apiRouteParam(jobId) },
        body: buildExecutionMutationPayload({
          selectedStandardIds: values.selectedStandardIds,
          normalizedData: parsedFormData,
          formulaResults,
          environment: buildEnvironmentPayload(values.environment),
          calibrationLocation: buildCalibrationLocationPayload(
            values.calibrationLocation,
          ),
          calibrationPhases: buildCalibrationPhasesPayload({
            phaseBlocks,
            calibrationPhases: values.calibrationPhases,
          }),
          methodDeviations: values.methodDeviations,
          ...performedAtState.payload,
        }),
      })
    },
    onMutate: () => onPendingChange(true),
    onSettled: () => onPendingChange(false),
    onSuccess: async () => {
      if (scope) clearExecutionDraft(scope)
      await queryClient.invalidateQueries({ queryKey: jobKeys.all })
      onSubmitted()
    },
    onError: (mutationError) => {
      toast.error(
        certificateRefusalText(mutationError) ?? mutationError.message,
      )
    },
  })

  const benchButton = (
    <Button onClick={onOpenBench}>
      <Trans>Abrir na bancada</Trans>
    </Button>
  )

  if (!isExecutionEditable(job.status) || job.status === 'REJECTED') {
    return (
      <>
        <DialogPanel>
          <p className="text-sm">
            <Trans>
              Esta calibração não está mais em execução. Atualize o quadro para
              ver onde ela está.
            </Trans>
          </p>
        </DialogPanel>
        <DialogFooter>
          <DialogClose render={<Button variant="ghost" />}>
            <Trans>Fechar</Trans>
          </DialogClose>
        </DialogFooter>
      </>
    )
  }

  if (unsavedDraft) {
    return (
      <>
        <DialogPanel>
          <Alert variant="warning">
            <AlertTitle>
              <Trans>Há leituras não salvas neste dispositivo</Trans>
            </AlertTitle>
            <AlertDescription>
              <Trans>
                Abra a bancada para revisar e salvar essas leituras antes de
                enviar. O quadro só envia o que já está salvo.
              </Trans>
            </AlertDescription>
          </Alert>
        </DialogPanel>
        <DialogFooter>
          <DialogClose render={<Button variant="ghost" />}>
            <Trans>Cancelar</Trans>
          </DialogClose>
          {benchButton}
        </DialogFooter>
      </>
    )
  }

  if (!gate.canSubmit) {
    const gaps = gate.blockedReason ?? t`preencha as leituras obrigatórias.`
    return (
      <>
        <DialogPanel className="flex flex-col gap-3">
          <SubmitChecklist
            summary={t`Ainda não dá para enviar`}
            checks={checks}
          />
          <p className="text-pretty text-sm">{t`Falta: ${gaps}`}</p>
          <TechnicalDetails warnings={warnings} />
          <p className="text-muted-foreground text-sm">
            <Trans>
              A calibração continua onde estava. Complete o que falta na bancada
              e envie de lá.
            </Trans>
          </p>
        </DialogPanel>
        <DialogFooter>
          <DialogClose render={<Button variant="ghost" />}>
            <Trans>Cancelar</Trans>
          </DialogClose>
          {benchButton}
        </DialogFooter>
      </>
    )
  }

  const sendButton = (variant: 'default' | 'outline', label: string) => (
    <Button
      variant={variant}
      loading={submit.isPending}
      disabled={submit.isPending}
      onClick={() => submit.mutate()}
    >
      <SendIcon />
      {label}
    </Button>
  )

  if (warnings.length > 0) {
    return (
      <>
        <DialogPanel className="flex flex-col gap-3">
          <SubmitChecklist
            summary={plural(
              { count: warnings.length },
              {
                0: '0 alertas na bancada',
                one: '# alerta na bancada',
                other: '# alertas na bancada',
              },
            )}
            checks={checks}
          />
          <TechnicalDetails warnings={warnings} />
          <p className="text-pretty text-muted-foreground text-sm">
            {submitRefused
              ? t`O servidor recusa o envio enquanto houver um padrão que não vale mais. Substitua-o na bancada e envie de lá.`
              : t`A bancada permite enviar com estes alertas, e o revisor os verá. Confira-os na bancada antes de enviar.`}
          </p>
        </DialogPanel>
        <DialogFooter>
          <DialogClose
            disabled={submit.isPending}
            render={<Button variant="ghost" />}
          >
            <Trans>Cancelar</Trans>
          </DialogClose>
          {submitRefused ? null : sendButton('outline', t`Enviar mesmo assim`)}
          {benchButton}
        </DialogFooter>
      </>
    )
  }

  const code = job.jobId
  return (
    <>
      <DialogPanel className="flex flex-col gap-3">
        <SubmitChecklist summary={t`Pronto para enviar`} checks={checks} />
        <p className="text-muted-foreground text-sm">
          <Trans>
            Envia o que está salvo. O servidor recalcula os resultados e confere
            padrões e condições antes de aceitar.
          </Trans>
        </p>
      </DialogPanel>
      <DialogFooter>
        <DialogClose
          disabled={submit.isPending}
          render={<Button variant="ghost" />}
        >
          <Trans>Cancelar</Trans>
        </DialogClose>
        {sendButton('default', t`Enviar para revisão ${code}`)}
      </DialogFooter>
    </>
  )
}

const CHECK_ICON = {
  ok: { icon: CircleCheckIcon, tone: STATUS_TONE.ok.text, label: msg`ok` },
  warning: {
    icon: TriangleAlertIcon,
    tone: STATUS_TONE.warning.text,
    label: msg`alerta`,
  },
  blocked: {
    icon: CircleXIcon,
    tone: STATUS_TONE.critical.text,
    label: msg`impede o envio`,
  },
  neutral: {
    icon: CircleMinusIcon,
    tone: 'text-muted-foreground',
    label: msg`não se aplica`,
  },
} as const

function SubmitChecklist({
  summary,
  checks,
}: {
  summary: string
  checks: readonly SubmitCheck[]
}) {
  return (
    <section
      aria-label={t`Verificação de envio`}
      className="flex flex-col gap-1"
    >
      <p className="font-medium text-sm">{summary}</p>
      <ul className="flex flex-col">
        {checks.map((check) => {
          const state = CHECK_ICON[check.state]
          return (
            <li
              key={check.id}
              data-check={check.id}
              data-state={check.state}
              className="flex min-h-7 items-center gap-2 text-sm"
            >
              <state.icon
                aria-hidden
                className={cn('size-4 shrink-0', state.tone)}
              />
              <span className="min-w-0 flex-1 truncate">
                {check.label}
                <span className="sr-only">: {i18n._(state.label)}</span>
              </span>
              <span
                className={cn(
                  'shrink-0 text-xs tabular-nums',
                  check.state === 'ok' || check.state === 'neutral'
                    ? 'text-muted-foreground'
                    : cn('font-medium', state.tone),
                )}
              >
                {check.fact}
              </span>
            </li>
          )
        })}
      </ul>
    </section>
  )
}

function TechnicalDetails({ warnings }: { warnings: readonly BenchWarning[] }) {
  if (warnings.length === 0) return null
  const count = warnings.length
  return (
    <details className="group rounded-lg border px-3 py-2 text-sm">
      <summary className="cursor-pointer select-none rounded-sm text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring">
        {t`Detalhes técnicos (${count})`}
      </summary>
      <ul className="mt-2 flex list-disc flex-col gap-1 ps-4">
        {warnings.map((warning) => (
          <li key={warning.id} className="text-pretty">
            {warning.message}
          </li>
        ))}
      </ul>
    </details>
  )
}
