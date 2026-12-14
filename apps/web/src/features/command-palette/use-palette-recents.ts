import { useSession } from '@calibra-facil/auth/client'

import { useLocalStore } from '@/app/shell/local-store'
import { useRecordLabels } from '@/app/shell/record-labels'
import {
  recordMemoryKey,
  recordMemoryStore,
  recordNoun,
  type RememberedRecord,
} from '@/app/shell/record-memory'
import { useDashboardContextState } from '@/contexts/dashboard-context'
import { useDesktopCloudOnlyUnavailable } from '@/runtime/sync-status'

export type PaletteRecent = {
  key: string
  label: string
  noun: string
  href: string
  pinned: boolean
}

const ANONYMOUS_KEY = 'calibra:shell:records:anonymous'

function fallbackLabel(record: RememberedRecord): string {
  const noun = recordNoun(record.kind)
  return record.id.length <= 8 ? `${noun} ${record.id}` : noun
}

export function usePaletteRecents(): PaletteRecent[] {
  const { data: session } = useSession()
  const { activeOrganizationId, isContextSwitching } =
    useDashboardContextState()
  const offline = useDesktopCloudOnlyUnavailable()
  const key = recordMemoryKey(session?.user.id, activeOrganizationId)
  const memory = useLocalStore(recordMemoryStore, key ?? ANONYMOUS_KEY)

  const pinnedKeys = new Set(
    memory.pinned.map((record) => `${record.kind}:${record.id}`),
  )
  const records = [
    ...memory.pinned,
    ...memory.recent.filter(
      (record) => !pinnedKeys.has(`${record.kind}:${record.id}`),
    ),
  ]
  const fetched = useRecordLabels(
    records,
    key !== null && !offline && !isContextSwitching,
  )

  if (key === null) return []
  return records.map((record) => ({
    key: `${record.kind}:${record.id}`,
    label: record.label ?? fetched.get(record.path) ?? fallbackLabel(record),
    noun: recordNoun(record.kind),
    href: record.path,
    pinned: pinnedKeys.has(`${record.kind}:${record.id}`),
  }))
}
