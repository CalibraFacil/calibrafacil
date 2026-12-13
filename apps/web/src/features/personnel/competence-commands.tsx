import { useState, type ReactNode } from 'react'
import { useNavigate } from '@tanstack/react-router'
import { t } from '@lingui/core/macro'
import { useMutation, useQueryClient } from '@tanstack/react-query'

import { COMPETENCE_MACHINE } from '@calibra-facil/schemas/machines'
import { Button } from '@calibra-facil/ui/button'
import { Field } from '@calibra-facil/ui/field'
import { DatePicker } from '@calibra-facil/ui/date-picker'
import type { PageAction } from '@calibra-facil/ui/page-header'
import { Textarea } from '@calibra-facil/ui/textarea'
import { toast } from '@calibra-facil/ui/toast-facade'
import { isLabManagerRole, useCurrentRole } from '@/hooks/use-current-role'
import { calibraApi } from '@/utils/api'
import { dashboardKeys } from '@/features/dashboard/keys'
import { AssignTrainingDialog } from '@/features/personnel/components/assign-training-dialog'
import {
  canCancelCompetenceStatus,
  canRenewCompetenceStatus,
  createCompetenceEvaluationPayload,
  getTodayDateInputValue,
} from '@/features/personnel/detail-model'
import { competenceKeys } from '@/features/personnel/keys'
import type { CompetenceStatus } from '@/features/personnel/types'
import { ConfirmActionDialog } from '@/shared/confirm-action-dialog'
import { pageHeaderFocusTarget } from '@/shared/page-header-focus'
import {
  RecordActionDialog,
  useResetWhenClosed,
} from '@/shared/record-action-dialog'

type CommandDialog =
  | 'assign'
  | 'evaluate'
  | 'renew'
  | 'suspend'
  | 'cancel'
  | 'delete'

type EvaluationPayload = ReturnType<typeof createCompetenceEvaluationPayload>

type CompetenceForCommands = {
  status: CompetenceStatus
  userId: string | null
  userName: string | null
}

/**
 * The commands of a competence's lifecycle, as the header offers them. What
 * COMPETENCE_MACHINE allows from the current status decides which one is the
 * next step (the primary button), which are secondary and which sit in the "…"
 * menu; each command that cannot be undone names its consequence in a
 * confirmation. The dialogs are returned for the page to render.
 */
export function useCompetenceCommands(
  id: string,
  competence: CompetenceForCommands | undefined,
): {
  primaryAction: ReactNode
  actions: PageAction[]
  menuActions: PageAction[]
  dialogs: ReactNode
} {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const currentRole = useCurrentRole()
  const [dialog, setDialog] = useState<CommandDialog | null>(null)
  const closeDialog = () => setDialog(null)
  const setOpen = (target: CommandDialog) => (open: boolean) => {
    // A failure shown inside a dialog belongs to that attempt: reopening
    // starts clean.
    if (!open) {
      evaluateMutation.reset()
      renewMutation.reset()
      transitionMutation.reset()
      cancelMutation.reset()
      deleteMutation.reset()
    }
    setDialog((current) =>
      open ? target : current === target ? null : current,
    )
  }

  const invalidateAll = () => {
    void queryClient.invalidateQueries({ queryKey: competenceKeys.detail(id) })
    void queryClient.invalidateQueries({ queryKey: competenceKeys.audit(id) })
    void queryClient.invalidateQueries({ queryKey: competenceKeys.all })
    void queryClient.invalidateQueries({ queryKey: competenceKeys.counts })
    void queryClient.invalidateQueries({ queryKey: competenceKeys.matrices })
    // "Competências a vencer" and "avaliações pendentes" read the dashboard.
    void queryClient.invalidateQueries({ queryKey: dashboardKeys.all })
  }

  const transitionMutation = useMutation({
    mutationFn: async (
      action: 'start-training' | 'complete-training' | 'suspend',
    ) => {
      const input = { params: { id } }
      switch (action) {
        case 'start-training':
          return calibraApi.competences.startTraining(input)
        case 'complete-training':
          return calibraApi.competences.completeTraining(input)
        case 'suspend':
          return calibraApi.competences.suspend(input)
      }
    },
    onSuccess: (_result, action) => {
      invalidateAll()
      toast.success(
        action === 'suspend' ? t`Competência suspensa` : t`Status atualizado`,
      )
      if (action === 'suspend') closeDialog()
    },
    // Starting and completing training fail as a toast (the button stays on the
    // page); suspending is confirmed in a dialog, which shows its own failure.
    onError: (err, action) => {
      if (action !== 'suspend') toast.error(err.message)
    },
  })

  const evaluateMutation = useMutation({
    mutationFn: (data: EvaluationPayload) =>
      calibraApi.competences.evaluate({ params: { id }, body: data }),
    onSuccess: (_result, data) => {
      invalidateAll()
      toast.success(
        data.passed
          ? t`Avaliação registrada: competência ativa`
          : t`Avaliação registrada: o técnico volta ao treinamento`,
      )
      closeDialog()
    },
    // A failure shows inside the dialog (`error`), not as a second toast.
  })

  const renewMutation = useMutation({
    mutationFn: (data: EvaluationPayload) =>
      calibraApi.competences.renew({ params: { id }, body: data }),
    onSuccess: () => {
      invalidateAll()
      toast.success(t`Competência renovada`)
      closeDialog()
    },
  })

  const cancelMutation = useMutation({
    mutationFn: (notes?: string) =>
      calibraApi.competences.cancel({ params: { id }, body: { notes } }),
    onSuccess: () => {
      invalidateAll()
      toast.success(t`Competência cancelada`)
      closeDialog()
    },
    // A failure shows inside the dialog (`error`), not as a second toast.
  })

  const deleteMutation = useMutation({
    mutationFn: () => calibraApi.competences.delete({ params: { id } }),
    onSuccess: async () => {
      invalidateAll()
      toast.success(t`Competência excluída`)
      closeDialog()
      await navigate({ to: '/dashboard/personnel' })
    },
    // A failure shows inside the dialog (`error`), not as a second toast.
  })

  if (!competence) {
    return { primaryAction: null, actions: [], menuActions: [], dialogs: null }
  }

  const { status } = competence
  const canAssign =
    COMPETENCE_MACHINE.canTransition(status, 'assign_training') &&
    status === 'REQUESTED' &&
    Boolean(competence.userId)
  const canStart = COMPETENCE_MACHINE.canTransition(status, 'start_training')
  const canComplete = COMPETENCE_MACHINE.canTransition(
    status,
    'complete_training',
  )
  const canEvaluate = COMPETENCE_MACHINE.canTransition(status, 'evaluate')
  const canSuspend = COMPETENCE_MACHINE.canTransition(status, 'suspend')
  const canRenew = canRenewCompetenceStatus(status)
  const canCancel = canCancelCompetenceStatus(status)
  const canDelete = isLabManagerRole(currentRole)
  const transitioning = transitionMutation.isPending

  const primaryAction = canAssign ? (
    <Button onClick={() => setDialog('assign')}>
      {t`Atribuir treinamento`}
    </Button>
  ) : canStart ? (
    <Button
      loading={transitioning}
      onClick={() => transitionMutation.mutate('start-training')}
    >
      {t`Iniciar treinamento`}
    </Button>
  ) : canComplete ? (
    <Button
      loading={transitioning}
      onClick={() => transitionMutation.mutate('complete-training')}
    >
      {t`Concluir treinamento`}
    </Button>
  ) : canEvaluate ? (
    <Button onClick={() => setDialog('evaluate')}>{t`Avaliar`}</Button>
  ) : canRenew ? (
    <Button onClick={() => setDialog('renew')}>{t`Renovar`}</Button>
  ) : null

  const actions: PageAction[] = canSuspend
    ? [{ label: t`Suspender`, onClick: () => setDialog('suspend') }]
    : []
  const menuActions: PageAction[] = [
    ...(canCancel
      ? [
          {
            label: t`Cancelar competência`,
            destructive: true,
            onClick: () => setDialog('cancel'),
          },
        ]
      : []),
    ...(canDelete
      ? [
          {
            label: t`Excluir competência`,
            destructive: true,
            onClick: () => setDialog('delete'),
          },
        ]
      : []),
  ]

  const subject = competence.userName ?? t`o técnico`

  const dialogs = (
    <>
      {competence.userId ? (
        <AssignTrainingDialog
          open={dialog === 'assign'}
          onOpenChange={setOpen('assign')}
          competenceId={id}
          userId={competence.userId}
          userName={competence.userName ?? t`Técnico`}
          onAssigned={() => {
            invalidateAll()
          }}
        />
      ) : null}
      <EvaluationDialog
        mode="evaluate"
        open={dialog === 'evaluate'}
        onOpenChange={setOpen('evaluate')}
        pending={evaluateMutation.isPending}
        error={evaluateMutation.error?.message}
        onSubmit={(data) => evaluateMutation.mutate(data)}
      />
      <EvaluationDialog
        mode="renew"
        open={dialog === 'renew'}
        onOpenChange={setOpen('renew')}
        pending={renewMutation.isPending}
        error={renewMutation.error?.message}
        onSubmit={(data) => renewMutation.mutate(data)}
      />
      <ConfirmActionDialog
        open={dialog === 'suspend'}
        onOpenChange={setOpen('suspend')}
        title={t`Suspender a competência de ${subject}?`}
        description={t`A competência passa a “Suspensa”: o técnico deixa de constar como qualificado neste escopo até uma renovação. O histórico é mantido.`}
        confirmLabel={t`Suspender`}
        destructive
        pending={transitioning}
        error={
          transitionMutation.variables === 'suspend'
            ? transitionMutation.error?.message
            : undefined
        }
        finalFocus={() => pageHeaderFocusTarget()}
        onConfirm={() => transitionMutation.mutate('suspend')}
      />
      <CancelDialog
        open={dialog === 'cancel'}
        onOpenChange={setOpen('cancel')}
        subject={subject}
        pending={cancelMutation.isPending}
        error={cancelMutation.error?.message}
        onSubmit={(notes) => cancelMutation.mutate(notes)}
      />
      <ConfirmActionDialog
        open={dialog === 'delete'}
        onOpenChange={setOpen('delete')}
        title={t`Excluir a competência de ${subject}?`}
        description={t`A competência sai da visualização principal e não pode ser recuperada por aqui; o registro é mantido como exclusão lógica para fins internos. Use apenas para cadastros feitos por engano.`}
        confirmLabel={t`Excluir`}
        destructive
        pending={deleteMutation.isPending}
        error={deleteMutation.error?.message}
        finalFocus={() => pageHeaderFocusTarget()}
        onConfirm={() => deleteMutation.mutate()}
      />
    </>
  )

  return { primaryAction, actions, menuActions, dialogs }
}

function CancelDialog({
  open,
  onOpenChange,
  subject,
  pending,
  error,
  onSubmit,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  subject: string
  pending: boolean
  error?: string
  onSubmit: (notes: string | undefined) => void
}) {
  const [notes, setNotes] = useState('')
  useResetWhenClosed(open, () => setNotes(''))
  return (
    <ConfirmActionDialog
      open={open}
      onOpenChange={onOpenChange}
      title={t`Cancelar a competência de ${subject}?`}
      description={t`A qualificação deixa de prosseguir e a competência fica no histórico como “Cancelada”. Não é possível retomá-la: para qualificar o técnico de novo, abra uma nova solicitação.`}
      confirmLabel={t`Cancelar competência`}
      // "Cancelar" next to "Cancelar competência" would read as the same button.
      cancelLabel={t`Voltar`}
      destructive
      pending={pending}
      error={error}
      finalFocus={() => pageHeaderFocusTarget()}
      onConfirm={() => onSubmit(notes.trim() || undefined)}
    >
      <Field label={t`Motivo (opcional)`}>
        <Textarea
          value={notes}
          onChange={(event) => setNotes(event.target.value)}
          placeholder={t`Por que esta competência foi cancelada?`}
          rows={3}
          disabled={pending}
        />
      </Field>
    </ConfirmActionDialog>
  )
}

/**
 * Evaluating has two outcomes, so nothing is a default: Enter in a field never
 * submits ("Aprovar" and "Reprovar" are both explicit buttons). Renewing has one
 * outcome and submits on Enter like any form.
 */
export function EvaluationDialog({
  mode,
  open,
  onOpenChange,
  pending,
  error,
  onSubmit,
}: {
  mode: 'evaluate' | 'renew'
  open: boolean
  onOpenChange: (open: boolean) => void
  pending: boolean
  error?: string
  onSubmit: (data: EvaluationPayload) => void
}) {
  const [notes, setNotes] = useState('')
  const [expiresAt, setExpiresAt] = useState<Date | undefined>(undefined)
  // The outcome last sent: the spinner belongs to that button, not to "Aprovar".
  const [outcome, setOutcome] = useState<'approve' | 'reject'>('approve')
  useResetWhenClosed(open, () => {
    setNotes('')
    setExpiresAt(undefined)
    setOutcome('approve')
  })
  const isRenewal = mode === 'renew'
  const payload = (passed: boolean) =>
    createCompetenceEvaluationPayload({
      passed,
      notes: notes.trim(),
      expiresAt: expiresAt ? getTodayDateInputValue(expiresAt) : '',
    })
  const send = (passed: boolean) => {
    if (pending) return
    setOutcome(passed ? 'approve' : 'reject')
    onSubmit(payload(passed))
  }

  return (
    <RecordActionDialog
      open={open}
      onOpenChange={onOpenChange}
      title={isRenewal ? t`Renovar competência` : t`Avaliar competência`}
      description={
        isRenewal
          ? t`Reativa a competência. Informe a nova data de expiração ou deixe vazio para uma competência sem expiração. A renovação fica registrada no histórico.`
          : t`Registre se o técnico está qualificado para este escopo. Aprovado, a competência fica ativa; reprovado, volta para “Treinamento atribuído” para nova capacitação.`
      }
      submitLabel={isRenewal ? t`Renovar` : t`Aprovar`}
      pending={pending}
      submitLoading={pending && outcome === 'approve'}
      error={error}
      submitOnEnter={isRenewal}
      finalFocus={() => pageHeaderFocusTarget()}
      onSubmit={() => send(true)}
      footerExtra={
        isRenewal ? null : (
          <Button
            type="button"
            variant="outline"
            loading={pending && outcome === 'reject'}
            focusableWhenDisabled
            disabled={pending}
            onClick={() => send(false)}
          >
            {t`Reprovar`}
          </Button>
        )
      }
    >
      <Field
        label={t`Data de expiração (opcional)`}
        description={
          isRenewal
            ? t`Deixe vazio para uma competência sem expiração.`
            : t`Vale só para “Aprovar”: “Reprovar” não registra data de expiração. Deixe vazio para uma competência sem expiração.`
        }
      >
        <DatePicker
          value={expiresAt}
          onChange={setExpiresAt}
          placeholder={t`Sem expiração`}
          // An expiry in the past would approve a competence already expired.
          calendarProps={{ disabled: { before: startOfToday() } }}
        />
      </Field>
      <Field label={t`Observações (opcional)`}>
        <Textarea
          value={notes}
          onChange={(event) => setNotes(event.target.value)}
          placeholder={t`Observações sobre a avaliação`}
          rows={3}
        />
      </Field>
    </RecordActionDialog>
  )
}

function startOfToday() {
  const now = new Date()
  return new Date(now.getFullYear(), now.getMonth(), now.getDate())
}
