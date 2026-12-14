import { createLocalStore, useLocalStore } from '@/app/shell/local-store'

import {
  parseStoredLens,
  resolveLens,
  type HomeLens,
} from '@/features/dashboard/home-model'

const homeLensStore = createLocalStore<HomeLens | null>({
  parse: (raw) => parseStoredLens(raw) ?? null,
  fallback: null,
})

function homeLensKey(userId: string | undefined): string {
  return `calibra:home:lens:${userId ?? 'anonymous'}`
}

export function useHomeLens(
  userId: string | undefined,
  available: readonly HomeLens[],
): [HomeLens, (lens: HomeLens) => void] {
  const key = homeLensKey(userId)
  const stored = useLocalStore(homeLensStore, key)
  const setLens = (lens: HomeLens) => homeLensStore.set(key, lens)
  return [resolveLens(stored, available), setLens]
}
