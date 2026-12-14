import { useSyncExternalStore } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { t } from '@lingui/core/macro'
import { parseAsString, useQueryStates } from 'nuqs'

import { useSession } from '@calibra-facil/auth/client'
import type { ListViewKey, ListViewsResponse } from '@calibra-facil/contracts'
import { toast } from '@calibra-facil/ui/toast-facade'

import { useDashboardContextState } from '@/contexts/dashboard-context'
import { isDesktopRuntime } from '@/runtime/desktop'
import { calibraApi } from '@/utils/api'

import {
  localViewsKey,
  newLocalViewId,
  readLocalViews,
  subscribeLocalViews,
  writeLocalViews,
  type LocalView,
} from './local-views-store'

export const SAVED_VIEW_NAME_MAX = 40

export type SavedViewScope = 'personal' | 'lab' | 'device'

export type SavedViewItem = {
  id: string
  name: string
  scope: SavedViewScope
  canManage: boolean
  search: Readonly<Record<string, string>>
}

export type SavedViewsControl = {
  views: ReadonlyArray<SavedViewItem>
  activeId: string | null
  dirty: boolean
  saveScopes: ReadonlyArray<SavedViewScope>
  apply: (id: string) => void
  save: (name: string, scope: SavedViewScope) => void
  rename: (id: string, name: string) => void
  remove: (id: string) => void
}

const EMPTY_LOCAL: LocalView[] = []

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

export const listViewKeys = {
  all: ['list-views'] as const,
  list: (organizationId: string | null, listKey: ListViewKey) =>
    [...listViewKeys.all, organizationId, listKey] as const,
}

async function fetchMovingLocalViews(
  listKey: ListViewKey,
  storageKey: string | null,
): Promise<ListViewsResponse> {
  const local = readLocalViews(storageKey)
  if (storageKey !== null && local.length > 0) {
    for (const view of local) {
      await calibraApi.listViews.create({
        body: {
          listKey,
          name: view.name.slice(0, SAVED_VIEW_NAME_MAX),
          params: { ...view.search },
          scope: 'personal',
        },
      })
    }
    writeLocalViews(storageKey, [])
  }
  return calibraApi.listViews.list({ query: { list: listKey } })
}

export function useSavedViews({
  listKey,
  keys,
  tabKey,
}: {
  listKey: ListViewKey
  keys: readonly string[]
  tabKey?: string
}): SavedViewsControl {
  const desktop = isDesktopRuntime()
  const queryClient = useQueryClient()
  const { data: session } = useSession()
  const { activeOrganizationId } = useDashboardContextState()
  const storageKey = localViewsKey(
    session?.user.id,
    activeOrganizationId,
    listKey,
  )

  const local = useSyncExternalStore(
    subscribeLocalViews,
    () => (desktop ? readLocalViews(storageKey) : EMPTY_LOCAL),
    () => EMPTY_LOCAL,
  )

  const queryKey = listViewKeys.list(activeOrganizationId, listKey)
  const remote = useQuery({
    queryKey,
    queryFn: () => fetchMovingLocalViews(listKey, storageKey),
    enabled: !desktop && storageKey !== null,
    staleTime: 60_000,
  })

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

  const views: SavedViewItem[] = desktop
    ? local.map((view) => ({
        id: view.id,
        name: view.name,
        scope: 'device',
        canManage: true,
        search: view.search,
      }))
    : (remote.data?.data ?? []).map((view) => ({
        id: view.id,
        name: view.name,
        scope: view.scope,
        canManage: view.canManage,
        search: view.params,
      }))

  const active = views.find((view) => sameSearch(view.search, current))
  const beyondTab = Object.keys(current).some((key) => key !== tabKey)

  const refresh = () => queryClient.invalidateQueries({ queryKey })
  const failed = (fallback: string) => (error: unknown) => {
    toast.error(error instanceof Error ? error.message : fallback)
  }

  const create = useMutation({
    mutationFn: (input: { name: string; scope: 'personal' | 'lab' }) =>
      calibraApi.listViews.create({
        body: {
          listKey,
          name: input.name,
          params: current,
          scope: input.scope,
        },
      }),
    onSuccess: refresh,
    onError: failed(t`Não foi possível salvar a visão`),
  })
  const renameRemote = useMutation({
    mutationFn: (input: { id: string; name: string }) =>
      calibraApi.listViews.update({
        params: { id: input.id },
        body: { name: input.name },
      }),
    onSuccess: refresh,
    onError: failed(t`Não foi possível alterar a visão`),
  })
  const removeRemote = useMutation({
    mutationFn: (id: string) => calibraApi.listViews.remove({ params: { id } }),
    onSuccess: refresh,
    onError: failed(t`Não foi possível excluir a visão`),
  })

  const writeLocal = (next: LocalView[]) => {
    if (storageKey) writeLocalViews(storageKey, next)
  }
  const cleanName = (name: string) => name.trim().slice(0, SAVED_VIEW_NAME_MAX)

  const saveScopes: SavedViewScope[] = desktop
    ? ['device']
    : remote.data?.canManageLabViews
      ? ['personal', 'lab']
      : ['personal']

  return {
    views,
    activeId: active?.id ?? null,
    dirty: beyondTab && active === undefined,
    saveScopes,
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
    save: (name, scope) => {
      const trimmed = cleanName(name)
      if (!trimmed) return
      if (scope === 'device') {
        writeLocal([
          ...local,
          { id: newLocalViewId(), name: trimmed, search: current },
        ])
        return
      }
      create.mutate({ name: trimmed, scope })
    },
    rename: (id, name) => {
      const trimmed = cleanName(name)
      if (!trimmed) return
      if (desktop) {
        writeLocal(
          local.map((view) =>
            view.id === id ? { ...view, name: trimmed } : view,
          ),
        )
        return
      }
      renameRemote.mutate({ id, name: trimmed })
    },
    remove: (id) => {
      if (desktop) {
        writeLocal(local.filter((view) => view.id !== id))
        return
      }
      removeRemote.mutate(id)
    },
  }
}
