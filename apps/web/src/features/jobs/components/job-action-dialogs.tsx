import { t } from '@lingui/core/macro'
import { Trans } from '@lingui/react/macro'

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
import {
  isJobApprovalBlockedByEnvironment,
  needsOutsideScopeConfirmation,
  unexaminedDoubtText,
} from '@/features/jobs/approval-model'
import { Checkbox } from '@calibra-facil/ui/checkbox'
import { ScopeAssessmentPanel } from './scope-assessment'
import type { Dispatch, ReactNode, SetStateAction } from 'react'
import type { useJobTechniciansData } from '@/features/jobs/queries'
import { useLabAccreditationBodyCode } from '@/features/settings/lab-accreditation'
import { useLabSigningProfile } from '@/features/settings/lab-signing'
import { approveCommandLabel } from '../approve-command'
import type { JobDetailData } from '../job-detail-types'

type MutationHandle = { isPending: boolean; mutate: () => void }
type StateSetter<T> = Dispatch<SetStateAction<T>>
type FinalFocus = () => HTMLElement | boolean

function JobCommandDialog({
  open,
  onOpenChange,
  pending,
  finalFocus,
  title,
  description,
  children,
  cancelLabel = t`Cancelar`,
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

type EnvironmentValue = number | string | null | undefined

function readings(
  value: EnvironmentValue,
  min: EnvironmentValue,
  max: EnvironmentValue,
) {
  return { reading: value ?? '', low: min ?? '', high: max ?? '' }
}

function temperatureLimitText(
  value: EnvironmentValue,
  min: EnvironmentValue,
  max: EnvironmentValue,
) {
  const { reading, low, high } = readings(value, min, max)
  return t`Temperatura: ${reading} °C (limite: ${low}–${high} °C)`
}

function humidityLimitText(
  value: EnvironmentValue,
  min: EnvironmentValue,
  max: EnvironmentValue,
) {
  const { reading, low, high } = readings(value, min, max)
  return t`Umidade: ${reading} %RH (limite: ${low}–${high} %RH)`
}

function pressureLimitText(
  value: EnvironmentValue,
  min: EnvironmentValue,
  max: EnvironmentValue,
) {
  const { reading, low, high } = readings(value, min, max)
  return t`Pressão: ${reading} hPa (limite: ${low}–${high} hPa)`
}

export function ApproveJobDialog({
  job,
  approveDialogOpen,
  setApproveDialogOpen,
  envJustification,
  setEnvJustification,
  scopeViolationBlocked,
  outsideScopeConfirmed,
  setOutsideScopeConfirmed,
  doubtsConfirmed,
  setDoubtsConfirmed,
  approveMutation,
  finalFocus,
}: {
  job: JobDetailData
  approveDialogOpen: boolean
  setApproveDialogOpen: StateSetter<boolean>
  envJustification: string
  setEnvJustification: StateSetter<string>
  scopeViolationBlocked: boolean
  outsideScopeConfirmed: boolean
  setOutsideScopeConfirmed: StateSetter<boolean>
  doubtsConfirmed: boolean
  setDoubtsConfirmed: StateSetter<boolean>
  approveMutation: MutationHandle
  finalFocus: FinalFocus
}) {
  const bodyCode = useLabAccreditationBodyCode()
  const signsElectronically = useLabSigningProfile() === 'esign_simple'
  const assessment = job.scopeAssessment ?? null
  const confirmationNeeded =
    scopeViolationBlocked || needsOutsideScopeConfirmation(assessment?.verdict)
  const doubts = job.unexaminedFirstOrderDoubts ?? []
  const environmentOut =
    job?.environmentalSnapshot && !job.environmentalSnapshot.withinLimits
  const command = approveCommandLabel()
  const code = job.jobId
  return (
    <JobCommandDialog
      open={approveDialogOpen}
      onOpenChange={setApproveDialogOpen}
      pending={approveMutation.isPending}
      finalFocus={finalFocus}
      title={`${command} ${code}?`}
      description={t`As leituras, os resultados, os padrões e as condições ambientais ficam congelados e o certificado é gerado. Depois disso, qualquer correção só por retificação, que emite um novo certificado.`}
      action={
        <Button
          loading={approveMutation.isPending}
          onClick={() => approveMutation.mutate()}
          disabled={
            approveMutation.isPending ||
            isJobApprovalBlockedByEnvironment(job, envJustification) ||
            (confirmationNeeded && !outsideScopeConfirmed) ||
            (doubts.length > 0 && !doubtsConfirmed)
          }
        >
          {confirmationNeeded ? t`Aprovar fora do escopo` : command}
        </Button>
      }
    >
      {signsElectronically ||
      environmentOut ||
      assessment ||
      scopeViolationBlocked ||
      doubts.length > 0 ? (
        <>
          {signsElectronically ? (
            <Alert variant="info" data-testid="esign-intent">
              <AlertTitle>
                <Trans>Assinatura eletrônica</Trans>
              </AlertTitle>
              <AlertDescription>
                <Trans>
                  Ao aprovar, você assina este certificado eletronicamente, em
                  seu nome. O registro guarda quem assinou, esta declaração e o
                  instante, e aparece na verificação pública.
                </Trans>
              </AlertDescription>
            </Alert>
          ) : null}
          {environmentOut && job.environmentalSnapshot ? (
            <div className="flex flex-col gap-3">
              <Alert variant="warning">
                <AlertTitle>
                  <Trans>Condições ambientais fora dos limites</Trans>
                </AlertTitle>
                <AlertDescription className="tabular-nums">
                  {job.environmentalSnapshot.temperature != null &&
                    job.environmentalSnapshot.limits?.temperature && (
                      <p>
                        {temperatureLimitText(
                          job.environmentalSnapshot.temperature,
                          job.environmentalSnapshot.limits.temperature.min,
                          job.environmentalSnapshot.limits.temperature.max,
                        )}
                      </p>
                    )}
                  {job.environmentalSnapshot.humidity != null &&
                    job.environmentalSnapshot.limits?.humidity && (
                      <p>
                        {humidityLimitText(
                          job.environmentalSnapshot.humidity,
                          job.environmentalSnapshot.limits.humidity.min,
                          job.environmentalSnapshot.limits.humidity.max,
                        )}
                      </p>
                    )}
                  {job.environmentalSnapshot.pressure != null &&
                    job.environmentalSnapshot.limits?.pressure && (
                      <p>
                        {pressureLimitText(
                          job.environmentalSnapshot.pressure,
                          job.environmentalSnapshot.limits.pressure.min,
                          job.environmentalSnapshot.limits.pressure.max,
                        )}
                      </p>
                    )}
                </AlertDescription>
              </Alert>
              <Field>
                <FieldLabel>
                  <Trans>Justificativa (obrigatória)</Trans>
                </FieldLabel>
                <Textarea
                  placeholder={t`Por que o resultado continua válido com essas condições…`}
                  value={envJustification}
                  onChange={(e) => setEnvJustification(e.target.value)}
                  rows={3}
                />
              </Field>
            </div>
          ) : null}

          {assessment ? (
            <ScopeAssessmentPanel assessment={assessment} bodyCode={bodyCode} />
          ) : scopeViolationBlocked ? (
            <Alert variant="warning">
              <AlertTitle>
                <Trans>Fora do escopo da acreditação</Trans>
              </AlertTitle>
              <AlertDescription>
                <Trans>
                  O resultado não está inteiramente dentro do escopo da
                  acreditação: o certificado sai sem o símbolo de acreditação.
                </Trans>
              </AlertDescription>
            </Alert>
          ) : null}
          {doubts.length > 0 ? (
            <UnexaminedDoubtsConfirmation
              doubts={doubts}
              confirmed={doubtsConfirmed}
              setConfirmed={setDoubtsConfirmed}
            />
          ) : null}
          {confirmationNeeded ? (
            <label className="flex items-start gap-3 text-sm">
              <Checkbox
                className="mt-0.5"
                checked={outsideScopeConfirmed}
                onCheckedChange={(checked) =>
                  setOutsideScopeConfirmed(Boolean(checked))
                }
              />
              <span>
                <Trans>
                  Conferi os pontos e confirmo a emissão fora do escopo da
                  acreditação.
                </Trans>
              </span>
            </label>
          ) : null}
        </>
      ) : null}
    </JobCommandDialog>
  )
}

function UnexaminedDoubtsConfirmation({
  doubts,
  confirmed,
  setConfirmed,
}: {
  doubts: readonly string[]
  confirmed: boolean
  setConfirmed: StateSetter<boolean>
}) {
  return (
    <div className="flex flex-col gap-3">
      <Alert variant="warning">
        <AlertTitle>
          <Trans>Dúvida que a validação do método não examinou</Trans>
        </AlertTitle>
        <AlertDescription>
          <p>
            <Trans>
              No resultado desta calibração, o intervalo de primeira ordem está
              em dúvida de um modo que nenhum cenário da validação por Monte
              Carlo do método tinha:
            </Trans>
          </p>
          <ul className="list-disc pl-5">
            {doubts.map((code) => (
              <li key={code}>{unexaminedDoubtText(code)}</li>
            ))}
          </ul>
          <p>
            <Trans>
              A confirmação fica registrada com o seu nome, e a calibração
              aparece na página do método, para que o laboratório acrescente um
              cenário assim e valide de novo.
            </Trans>
          </p>
        </AlertDescription>
      </Alert>
      <label className="flex items-start gap-3 text-sm">
        <Checkbox
          className="mt-0.5"
          checked={confirmed}
          onCheckedChange={(checked) => setConfirmed(Boolean(checked))}
        />
        <span>
          <Trans>
            Revisei o fator de abrangência e a incerteza expandida deste
            resultado com essa dúvida e confirmo a aprovação.
          </Trans>
        </span>
      </label>
    </div>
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
  children?: ReactNode
  submitDisabled?: boolean
}) {
  return (
    <JobCommandDialog
      open={rejectDialogOpen}
      onOpenChange={setRejectDialogOpen}
      pending={rejectMutation.isPending}
      finalFocus={finalFocus}
      title={t`Devolver para correção?`}
      description={t`A calibração volta ao técnico com o motivo abaixo, que fica no histórico. O técnico corrige as leituras e envia de novo para revisão.`}
      action={
        <Button
          variant="destructive"
          loading={rejectMutation.isPending}
          onClick={() => rejectMutation.mutate()}
          disabled={!rejectReason.trim() || submitDisabled}
        >
          <Trans>Devolver para correção</Trans>
        </Button>
      }
    >
      {children}
      <Field>
        <FieldLabel>
          <Trans>Motivo da devolução</Trans>
        </FieldLabel>
        <Textarea
          value={rejectReason}
          onChange={(e) => setRejectReason(e.target.value)}
          placeholder={t`O que precisa ser corrigido…`}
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
  availability: OperationAvailability
  finalFocus: FinalFocus
}) {
  return (
    <JobCommandDialog
      open={cancelDialogOpen}
      onOpenChange={setCancelDialogOpen}
      pending={cancelMutation.isPending}
      finalFocus={finalFocus}
      title={t`Cancelar esta calibração?`}
      description={t`A calibração sai da fila e não pode ser reaberta: leituras registradas não viram certificado. O motivo fica no histórico.`}
      cancelLabel={t`Manter calibração`}
      action={
        <Button
          variant="destructive"
          loading={cancelMutation.isPending}
          onClick={() => cancelMutation.mutate()}
          disabled={!cancelReason.trim() || !availability.available}
        >
          <Trans>Cancelar calibração</Trans>
        </Button>
      }
    >
      <OperationUnavailableNotice availability={availability} />
      <Field>
        <FieldLabel>
          <Trans>Motivo do cancelamento</Trans>
        </FieldLabel>
        <Textarea
          value={cancelReason}
          onChange={(e) => setCancelReason(e.target.value)}
          placeholder={t`Por que a calibração não será feita…`}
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
      title={t`Atribuir técnico`}
      description={t`Quem executa esta calibração. A troca fica registrada no histórico.`}
      action={
        <Button
          loading={assignMutation.isPending}
          onClick={() => assignMutation.mutate()}
          disabled={!selectedTechnician}
        >
          <Trans>Atribuir</Trans>
        </Button>
      }
    >
      <Field>
        <FieldLabel>
          <Trans>Técnico</Trans>
        </FieldLabel>
        <Select
          value={selectedTechnician}
          onValueChange={(value) => setSelectedTechnician(value ?? '')}
        >
          <SelectTrigger>
            <span>
              {selectedTechnician
                ? techniciansData?.data.find(
                    (candidate) => candidate.id === selectedTechnician,
                  )?.name
                : t`Selecione um técnico…`}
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
