import { useSyncExternalStore } from 'react'

type ListCountsModule = typeof import('./list-counts')

let loaded: ListCountsModule | null = null
let loading: Promise<void> | null = null
const listeners = new Set<() => void>()

function load() {
  loading ??= import('./list-counts').then(
    (module) => {
      loaded = module
      for (const listener of listeners) listener()
    },
    () => {
      loading = null
    },
  )
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  load()
  return () => {
    listeners.delete(listener)
  }
}

const snapshot = () => loaded

export function useListCountsModule(): ListCountsModule | null {
  return useSyncExternalStore(subscribe, snapshot, snapshot)
}
