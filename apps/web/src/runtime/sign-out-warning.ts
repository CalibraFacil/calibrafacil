import { plural, t } from '@lingui/core/macro'

export type SignOutWarning = {
  title: string
  description: string
  confirmLabel: string
}

export function resolveSignOutWarning({
  isDesktop,
  pendingOutboxCount,
}: {
  isDesktop: boolean
  pendingOutboxCount: number
}): SignOutWarning | null {
  if (!isDesktop) return null
  if (!Number.isFinite(pendingOutboxCount) || pendingOutboxCount <= 0) {
    return null
  }

  const count = Math.trunc(pendingOutboxCount)

  return {
    title: plural(count, {
      0: '0 alterações ainda não foram enviadas',
      one: '# alteração ainda não foi enviada',
      other: '# alterações ainda não foram enviadas',
    }),
    description: t`Elas ficam salvas neste computador, na sua conta, e serão enviadas quando você entrar novamente com conexão. Nenhum outro usuário deste computador terá acesso a elas.`,
    confirmLabel: t`Sair mesmo assim`,
  }
}
