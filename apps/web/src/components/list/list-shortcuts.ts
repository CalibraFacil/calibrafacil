import { useEffectEvent } from 'react'
import { msg } from '@lingui/core/macro'
import { i18n, type MessageDescriptor } from '@lingui/core'

import { matchesShortcut, type Shortcut } from '@calibra-facil/ui/keyboard'
import { useMountEffect } from '@calibra-facil/ui/use-mount-effect'
import {
  registerShortcuts,
  type ShortcutDefinition,
} from '@calibra-facil/ui/shortcuts'

import { filterShortcut } from '@/app/shell/shortcuts'

export type ListShortcutId =
  | 'next'
  | 'previous'
  | 'open'
  | 'peek'
  | 'select'
  | 'clearSelection'
  | 'filter'
  | 'search'

export type ListShortcut = {
  id: ListShortcutId
  keys: readonly Shortcut[]
  label: MessageDescriptor
  scope: 'row' | 'list'
}

export const LIST_SHORTCUTS: readonly ListShortcut[] = [
  {
    id: 'next',
    keys: [{ key: 'j' }, { key: 'ArrowDown' }],
    label: msg`Próxima linha`,
    scope: 'row',
  },
  {
    id: 'previous',
    keys: [{ key: 'k' }, { key: 'ArrowUp' }],
    label: msg`Linha anterior`,
    scope: 'row',
  },
  {
    id: 'open',
    keys: [{ key: 'Enter' }],
    label: msg`Abrir o registro`,
    scope: 'row',
  },
  {
    id: 'peek',
    keys: [{ key: ' ' }],
    label: msg`Prévia do registro`,
    scope: 'row',
  },
  {
    id: 'select',
    keys: [{ key: 'x' }],
    label: msg`Selecionar a linha`,
    scope: 'row',
  },
  {
    id: 'clearSelection',
    keys: [{ key: 'Escape' }],
    label: msg`Limpar a seleção`,
    scope: 'list',
  },
  {
    id: 'filter',
    keys: [{ key: 'f' }],
    label: msg`Filtrar a lista`,
    scope: 'list',
  },
  {
    id: 'search',
    keys: [{ key: '/' }],
    label: msg`Buscar na lista`,
    scope: 'list',
  },
]

export function listShortcut(id: ListShortcutId): ListShortcut {
  const found = LIST_SHORTCUTS.find((shortcut) => shortcut.id === id)
  if (!found) throw new Error(`Unknown list shortcut: ${id}`)
  return found
}

export function listShortcutHint(id: ListShortcutId): string {
  const [first] = listShortcut(id).keys
  if (!first) return ''
  return first.key.length === 1 ? first.key.toUpperCase() : first.key
}

export function matchesListShortcut(
  event: Pick<
    KeyboardEvent,
    'key' | 'metaKey' | 'ctrlKey' | 'shiftKey' | 'altKey'
  >,
  id: ListShortcutId,
): boolean {
  if (id === 'search') {
    return (
      event.key === '/' && !event.metaKey && !event.ctrlKey && !event.altKey
    )
  }
  return listShortcut(id).keys.some((shortcut) =>
    matchesShortcut(event, shortcut),
  )
}

type ListShortcutHandlers = {
  onFilter?: () => void
  onSearch?: () => void
  onClearSelection?: () => void
}

function handlerFor(
  handlers: ListShortcutHandlers,
  id: ListShortcutId,
): (() => void) | undefined {
  if (id === 'filter') return handlers.onFilter
  if (id === 'search') return handlers.onSearch
  if (id === 'clearSelection') return handlers.onClearSelection
  return undefined
}

const RUNNABLE: ReadonlySet<ListShortcutId> = new Set([
  'filter',
  'search',
  'clearSelection',
])

function shownKey(key: string): string {
  return key === ' ' ? 'Space' : key
}

export function listShortcutDefinitions(
  available: ReadonlySet<ListShortcutId>,
  run: (id: ListShortcutId) => boolean,
): ShortcutDefinition[] {
  const group = i18n._(msg`Lista`)
  return LIST_SHORTCUTS.flatMap((shortcut, order): ShortcutDefinition[] => {
    const runnable = RUNNABLE.has(shortcut.id)
    if (runnable && !available.has(shortcut.id)) return []
    if (shortcut.id === 'search') return [filterShortcut(() => run('search'))]
    const definition: ShortcutDefinition = {
      id: `list.${shortcut.id}`,
      binding: { keys: [shownKey(shortcut.keys[0]?.key ?? '')] },
      label: i18n._(shortcut.label),
      group,
      order,
    }
    return [
      runnable ? { ...definition, run: () => run(shortcut.id) } : definition,
    ]
  })
}

export function useListShortcuts(handlers: ListShortcutHandlers) {
  const fire = useEffectEvent((id: ListShortcutId): boolean => {
    const handler = handlerFor(handlers, id)
    if (!handler) return false
    handler()
    return true
  })
  const available = new Set<ListShortcutId>(['clearSelection'])
  if (handlers.onFilter) available.add('filter')
  if (handlers.onSearch) available.add('search')
  useMountEffect(() =>
    registerShortcuts(listShortcutDefinitions(available, (id) => fire(id))),
  )
}
