import { useSyncExternalStore } from 'react'

/**
 * A per-browser value kept in localStorage, read through
 * `useSyncExternalStore` so every reader re-renders on a write (and on a write
 * from another tab). Storage can be missing or throw (private windows, blocked
 * site data, previews): every access is guarded and the value falls back to
 * `fallback`, so the shell renders the same without it. Only conveniences live
 * here (the collapsed panel, pinned and recent records), never state that must
 * survive.
 */
export type LocalStore<T> = {
  get: (key: string) => T
  set: (key: string, value: T) => void
  /** Forgets every key that starts with `prefix` (storage and memory). */
  removeByPrefix: (prefix: string) => void
  subscribe: (callback: () => void) => () => void
}

function readRaw(key: string): string | null {
  try {
    return window.localStorage.getItem(key)
  } catch {
    return null
  }
}

export function createLocalStore<T>({
  parse,
  fallback,
}: {
  /** Turns the stored JSON back into a value; `undefined` means "unusable". */
  parse: (raw: unknown) => T | undefined
  fallback: T
}): LocalStore<T> {
  const listeners = new Set<() => void>()
  // One snapshot per key and raw string, so an unchanged read returns the
  // same object (`useSyncExternalStore` compares snapshots by identity).
  const cache = new Map<string, { raw: string | null; value: T }>()

  const read = (key: string): T => {
    const raw = readRaw(key)
    const cached = cache.get(key)
    if (cached && cached.raw === raw) return cached.value
    let value = fallback
    if (raw !== null) {
      try {
        value = parse(JSON.parse(raw)) ?? fallback
      } catch {
        value = fallback
      }
    }
    cache.set(key, { raw, value })
    return value
  }

  const notify = () => {
    for (const listener of listeners) listener()
  }

  return {
    get: read,
    set: (key, value) => {
      try {
        window.localStorage.setItem(key, JSON.stringify(value))
      } catch {
        // Storage unavailable or full (a quota error with reads still
        // working): keep the value for this page only, cached against what
        // storage holds now, so the next read returns it instead of the
        // stale stored value.
        cache.set(key, { raw: readRaw(key), value })
      }
      notify()
    },
    removeByPrefix: (prefix) => {
      for (const key of cache.keys()) {
        if (key.startsWith(prefix)) cache.delete(key)
      }
      try {
        const storage = window.localStorage
        const keys: string[] = []
        for (let index = 0; index < storage.length; index += 1) {
          const key = storage.key(index)
          if (key?.startsWith(prefix)) keys.push(key)
        }
        for (const key of keys) storage.removeItem(key)
      } catch {
        // Storage unavailable: nothing was kept there.
      }
      notify()
    },
    subscribe: (callback) => {
      listeners.add(callback)
      const onStorage = (event: StorageEvent) => {
        if (event.storageArea === window.localStorage) callback()
      }
      window.addEventListener('storage', onStorage)
      return () => {
        listeners.delete(callback)
        window.removeEventListener('storage', onStorage)
      }
    },
  }
}

export function useLocalStore<T>(store: LocalStore<T>, key: string): T {
  return useSyncExternalStore(
    store.subscribe,
    () => store.get(key),
    () => store.get(key),
  )
}
