import { t } from '@lingui/core/macro'
import { Trans } from '@lingui/react/macro'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@calibra-facil/ui/alert-dialog'
import { useMountEffect } from '@calibra-facil/ui/use-mount-effect'
import type { UnsavedChangesGate } from '@/lib/unsaved-changes-gate'
import {
  clearExecutionDraft,
  writeExecutionDraft,
  type ExecutionDraftScope,
  type ExecutionFormValues,
} from '@/features/jobs/execution-draft'

export const EXECUTION_DRAFT_DEBOUNCE_MS = 800

export function ExecutionDraftSync({
  scope,
  values,
  dirty,
  suspended,
  baseUpdatedAt,
}: {
  scope: ExecutionDraftScope | null
  values: ExecutionFormValues
  dirty: boolean
  suspended: boolean
  baseUpdatedAt: string | null
}) {
  useMountEffect(() => {
    if (!dirty) {
      if (scope && !suspended) clearExecutionDraft(scope)
      return undefined
    }

    const flush = () => {
      if (scope && !suspended) {
        writeExecutionDraft({ scope, values, baseUpdatedAt })
      }
    }
    const handleBeforeUnload = (event: BeforeUnloadEvent) => {
      flush()
      event.preventDefault()
      event.returnValue = ''
    }

    const timer = window.setTimeout(flush, EXECUTION_DRAFT_DEBOUNCE_MS)
    window.addEventListener('beforeunload', handleBeforeUnload)
    window.addEventListener('pagehide', flush)

    return () => {
      window.clearTimeout(timer)
      window.removeEventListener('beforeunload', handleBeforeUnload)
      window.removeEventListener('pagehide', flush)
    }
  })

  return null
}

export function ExecutionNavigationGuard({
  Gate,
  shouldBlock,
  draftKept,
  onBeforeLeave,
}: {
  Gate: UnsavedChangesGate
  shouldBlock: () => boolean
  draftKept: boolean
  onBeforeLeave: () => void
}) {
  return (
    <Gate shouldBlock={shouldBlock}>
      {(blocker) => (
        <ExecutionLeaveDialog
          open={blocker.status === 'blocked'}
          draftKept={draftKept}
          onStay={() => {
            if (blocker.status === 'blocked') blocker.reset()
          }}
          onLeave={() => {
            if (blocker.status !== 'blocked') return
            onBeforeLeave()
            blocker.proceed()
          }}
        />
      )}
    </Gate>
  )
}

function ExecutionLeaveDialog({
  open,
  draftKept,
  onStay,
  onLeave,
}: {
  open: boolean
  draftKept: boolean
  onStay: () => void
  onLeave: () => void
}) {
  return (
    <AlertDialog
      open={open}
      onOpenChange={(nextOpen) => {
        if (!nextOpen) onStay()
      }}
    >
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>
            <Trans>Sair sem salvar?</Trans>
          </AlertDialogTitle>
          <AlertDialogDescription>
            {draftKept
              ? t`Há leituras não salvas nesta calibração. Um rascunho local será mantido neste dispositivo e poderá ser restaurado ao reabrir a execução.`
              : t`Há leituras não salvas nesta calibração. Elas serão perdidas se você sair agora.`}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>
            <Trans>Continuar editando</Trans>
          </AlertDialogCancel>
          <AlertDialogAction onClick={onLeave} variant="destructive">
            <Trans>Sair sem salvar</Trans>
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}

export function ExecutionDraftRestoreDialog({
  open,
  onRestore,
  onDiscard,
}: {
  open: boolean
  onRestore: () => void
  onDiscard: () => void
}) {
  return (
    <AlertDialog open={open} onOpenChange={() => {}}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>
            <Trans>Restaurar rascunho não salvo?</Trans>
          </AlertDialogTitle>
          <AlertDialogDescription>
            <Trans>
              Encontramos leituras digitadas neste dispositivo que não chegaram
              a ser salvas e são mais recentes que os dados do servidor.
            </Trans>
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel onClick={onDiscard}>
            <Trans>Descartar</Trans>
          </AlertDialogCancel>
          <AlertDialogAction onClick={onRestore}>
            <Trans>Restaurar</Trans>
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
