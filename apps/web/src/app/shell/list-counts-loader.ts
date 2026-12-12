import { useSyncExternalStore } from 'react'

/**
 * The views panel's list counts, loaded after the shell: `list-counts` reads
 * each counted list's URL filter and count query, which takes the requests,
 * service-order, jobs, methods and quality query modules with it. Imported
 * eagerly, they all sit in the initial graph of every page; loaded here, the
 * numbers arrive a moment after the panel (they are network reads anyway).
 */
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
      // A failed chunk load (offline, a new deploy) leaves the counts out;
      // the next subscriber tries again.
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

/** The list-counts module once loaded (`null` until then); starts the load. */
export function useListCountsModule(): ListCountsModule | null {
  return useSyncExternalStore(subscribe, snapshot, snapshot)
}
