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

/**
 * Asks before an in-app navigation throws away a settings form that shows
 * "Alterações não salvas". The router-owned gate is injected by the route
 * adapter (the feature stays free of router coupling); without one (tests,
 * embedded renders) nothing is blocked.
 *
 * Only in-app navigation is covered here, like the calibration worksheet:
 * the browser's own reload/close prompt is not armed for a form this small.
 */
export function SettingsLeaveGuard({
  Gate,
  dirty,
  what,
}: {
  Gate: UnsavedChangesGate
  dirty: boolean
  /** What would be lost, after "As alterações" ("do seu perfil", "da organização"). */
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
