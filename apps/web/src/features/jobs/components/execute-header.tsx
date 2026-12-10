import { Link } from '@tanstack/react-router'
import { JOB_STATUS } from '@calibra-facil/schemas'
import { StatusBadge } from '@calibra-facil/ui/status-badge'
import { HugeiconsIcon } from '@hugeicons/react'
import {
  Alert02Icon,
  FloppyDiskIcon,
  SentIcon,
} from '@hugeicons/core-free-icons'
import { Alert, AlertDescription, AlertTitle } from '@calibra-facil/ui/alert'
import { Button } from '@calibra-facil/ui/button'
import { PageHeader } from '@calibra-facil/ui/page-header'
import { Progress } from '@calibra-facil/ui/progress'
import { STATUS_TONE } from '@calibra-facil/ui/status-tone'
import { cn } from '@calibra-facil/ui/utils'
import type { MethodInputField } from '@/features/methods/runtime/types'
import type { JobData } from '@/features/jobs/execution'
import type { buildAssetSpecSummaryItems } from '../execute-page-helpers'

/**
 * The top of the bench: which calibration this is, for whom, and the
 * instrument's characteristics the readings are checked against.
 */
export function ExecuteHeader({
  job,
  jobId,
  assetSpecSummaryItems,
  missingAssetSpecFields,
}: {
  job: JobData
  /** The route id (job code) for the back link. */
  jobId: string
  assetSpecSummaryItems: ReturnType<typeof buildAssetSpecSummaryItems>
  missingAssetSpecFields: MethodInputField[]
}) {
  const jobStatus = JOB_STATUS.parse(job.status)

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        back={{
          label: 'Voltar à calibração',
          render: <Link to="/dashboard/jobs/$id" params={{ id: jobId }} />,
        }}
        title={<span className="font-mono tracking-tight">{job.jobId}</span>}
        titleAdornment={
          <StatusBadge
            tone={jobStatus ? JOB_STATUS.tone(jobStatus) : 'neutral'}
          >
            {jobStatus ? JOB_STATUS.label(jobStatus) : job.status}
          </StatusBadge>
        }
        description={
          <>
            {job.customerName} · {job.assetName}
            {job.assetTag ? ` (${job.assetTag})` : ''}
          </>
        }
      />

      {assetSpecSummaryItems.length > 0 ? (
        <div
          aria-label="Características do instrumento"
          role="group"
          className="flex flex-wrap gap-2"
        >
          {assetSpecSummaryItems.map((item) => (
            <span
              key={item.key}
              className="inline-flex min-h-8 items-center gap-2 rounded-lg border bg-card px-2.5 text-sm shadow-xs/5"
            >
              <span className="text-muted-foreground">{item.label}</span>
              <span className="font-mono tabular-nums">
                {item.value}
                {item.unit ? (
                  <span className="ml-1 font-sans text-muted-foreground text-xs">
                    {item.unit}
                  </span>
                ) : null}
              </span>
            </span>
          ))}
        </div>
      ) : null}

      {missingAssetSpecFields.length > 0 ? (
        <Alert variant="error">
          <HugeiconsIcon icon={Alert02Icon} />
          <AlertTitle>O instrumento não tem todas as especificações</AlertTitle>
          <AlertDescription>
            <ul>
              {missingAssetSpecFields.map((field) => (
                <li key={field.key}>
                  Falta a especificação obrigatória “{field.label}”.
                </li>
              ))}
            </ul>
            <p>Complete o cadastro do ativo para salvar as leituras.</p>
          </AlertDescription>
        </Alert>
      ) : null}
    </div>
  )
}

/**
 * The bench's save bar, stuck to the bottom of the screen: how far the
 * submission checklist is (date, location, required readings), what still
 * blocks it, and the two commands (save the draft, send to review) always one
 * thumb away. The counter turns green only when the submit can run.
 */
export function ExecuteActionBar({
  selectedStandardCount,
  environmentStatus,
  totalIssueCount,
  checklist,
  missingAssetSpecFields,
  isDirty,
  isEditable,
  canSubmit,
  submitBlockedReason,
  isSaving,
  isSubmitting,
  onSave,
  onSubmit,
}: {
  selectedStandardCount: number
  environmentStatus: string
  totalIssueCount: number
  /** Date + location + required readings: how many hold what submit needs. */
  checklist: { done: number; total: number }
  missingAssetSpecFields: MethodInputField[]
  isDirty: boolean
  isEditable: boolean
  canSubmit: boolean
  /** Why "Enviar para revisão" is disabled, shown next to it. */
  submitBlockedReason: string | null
  isSaving: boolean
  isSubmitting: boolean
  onSave: () => void
  onSubmit: () => void
}) {
  const percent =
    checklist.total > 0
      ? Math.round((checklist.done / checklist.total) * 100)
      : 100
  // "Pronto" only when the button agrees; all items filled but something
  // else blocking (instrument specs, phase reasons) stays neutral.
  const ready = isEditable && canSubmit
  return (
    <div
      data-slot="form-actions"
      data-sticky=""
      className="sticky bottom-0 z-20 -mx-(--page-gutter,1rem) mt-2 border-t bg-background/92 px-(--page-gutter,1rem) pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] backdrop-blur-sm"
    >
      <div className="mx-auto flex w-full max-w-[90rem] flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <div className="flex min-w-0 flex-col gap-1.5 md:max-w-lg md:flex-1">
          {isDirty ? (
            <p className="flex items-center gap-1.5 font-medium text-sm">
              <span
                aria-hidden
                className={cn(
                  'size-1.5 shrink-0 rounded-full',
                  STATUS_TONE.warning.dot,
                )}
              />
              Alterações não salvas
            </p>
          ) : null}
          {isEditable ? (
            <div className="flex items-center gap-3">
              <span className="shrink-0 font-medium text-sm">
                {ready ? 'Pronto para enviar' : 'Para enviar'}{' '}
                <span className="font-mono text-muted-foreground tabular-nums">
                  {checklist.done}/{checklist.total}
                </span>
              </span>
              <Progress
                value={ready ? 100 : percent}
                aria-label="Itens obrigatórios para enviar"
                aria-valuetext={`${checklist.done} de ${checklist.total} itens obrigatórios`}
                className={cn(
                  'min-w-16 flex-1',
                  ready && '[&_[data-slot=progress-indicator]]:bg-success',
                )}
              />
            </div>
          ) : null}
          {isEditable && !canSubmit && submitBlockedReason ? (
            <p className="text-pretty text-muted-foreground text-xs">
              Falta: {submitBlockedReason}
            </p>
          ) : null}
          {/* A phone keeps the bar short: the summary only when it warns. */}
          <p
            className={cn(
              'text-muted-foreground text-xs tabular-nums',
              totalIssueCount === 0 && 'max-sm:hidden',
            )}
          >
            {selectedStandardCount}{' '}
            {selectedStandardCount === 1 ? 'padrão' : 'padrões'} · ambiente{' '}
            {environmentStatus.toLowerCase()} ·{' '}
            <span
              className={cn(
                totalIssueCount > 0 &&
                  cn('font-medium', STATUS_TONE.warning.text),
              )}
            >
              {totalIssueCount === 0
                ? 'nenhum alerta'
                : `${totalIssueCount} ${totalIssueCount === 1 ? 'alerta' : 'alertas'}`}
            </span>
          </p>
        </div>

        {isEditable ? (
          <div className="flex gap-2 max-md:*:flex-1 pointer-coarse:*:min-h-11">
            <Button
              variant="outline"
              loading={isSaving}
              disabled={missingAssetSpecFields.length > 0 || isSubmitting}
              onClick={() => onSave()}
            >
              <HugeiconsIcon icon={FloppyDiskIcon} />
              Salvar rascunho
            </Button>
            <Button
              onClick={() => onSubmit()}
              disabled={isSubmitting || !canSubmit}
              loading={isSubmitting}
            >
              <HugeiconsIcon icon={SentIcon} />
              Enviar para revisão
            </Button>
          </div>
        ) : (
          <p className="text-muted-foreground text-sm">
            Somente leitura neste status.
          </p>
        )}
      </div>
    </div>
  )
}
