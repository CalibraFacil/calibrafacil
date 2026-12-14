import { t } from '@lingui/core/macro'
import { Trans } from '@lingui/react/macro'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogPopup,
  AlertDialogTitle,
} from '@calibra-facil/ui/alert-dialog'

import type { UnsavedChangesGate } from '@/lib/unsaved-changes-gate'

export function SettingsLeaveGuard({
  Gate,
  dirty,
  what,
}: {
  Gate: UnsavedChangesGate
  dirty: boolean
  what: string
}) {
  return (
    <Gate shouldBlock={() => dirty}>
      {(blocker) => (
        <AlertDialog
          open={blocker.status === 'blocked'}
          onOpenChange={(open) => {
            if (!open && blocker.status === 'blocked') blocker.reset()
          }}
        >
          <AlertDialogPopup>
            <AlertDialogHeader>
              <AlertDialogTitle>{t`Sair sem salvar?`}</AlertDialogTitle>
              <AlertDialogDescription>
                <Trans>
                  As alterações {what} ainda não foram salvas e serão perdidas
                  se você sair agora.
                </Trans>
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>{t`Continuar editando`}</AlertDialogCancel>
              <AlertDialogAction
                variant="destructive"
                onClick={() => {
                  if (blocker.status === 'blocked') blocker.proceed()
                }}
              >
                {t`Sair sem salvar`}
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogPopup>
        </AlertDialog>
      )}
    </Gate>
  )
}
