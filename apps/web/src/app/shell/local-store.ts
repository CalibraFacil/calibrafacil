import { useSyncExternalStore } from 'react'

export type LocalStore<T> = {
  get: (key: string) => T
  set: (key: string, value: T) => void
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
  parse: (raw: unknown) => T | undefined
  fallback: T
}): LocalStore<T> {
  const listeners = new Set<() => void>()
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
      } catch {}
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
