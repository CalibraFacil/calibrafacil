import { t } from '@lingui/core/macro'

import type { DashboardModuleId } from '@/app/router/route-meta'
import { isKeyOwningTarget } from '@/lib/keyboard-targets'

export type ShellShortcut =
  | { type: 'module'; module: DashboardModuleId }
  | { type: 'togglePanel' }
  | { type: 'create' }
  | { type: 'focusFilter' }
  | { type: 'help' }

export type ShortcutKeyEvent = {
  key: string
  metaKey: boolean
  ctrlKey: boolean
  altKey: boolean
  inEditableContext: boolean
  timeStamp: number
}

export const CHORD_TIMEOUT_MS = 1500

export function createShortcutReader(
  chords: ReadonlyArray<{ module: DashboardModuleId; key: string }>,
) {
  let pendingSince: number | null = null

  return function read(event: ShortcutKeyEvent): ShellShortcut | null {
    if (
      event.inEditableContext ||
      event.metaKey ||
      event.ctrlKey ||
      event.altKey
    ) {
      pendingSince = null
      return null
    }
    const key = event.key.length === 1 ? event.key.toLowerCase() : event.key

    if (
      pendingSince !== null &&
      event.timeStamp - pendingSince <= CHORD_TIMEOUT_MS
    ) {
      pendingSince = null
      const chord = chords.find((entry) => entry.key === key)
      return chord ? { type: 'module', module: chord.module } : null
    }
    pendingSince = null

    switch (key) {
      case 'g':
        pendingSince = event.timeStamp
        return null
      case '[':
        return { type: 'togglePanel' }
      case 'c':
        return { type: 'create' }
      case '/':
        return { type: 'focusFilter' }
      case '?':
        return { type: 'help' }
      default:
        return null
    }
  }
}

export const isEditableTarget = isKeyOwningTarget

export type ShortcutSheetGroup = {
  label: string
  items: ReadonlyArray<{ keys: readonly string[]; label: string }>
}

export function shortcutSheetGroups(
  modules: ReadonlyArray<{ label: string; chord: string }>,
  isMac: boolean,
): ShortcutSheetGroup[] {
  return [
    {
      label: t`Geral`,
      items: [
        { keys: [isMac ? '⌘' : 'Ctrl', 'K'], label: t`Buscar ou ir para…` },
        { keys: ['C'], label: t`Criar (menu Novo)` },
        { keys: ['/'], label: t`Filtrar a lista` },
        { keys: ['['], label: t`Recolher ou abrir o painel de visões` },
        { keys: ['?'], label: t`Mostrar os atalhos` },
        { keys: ['Esc'], label: t`Fechar` },
      ],
    },
    {
      label: t`Ir para`,
      items: modules.map((module) => ({
        keys: ['G', module.chord.toUpperCase()],
        label: module.label,
      })),
    },
  ]
}
