import { t } from '@lingui/core/macro'
import { useQueryClient } from '@tanstack/react-query'
import { useLocation, useRouter } from '@tanstack/react-router'
import {
  CopyIcon,
  ExternalLinkIcon,
  LinkIcon,
  PinIcon,
  PinOffIcon,
} from 'lucide-react'
import { useSession } from '@calibra-facil/auth/client'
import { toast } from '@calibra-facil/ui/toast-facade'

import { useLocalStore } from '@/app/shell/local-store'
import { cachedRecordLabel, useRecordLabels } from '@/app/shell/record-labels'
import {
  isPinned,
  recordMemoryKey,
  recordMemoryStore,
  recordNoun,
  recordRefFromPath,
  withPinToggled,
  type RecordRef,
} from '@/app/shell/record-memory'
import { useDashboardContextState } from '@/contexts/dashboard-context'
import { useDesktopCloudOnlyUnavailable } from '@/runtime/sync-status'

import type { PaletteCommand } from './commands'

export type RecordScope = {
  ref: RecordRef
  noun: string
  label: string | null
  commands: PaletteCommand[]
}

const NO_MEMORY_KEY = 'calibra:shell:records:anonymous'

function copy(text: string, done: string) {
  void navigator.clipboard
    ?.writeText(text)
    .then(() => toast.success(done))
    .catch(() => toast.error(t`Não foi possível copiar`))
}

export function useRecordScope(): RecordScope | null {
  const router = useRouter()
  const queryClient = useQueryClient()
  const { pathname } = useLocation()
  const { data: session } = useSession()
  const { activeOrganizationId, isContextSwitching } =
    useDashboardContextState()
  const offline = useDesktopCloudOnlyUnavailable()
  const ref = recordRefFromPath(pathname)
  const memoryKey = recordMemoryKey(session?.user.id, activeOrganizationId)
  const memory = useLocalStore(recordMemoryStore, memoryKey ?? NO_MEMORY_KEY)
  const cached = ref ? cachedRecordLabel(queryClient, ref) : null
  const fetched = useRecordLabels(
    ref && !cached ? [{ ...ref, label: null }] : [],
    !offline && !isContextSwitching,
  )
  if (!ref) return null

  const label = cached ?? fetched.get(ref.path) ?? null
  const noun = recordNoun(ref.kind)
  const href =
    typeof window === 'undefined'
      ? ref.path
      : new URL(router.history.createHref(ref.path), window.location.origin)
          .href
  const pinned = isPinned(memory, ref)

  const commands: PaletteCommand[] = []
  if (label) {
    commands.push({
      id: 'record-copy-label',
      section: 'record',
      label: t`Copiar “${label}”`,
      icon: <CopyIcon aria-hidden="true" />,
      keywords: [t`copiar`, t`código`, t`número`],
      featured: true,
      run: () => copy(label, t`${label} copiado`),
    })
  }
  commands.push(
    {
      id: 'record-copy-link',
      section: 'record',
      label: t`Copiar link`,
      icon: <LinkIcon aria-hidden="true" />,
      keywords: [t`copiar`, t`endereço`, t`url`, t`compartilhar`],
      featured: true,
      run: () => copy(href, t`Link copiado`),
    },
    {
      id: 'record-new-tab',
      section: 'record',
      label: t`Abrir em nova aba`,
      icon: <ExternalLinkIcon aria-hidden="true" />,
      keywords: [t`aba`, t`janela`],
      featured: true,
      run: () => {
        window.open(href, '_blank', 'noopener,noreferrer')
      },
    },
  )
  if (memoryKey) {
    commands.push({
      id: 'record-pin',
      section: 'record',
      label: pinned ? t`Desafixar do painel` : t`Fixar no painel`,
      icon: pinned ? (
        <PinOffIcon aria-hidden="true" />
      ) : (
        <PinIcon aria-hidden="true" />
      ),
      keywords: [t`fixar`, t`favorito`, t`atalho`],
      featured: true,
      run: () => {
        recordMemoryStore.set(
          memoryKey,
          withPinToggled(recordMemoryStore.get(memoryKey), { ...ref, label }),
        )
      },
    })
  }
  return { ref, noun, label, commands }
}
