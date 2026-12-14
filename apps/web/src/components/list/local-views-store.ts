export type LocalView = {
  id: string
  name: string
  search: Readonly<Record<string, string>>
}

const STORAGE_PREFIX = 'calibra-facil:saved-views:v1'

const listeners = new Set<() => void>()
const snapshots = new Map<string, { raw: string | null; views: LocalView[] }>()
const EMPTY: LocalView[] = []
const memory = new Map<string, string>()

export function localViewsKey(
  userId: string | undefined,
  organizationId: string | null,
  listKey: string,
): string | null {
  return userId && organizationId
    ? `${STORAGE_PREFIX}:${userId}:${organizationId}:${listKey}`
    : null
}

function readRaw(key: string): string | null {
  const held = memory.get(key)
  if (held !== undefined) return held
  try {
    return window.localStorage.getItem(key)
  } catch {
    return null
  }
}

function isRecordOfStrings(value: unknown): value is Record<string, string> {
  if (typeof value !== 'object' || value === null || Array.isArray(value))
    return false
  return Object.values(value).every((entry) => typeof entry === 'string')
}

function parseViews(raw: string | null): LocalView[] {
  if (!raw) return EMPTY
  try {
    const parsed: unknown = JSON.parse(raw)
    if (!Array.isArray(parsed)) return EMPTY
    const views: LocalView[] = []
    for (const item of parsed) {
      if (typeof item !== 'object' || item === null) continue
      const id: unknown = Reflect.get(item, 'id')
      const name: unknown = Reflect.get(item, 'name')
      const search: unknown = Reflect.get(item, 'search')
      if (
        typeof id === 'string' &&
        typeof name === 'string' &&
        isRecordOfStrings(search)
      ) {
        views.push({ id, name, search })
      }
    }
    return views
  } catch {
    return EMPTY
  }
}

export function readLocalViews(key: string | null): LocalView[] {
  if (key === null) return EMPTY
  const raw = readRaw(key)
  const cached = snapshots.get(key)
  if (cached && cached.raw === raw) return cached.views
  const views = parseViews(raw)
  snapshots.set(key, { raw, views })
  return views
}

export function writeLocalViews(key: string, views: LocalView[]) {
  const raw = views.length === 0 ? null : JSON.stringify(views)
  try {
    if (raw === null) window.localStorage.removeItem(key)
    else window.localStorage.setItem(key, raw)
    memory.delete(key)
  } catch {
    if (raw === null) memory.delete(key)
    else memory.set(key, raw)
  }
  snapshots.set(key, { raw, views })
  for (const listener of listeners) listener()
}

export function subscribeLocalViews(listener: () => void) {
  listeners.add(listener)
  const onStorage = (event: StorageEvent) => {
    if (event.key?.startsWith(STORAGE_PREFIX)) listener()
  }
  window.addEventListener('storage', onStorage)
  return () => {
    listeners.delete(listener)
    window.removeEventListener('storage', onStorage)
  }
}

export function newLocalViewId(): string {
  try {
    return crypto.randomUUID()
  } catch {
    return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`
  }
}
