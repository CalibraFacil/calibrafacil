import { t } from '@lingui/core/macro'

export function isUnauthenticatedError(error: unknown): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    Reflect.get(error, 'status') === 401
  )
}

export function shouldRetryQuery(failureCount: number, error: unknown) {
  return !isUnauthenticatedError(error) && failureCount < 3
}

export type SessionExpiryDeps = {
  currentLocation: () => string
  notify: (actions: { onSignIn: () => void; onDismiss: () => void }) => void
  goToSignIn: (redirect: string) => void
  prepareSignIn?: () => void
}

export function sessionExpiredDescription(isDesktop: boolean) {
  return isDesktop
    ? t`Entre novamente para continuar e sincronizar. Leituras não salvas podem ser mantidas como rascunho e as alterações locais continuam guardadas.`
    : t`Entre novamente para continuar. Leituras não salvas podem ser mantidas como rascunho.`
}

export function createSessionExpiryHandler(deps: SessionExpiryDeps) {
  let noticeShown = false
  return (error: unknown) => {
    if (!isUnauthenticatedError(error) || noticeShown) return
    noticeShown = true
    const location = deps.currentLocation()
    deps.notify({
      onSignIn: () => {
        noticeShown = false
        deps.prepareSignIn?.()
        deps.goToSignIn(
          location.startsWith('/sign-in') ? '/dashboard' : location,
        )
      },
      onDismiss: () => {
        noticeShown = false
      },
    })
  }
}
