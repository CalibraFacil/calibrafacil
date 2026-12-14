import { useSyncExternalStore } from 'react'
import { parseAsString, useQueryStates } from 'nuqs'

import { useSession } from '@calibra-facil/auth/client'

import { useDashboardContextState } from '@/contexts/dashboard-context'

type PersonalView = {
  id: string
  name: string
  search: Readonly<Record<string, string>>
}

export type PersonalViewsControl = {
  views: ReadonlyArray<PersonalView>
  activeId: string | null
  dirty: boolean
  apply: (id: string) => void
  save: (name: string) => void
  rename: (id: string, name: string) => void
  remove: (id: string) => void
}

const STORAGE_PREFIX = 'calibra-facil:saved-views:v1'
export const PERSONAL_VIEW_NAME_MAX = 40

const listeners = new Set<() => void>()
const snapshots = new Map<
  string,
  { raw: string | null; views: PersonalView[] }
>()
const EMPTY: PersonalView[] = []
const memory = new Map<string, string>()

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

function parseViews(raw: string | null): PersonalView[] {
  if (!raw) return EMPTY
  try {
    const parsed: unknown = JSON.parse(raw)
    if (!Array.isArray(parsed)) return EMPTY
    const views: PersonalView[] = []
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

function readViews(key: string | null): PersonalView[] {
  if (key === null) return EMPTY
  const raw = readRaw(key)
  const cached = snapshots.get(key)
  if (cached && cached.raw === raw) return cached.views
  const views = parseViews(raw)
  snapshots.set(key, { raw, views })
  return views
}

function writeViews(key: string, views: PersonalView[]) {
  const raw = JSON.stringify(views)
  try {
    window.localStorage.setItem(key, raw)
    memory.delete(key)
  } catch {
    memory.set(key, raw)
  }
  snapshots.set(key, { raw, views })
  for (const listener of listeners) listener()
}

function subscribe(listener: () => void) {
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

function sameSearch(
  a: Readonly<Record<string, string>>,
  b: Readonly<Record<string, string>>,
): boolean {
  const aKeys = Object.keys(a)
  const bKeys = Object.keys(b)
  return (
    aKeys.length === bKeys.length && aKeys.every((key) => a[key] === b[key])
  )
}

function newId(): string {
  try {
    return crypto.randomUUID()
  } catch {
    return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`
  }
}

export function usePersonalViews({
  listKey,
  keys,
  tabKey,
}: {
  listKey: string
  keys: readonly string[]
  tabKey?: string
}): PersonalViewsControl {
  const { data: session } = useSession()
  const { activeOrganizationId } = useDashboardContextState()
  const userId = session?.user.id
  const storageKey =
    userId && activeOrganizationId
      ? `${STORAGE_PREFIX}:${userId}:${activeOrganizationId}:${listKey}`
      : null

  const views = useSyncExternalStore(
    subscribe,
    () => readViews(storageKey),
    () => EMPTY,
  )

  const [params, setParams] = useQueryStates({
    ...Object.fromEntries(keys.map((key) => [key, parseAsString])),
    page: parseAsString,
    peek: parseAsString,
  })

  const current: Record<string, string> = {}
  for (const [key, value] of Object.entries(params)) {
    if (!keys.includes(key)) continue
    if (typeof value === 'string' && value.trim() !== '') current[key] = value
  }
  const active = views.find((view) => sameSearch(view.search, current))
  const beyondTab = Object.keys(current).some((key) => key !== tabKey)

  const update = (next: PersonalView[]) => {
    if (storageKey) writeViews(storageKey, next)
  }

  return {
    views,
    activeId: active?.id ?? null,
    dirty: beyondTab && active === undefined,
    apply: (id) => {
      const view = views.find((item) => item.id === id)
      if (!view) return
      void setParams({
        ...Object.fromEntries(
          keys.map((key) => [key, view.search[key] ?? null]),
        ),
        page: null,
        peek: null,
      })
    },
    save: (name) => {
      const trimmed = name.trim().slice(0, PERSONAL_VIEW_NAME_MAX)
      if (!trimmed) return
      update([...views, { id: newId(), name: trimmed, search: current }])
    },
    rename: (id, name) => {
      const trimmed = name.trim().slice(0, PERSONAL_VIEW_NAME_MAX)
      if (!trimmed) return
      update(
        views.map((view) =>
          view.id === id ? { ...view, name: trimmed } : view,
        ),
      )
    },
    remove: (id) => update(views.filter((view) => view.id !== id)),
  }
}
