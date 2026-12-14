import { t } from '@lingui/core/macro'
import { useSyncExternalStore } from 'react'
import { onlineManager, useQueryClient } from '@tanstack/react-query'
import { RefreshCwIcon, WifiOffIcon } from 'lucide-react'

import { Button } from '@calibra-facil/ui/button'
import { STATUS_TONE } from '@calibra-facil/ui/status-tone'
import { cn } from '@calibra-facil/ui/utils'

import { useSyncStatus } from '@/runtime/sync-status'

function subscribe(listener: () => void) {
  return onlineManager.subscribe(listener)
}

function readOnline() {
  return onlineManager.isOnline()
}

function readServerOnline() {
  return true
}

export function useCloudConnectionLost(): boolean {
  const sync = useSyncStatus()
  const online = useSyncExternalStore(subscribe, readOnline, readServerOnline)
  return !sync.isDesktop && !online
}

export function ConnectionStatus({ compact = false }: { compact?: boolean }) {
  const lost = useCloudConnectionLost()
  const queryClient = useQueryClient()
  if (!lost) return null

  const retry = () => {
    void queryClient.refetchQueries({ type: 'active' })
  }

  if (compact) {
    return (
      <span
        role="status"
        className={cn(
          'flex items-center gap-1 px-1 text-xs font-medium',
          STATUS_TONE.critical.text,
        )}
      >
        <WifiOffIcon aria-hidden className="size-4" />
        <span className="max-[22rem]:sr-only">{t`Sem conexão`}</span>
      </span>
    )
  }

  return (
    <div
      role="status"
      className="flex min-h-8 items-center justify-between gap-2 px-1"
    >
      <span
        className={cn(
          'flex min-w-0 items-center gap-1.5 text-xs font-medium',
          STATUS_TONE.critical.text,
        )}
      >
        <WifiOffIcon aria-hidden className="size-3.5 shrink-0" />
        <span className="truncate">{t`Sem conexão`}</span>
      </span>
      <Button type="button" variant="ghost" size="xs" onClick={retry}>
        <RefreshCwIcon aria-hidden />
        {t`Tentar de novo`}
      </Button>
    </div>
  )
}
