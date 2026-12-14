import { msg } from '@lingui/core/macro'
import type { MessageDescriptor } from '@lingui/core'

import {
  hasCommandModifier,
  isEditableTarget,
  matchesShortcut,
  useWindowKeydown,
  type Shortcut,
} from '@calibra-facil/ui/keyboard'

import { useSingleKeyShortcuts } from '@/app/shell/shell-preferences'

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

function insideDialog(target: EventTarget | null) {
  return (
    target instanceof Element &&
    target.closest('[role=dialog],[role=alertdialog],[role=menu]') !== null
  )
}

export function useListShortcuts({
  onFilter,
  onSearch,
  onClearSelection,
}: {
  onFilter?: () => void
  onSearch?: () => void
  onClearSelection?: () => void
}) {
  const singleKey = useSingleKeyShortcuts()
  useWindowKeydown((event) => {
    if (event.defaultPrevented || isEditableTarget(event.target)) return
    if (insideDialog(event.target)) return
    if (onClearSelection && matchesListShortcut(event, 'clearSelection')) {
      event.preventDefault()
      onClearSelection()
      return
    }
    if (!singleKey || hasCommandModifier(event)) return
    if (onFilter && matchesListShortcut(event, 'filter')) {
      event.preventDefault()
      onFilter()
    } else if (onSearch && matchesListShortcut(event, 'search')) {
      event.preventDefault()
      onSearch()
    }
  })
}
