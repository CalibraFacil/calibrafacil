import { plural, t } from '@lingui/core/macro'

import {
  type SyncActionResult,
  type SyncState,
  type SyncStatusSnapshot,
} from '@calibra-facil/contracts'

import {
  getBlockedEventsBannerLabel,
  getDeadEventsBannerLabel,
} from '@/runtime/sync-dead-events'

export type DesktopSyncAvailabilitySnapshot = {
  isDesktop: boolean
  state: SyncState
  lastSyncedAt: string | null
}

export type DataSourceIndicatorSnapshot = DesktopSyncAvailabilitySnapshot & {
  pendingOutboxCount: number
  pendingForOtherUserCount?: number
  deadOutboxCount?: number
  blockedOutboxCount?: number
  updateRequiredVersion?: string | null
  conflictCount: number
}

type DataSourceIndicatorVariant = 'default' | 'secondary' | 'error' | 'outline'

export type DataSourceIndicatorModel = {
  label: string
  title: string
  description: string
  variant: DataSourceIndicatorVariant
  className?: string
  dotClassName: string
}

export type DesktopManualSyncBridge = {
  startSync(): Promise<SyncActionResult>
}

export function updateRequiredMessage(minimumVersion: string): string {
  return t`Esta versão do Calibra Fácil Desktop não pode mais sincronizar. Atualize para a versão ${minimumVersion} ou posterior. Suas alterações pendentes foram mantidas e serão enviadas depois da atualização.`
}

export function isDesktopCloudOnlyUnavailableSnapshot(
  sync: DesktopSyncAvailabilitySnapshot,
  options: { isBrowserOnline?: boolean } = {},
) {
  if (!sync.isDesktop) return false

  if (options.isBrowserOnline === false) return true
  if (options.isBrowserOnline === true) {
    return sync.state === 'offline'
  }

  return (
    sync.state === 'offline' || (sync.state === 'error' && !sync.lastSyncedAt)
  )
}

export function getDataSourceIndicatorModel(
  sync: DataSourceIndicatorSnapshot,
): DataSourceIndicatorModel {
  const updateRequiredVersion = sync.updateRequiredVersion
  if (updateRequiredVersion) {
    return {
      label: t`Atualização necessária`,
      title: t`Atualize o aplicativo para sincronizar`,
      description: updateRequiredMessage(updateRequiredVersion),
      variant: 'error',
      dotClassName: 'bg-destructive',
    }
  }

  if (sync.state === 'auth_required') {
    return {
      label: t`Entre novamente`,
      title: t`Sessão expirada`,
      description: t`A nuvem recusou a sessão deste computador. Entre novamente para voltar a sincronizar; as alterações locais continuam guardadas.`,
      variant: 'error',
      dotClassName: 'bg-destructive',
    }
  }

  if (sync.conflictCount > 0 || sync.state === 'conflict') {
    return {
      label: t`Conflitos`,
      title: t`Conflitos de sincronização`,
      description: t`Há alterações locais que precisam de revisão antes de sincronizar com segurança.`,
      variant: 'error',
      dotClassName: 'bg-destructive',
    }
  }

  if (sync.state === 'syncing') {
    return {
      label: t`Sincronizando`,
      title: t`Sincronização em andamento`,
      description: t`O desktop está atualizando o cache local com os dados da nuvem.`,
      variant: 'secondary',
      className: 'text-blue-700 dark:text-blue-300',
      dotClassName: 'bg-blue-500',
    }
  }

  const deadLabel = getDeadEventsBannerLabel(sync.deadOutboxCount)
  if (deadLabel) {
    return {
      label: t`Recusadas`,
      title: t`Alterações recusadas pela nuvem`,
      description: t`${deadLabel} Revise-as em Conflitos de sincronização: descarte ou tente novamente.`,
      variant: 'error',
      dotClassName: 'bg-destructive',
    }
  }

  const blockedLabel = getBlockedEventsBannerLabel(sync.blockedOutboxCount)
  if (blockedLabel) {
    return {
      label: t`Aguardando decisão`,
      title: t`Alterações aguardando outra alteração`,
      description: t`${blockedLabel} Revise-as em Conflitos de sincronização.`,
      variant: 'outline',
      className: 'text-amber-700 dark:text-amber-300',
      dotClassName: 'bg-amber-500',
    }
  }

  if (sync.pendingOutboxCount > 0) {
    const forOtherUser = Math.min(
      sync.pendingForOtherUserCount ?? 0,
      sync.pendingOutboxCount,
    )
    const own = sync.pendingOutboxCount - forOtherUser

    if (own === 0) {
      return {
        label: t`Pendente`,
        title: t`Alterações de outro usuário`,
        description: plural(forOtherUser, {
          0: '0 alterações de outro usuário aguardam esse usuário entrar para serem enviadas.',
          one: '# alteração de outro usuário aguarda esse usuário entrar para ser enviada.',
          other:
            '# alterações de outro usuário aguardam esse usuário entrar para serem enviadas.',
        }),
        variant: 'outline',
        className: 'text-amber-700 dark:text-amber-300',
        dotClassName: 'bg-amber-500',
      }
    }

    const ownDescription = plural(own, {
      0: '0 alterações aguardando envio para a nuvem.',
      one: '# alteração aguardando envio para a nuvem.',
      other: '# alterações aguardando envio para a nuvem.',
    })
    const otherDescription =
      forOtherUser === 0
        ? ''
        : ` ${plural(forOtherUser, {
            0: 'Mais 0 alterações de outro usuário aguardam esse usuário entrar.',
            one: 'Mais # alteração de outro usuário aguarda esse usuário entrar.',
            other:
              'Mais # alterações de outro usuário aguardam esse usuário entrar.',
          })}`

    return {
      label: t`Pendente`,
      title: t`Alterações locais pendentes`,
      description: `${ownDescription}${otherDescription}`,
      variant: 'outline',
      className: 'text-amber-700 dark:text-amber-300',
      dotClassName: 'bg-amber-500',
    }
  }

  if (sync.state === 'offline') {
    return {
      label: sync.lastSyncedAt ? t`Cache offline` : t`Cache indisponível`,
      title: sync.lastSyncedAt
        ? t`Usando cache local`
        : t`Dados offline ainda não estão prontos`,
      description: sync.lastSyncedAt
        ? t`A nuvem não está disponível; telas compatíveis usam dados sincronizados localmente.`
        : t`Conecte à internet e sincronize antes de depender do modo offline.`,
      variant: sync.lastSyncedAt ? 'outline' : 'error',
      className: sync.lastSyncedAt
        ? 'text-amber-700 dark:text-amber-300'
        : undefined,
      dotClassName: sync.lastSyncedAt ? 'bg-amber-500' : 'bg-destructive',
    }
  }

  if (sync.state === 'error') {
    return {
      label: sync.lastSyncedAt ? t`Atenção` : t`Cache não pronto`,
      title: t`Sincronização precisa de atenção`,
      description: sync.lastSyncedAt
        ? t`Telas operacionais seguem usando o cache local mais recente; telas cloud-only podem exigir conexão.`
        : t`O cache local ainda não tem bootstrap completo para fallback offline.`,
      variant: 'error',
      dotClassName: 'bg-destructive',
    }
  }

  if (sync.isDesktop && sync.lastSyncedAt) {
    return {
      label: t`Cache local`,
      title: t`Fonte de dados: cache local`,
      description: t`Telas operacionais usam dados locais sincronizados e atualizam a nuvem em segundo plano.`,
      variant: 'secondary',
      className: 'text-emerald-700 dark:text-emerald-300',
      dotClassName: 'bg-emerald-500',
    }
  }

  return {
    label: t`Nuvem`,
    title: t`Fonte de dados: nuvem`,
    description: t`O desktop está usando a API da nuvem para manter paridade com o web app.`,
    variant: 'secondary',
    className: 'text-emerald-700 dark:text-emerald-300',
    dotClassName: 'bg-emerald-500',
  }
}

export async function runDesktopManualSync(
  bridge: DesktopManualSyncBridge,
  refresh: () => Promise<unknown>,
) {
  const result = await bridge.startSync()
  await refresh()

  if (!result.ok) {
    throw new Error(result.message ?? t`Falha ao sincronizar cache local.`)
  }
}

export function syncCompletionClearedBlockers(
  previous: Pick<
    SyncStatusSnapshot,
    'lastSyncedAt' | 'pendingOutboxCount'
  > | null,
  next: Pick<SyncStatusSnapshot, 'lastSyncedAt' | 'pendingOutboxCount'>,
): boolean {
  if (!previous) return false

  if (next.pendingOutboxCount === 0 && previous.pendingOutboxCount > 0) {
    return true
  }

  if (next.pendingOutboxCount < previous.pendingOutboxCount) return false

  return (
    next.lastSyncedAt !== null && next.lastSyncedAt !== previous.lastSyncedAt
  )
}
