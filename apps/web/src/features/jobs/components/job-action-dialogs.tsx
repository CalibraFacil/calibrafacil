import { Button } from '@calibra-facil/ui/button'
import { Textarea } from '@calibra-facil/ui/textarea'
import { Alert, AlertDescription, AlertTitle } from '@calibra-facil/ui/alert'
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
} from '@calibra-facil/ui/select'
import { Field, FieldLabel } from '@calibra-facil/ui/field'
import type { OperationAvailability } from '@calibra-facil/client-runtime'
import { OperationUnavailableNotice } from '@/components/availability/action-availability-gate'
import { isJobApprovalBlockedByEnvironment } from '@/features/jobs/approval-model'
import type { Dispatch, ReactNode, SetStateAction } from 'react'
import type { useJobTechniciansData } from '@/features/jobs/queries'
import { APPROVE_COMMAND } from '../approve-command'
import type { JobDetailData } from '../job-detail-types'

type MutationHandle = { isPending: boolean; mutate: () => void }
type StateSetter<T> = Dispatch<SetStateAction<T>>
/** Where focus goes on close; `false` leaves it where the page put it. */
type FinalFocus = () => HTMLElement | boolean

/**
 * The frame of the job's command dialogs, with the guarantees of the shared
 * `ConfirmActionDialog` (which has no way to hold its action until a reason is
 * typed): while the command runs, Esc, an outside click, the X and "Cancelar"
 * do not close it; the caller closes it on success only, so a failed request
 * keeps what was typed; the content stays put while it animates out (the
 * dialog state keeps the last open subject, `useJobDialogs`); focus returns to
 * a control that still exists.
 */
function JobCommandDialog({
  open,
  onOpenChange,
  pending,
  finalFocus,
  title,
  description,
  children,
  cancelLabel = 'Cancelar',
  action,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  pending: boolean
  finalFocus: FinalFocus
  title: ReactNode
  description: ReactNode
  children?: ReactNode
  cancelLabel?: string
  action: ReactNode
}) {
  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next && pending) return
        onOpenChange(next)
      }}
    >
      <DialogPopup finalFocus={finalFocus} closeProps={{ disabled: pending }}>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        {children ? (
          <DialogPanel className="flex flex-col gap-4">{children}</DialogPanel>
        ) : null}
        <DialogFooter>
          <DialogClose disabled={pending} render={<Button variant="ghost" />}>
            {cancelLabel}
          </DialogClose>
          {action}
        </DialogFooter>
      </DialogPopup>
    </Dialog>
  )
}

export function ApproveJobDialog({
  job,
  approveDialogOpen,
  setApproveDialogOpen,
  envJustification,
  setEnvJustification,
  scopeViolationBlocked,
  scopeOverrideJustification,
  setScopeOverrideJustification,
  approveMutation,
  finalFocus,
}: {
  job: JobDetailData
  approveDialogOpen: boolean
  setApproveDialogOpen: StateSetter<boolean>
  envJustification: string
  setEnvJustification: StateSetter<string>
  scopeViolationBlocked: boolean
  scopeOverrideJustification: string
  setScopeOverrideJustification: StateSetter<string>
  approveMutation: MutationHandle
  finalFocus: FinalFocus
}) {
  const environmentOut =
    job?.environmentalSnapshot && !job.environmentalSnapshot.withinLimits
  return (
    <JobCommandDialog
      open={approveDialogOpen}
      // Closing (the X, Esc, or "Cancelar") forgets the dialog's fields and any
      // scope block: the next opening starts fresh (job-dialog-state.ts).
      onOpenChange={setApproveDialogOpen}
      pending={approveMutation.isPending}
      finalFocus={finalFocus}
      title={`${APPROVE_COMMAND} ${job.jobId}?`}
      description="As leituras, os resultados, os padrões e as condições ambientais ficam congelados e o certificado é gerado. Depois disso, qualquer correção só por retificação, que emite um novo certificado."
      action={
        <Button
          loading={approveMutation.isPending}
          onClick={() => approveMutation.mutate()}
          disabled={
            approveMutation.isPending ||
            isJobApprovalBlockedByEnvironment(job, envJustification) ||
            (scopeViolationBlocked &&
              scopeOverrideJustification.trim().length === 0)
          }
        >
          {scopeViolationBlocked ? 'Aprovar sem selo' : APPROVE_COMMAND}
        </Button>
      }
    >
      {environmentOut || scopeViolationBlocked ? (
        <>
          {/* Environmental out-of-limits warning */}
          {environmentOut && job.environmentalSnapshot ? (
            <div className="flex flex-col gap-3">
              <Alert variant="warning">
                <AlertTitle>Condições ambientais fora dos limites</AlertTitle>
                <AlertDescription className="tabular-nums">
                  {job.environmentalSnapshot.temperature != null &&
                    job.environmentalSnapshot.limits?.temperature && (
                      <p>
                        Temperatura: {job.environmentalSnapshot.temperature} °C
                        (limite:{' '}
                        {job.environmentalSnapshot.limits.temperature.min}–
                        {job.environmentalSnapshot.limits.temperature.max} °C)
                      </p>
                    )}
                  {job.environmentalSnapshot.humidity != null &&
                    job.environmentalSnapshot.limits?.humidity && (
                      <p>
                        Umidade: {job.environmentalSnapshot.humidity} %RH
                        (limite: {job.environmentalSnapshot.limits.humidity.min}
                        –{job.environmentalSnapshot.limits.humidity.max} %RH)
                      </p>
                    )}
                  {job.environmentalSnapshot.pressure != null &&
                    job.environmentalSnapshot.limits?.pressure && (
                      <p>
                        Pressão: {job.environmentalSnapshot.pressure} hPa
                        (limite: {job.environmentalSnapshot.limits.pressure.min}
                        –{job.environmentalSnapshot.limits.pressure.max} hPa)
                      </p>
                    )}
                </AlertDescription>
              </Alert>
              <Field>
                <FieldLabel>Justificativa (obrigatória)</FieldLabel>
                <Textarea
                  placeholder="Por que o resultado continua válido com essas condições…"
                  value={envJustification}
                  onChange={(e) => setEnvJustification(e.target.value)}
                  rows={3}
                />
              </Field>
            </div>
          ) : null}

          {/* #427 Phase 1: scope-violation override (only after the server
              blocked with scope_violation). Approving here issues WITHOUT
              the accreditation seal. */}
          {scopeViolationBlocked ? (
            <div className="flex flex-col gap-3">
              <Alert variant="error">
                <AlertTitle>Fora do escopo acreditado (CMC)</AlertTitle>
                <AlertDescription>
                  O resultado viola o escopo acreditado do laboratório. Para
                  aprovar mesmo assim, justifique: o certificado será emitido
                  sem o selo de acreditação.
                </AlertDescription>
              </Alert>
              <Field>
                <FieldLabel>Justificativa (obrigatória)</FieldLabel>
                <Textarea
                  placeholder="Justifique a emissão sem o selo de acreditação…"
                  value={scopeOverrideJustification}
                  onChange={(e) =>
                    setScopeOverrideJustification(e.target.value)
                  }
                  rows={3}
                />
              </Field>
            </div>
          ) : null}
        </>
      ) : null}
    </JobCommandDialog>
  )
}

export function RejectJobDialog({
  rejectDialogOpen,
  setRejectDialogOpen,
  rejectReason,
  setRejectReason,
  rejectMutation,
  finalFocus,
  children,
  submitDisabled = false,
}: {
  rejectDialogOpen: boolean
  setRejectDialogOpen: StateSetter<boolean>
  rejectReason: string
  setRejectReason: StateSetter<string>
  rejectMutation: MutationHandle
  finalFocus: FinalFocus
  /** Fields above the written reason (the decision queue's reason codes). */
  children?: ReactNode
  /** Holds the button while a caller's own required field is empty. */
  submitDisabled?: boolean
}) {
  return (
    <JobCommandDialog
      open={rejectDialogOpen}
      onOpenChange={setRejectDialogOpen}
      pending={rejectMutation.isPending}
      finalFocus={finalFocus}
      title="Devolver para correção?"
      description="A calibração volta ao técnico com o motivo abaixo, que fica no histórico. O técnico corrige as leituras e envia de novo para revisão."
      action={
        <Button
          variant="destructive"
          loading={rejectMutation.isPending}
          onClick={() => rejectMutation.mutate()}
          disabled={!rejectReason.trim() || submitDisabled}
        >
          Devolver para correção
        </Button>
      }
    >
      {children}
      <Field>
        <FieldLabel>Motivo da devolução</FieldLabel>
        <Textarea
          value={rejectReason}
          onChange={(e) => setRejectReason(e.target.value)}
          placeholder="O que precisa ser corrigido…"
          rows={4}
        />
      </Field>
    </JobCommandDialog>
  )
}

export function CancelJobDialog({
  cancelDialogOpen,
  setCancelDialogOpen,
  cancelReason,
  setCancelReason,
  cancelMutation,
  availability,
  finalFocus,
}: {
  cancelDialogOpen: boolean
  setCancelDialogOpen: StateSetter<boolean>
  cancelReason: string
  setCancelReason: StateSetter<string>
  cancelMutation: MutationHandle
  /**
   * Whether cancelling can run right now (connectivity, outbox). The "…" menu
   * item cannot carry a tooltip, so the dialog says why and offers the sync.
   */
  availability: OperationAvailability
  finalFocus: FinalFocus
}) {
  return (
    <JobCommandDialog
      open={cancelDialogOpen}
      onOpenChange={setCancelDialogOpen}
      pending={cancelMutation.isPending}
      finalFocus={finalFocus}
      title="Cancelar esta calibração?"
      description="A calibração sai da fila e não pode ser reaberta: leituras registradas não viram certificado. O motivo fica no histórico."
      cancelLabel="Manter calibração"
      action={
        <Button
          variant="destructive"
          loading={cancelMutation.isPending}
          onClick={() => cancelMutation.mutate()}
          disabled={!cancelReason.trim() || !availability.available}
        >
          Cancelar calibração
        </Button>
      }
    >
      <OperationUnavailableNotice availability={availability} />
      <Field>
        <FieldLabel>Motivo do cancelamento</FieldLabel>
        <Textarea
          value={cancelReason}
          onChange={(e) => setCancelReason(e.target.value)}
          placeholder="Por que a calibração não será feita…"
          rows={4}
        />
      </Field>
    </JobCommandDialog>
  )
}

export function AssignTechnicianDialog({
  assignDialogOpen,
  setAssignDialogOpen,
  selectedTechnician,
  setSelectedTechnician,
  techniciansData,
  assignMutation,
  finalFocus,
}: {
  assignDialogOpen: boolean
  setAssignDialogOpen: StateSetter<boolean>
  selectedTechnician: string
  setSelectedTechnician: StateSetter<string>
  techniciansData: ReturnType<typeof useJobTechniciansData>['data']
  assignMutation: MutationHandle
  finalFocus: FinalFocus
}) {
  return (
    <JobCommandDialog
      open={assignDialogOpen}
      onOpenChange={setAssignDialogOpen}
      pending={assignMutation.isPending}
      finalFocus={finalFocus}
      title="Atribuir técnico"
      description="Quem executa esta calibração. A troca fica registrada no histórico."
      action={
        <Button
          loading={assignMutation.isPending}
          onClick={() => assignMutation.mutate()}
          disabled={!selectedTechnician}
        >
          Atribuir
        </Button>
      }
    >
      <Field>
        <FieldLabel>Técnico</FieldLabel>
        <Select
          value={selectedTechnician}
          onValueChange={(value) => setSelectedTechnician(value ?? '')}
        >
          <SelectTrigger>
            <span>
              {selectedTechnician
                ? techniciansData?.data.find((t) => t.id === selectedTechnician)
                    ?.name
                : 'Selecione um técnico…'}
            </span>
          </SelectTrigger>
          <SelectContent>
            {techniciansData?.data.map((tech) => (
              <SelectItem key={tech.id} value={tech.id}>
                {tech.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </Field>
    </JobCommandDialog>
  )
}
