import type { DashboardModuleId } from '@/app/router/route-meta'
import { isKeyOwningTarget } from '@/lib/keyboard-targets'

/**
 * The shell's keyboard (spec §2.1, principle 10). Single keys never approve,
 * release, sign, cancel or delete anything: they only move around and open
 * menus. ⌘K/Ctrl+K stays with the command palette's own listener.
 */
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
  /** Whether the keystroke is typing (a field, a menu, an open dialog). */
  inEditableContext: boolean
  timeStamp: number
}

/** How long the `G` of a chord waits for its second key. */
export const CHORD_TIMEOUT_MS = 1500

/**
 * Reads keystrokes one at a time and returns the shortcut each completes. `G`
 * arms a chord; the next key picks a module by its `chord` letter (`G M`, `G
 * O`, …). Anything typed into a field, or with a modifier held, is ignored.
 */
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

/** Whether a key event comes from somewhere that takes text or owns keys. */
export const isEditableTarget = isKeyOwningTarget

export type ShortcutSheetGroup = {
  label: string
  items: ReadonlyArray<{ keys: readonly string[]; label: string }>
}

/** What the `?` sheet lists. */
export function shortcutSheetGroups(
  modules: ReadonlyArray<{ label: string; chord: string }>,
  isMac: boolean,
): ShortcutSheetGroup[] {
  return [
    {
      label: 'Geral',
      items: [
        { keys: [isMac ? '⌘' : 'Ctrl', 'K'], label: 'Buscar ou ir para…' },
        { keys: ['C'], label: 'Criar (menu Novo)' },
        { keys: ['/'], label: 'Filtrar a lista' },
        { keys: ['['], label: 'Recolher ou abrir o painel de visões' },
        { keys: ['?'], label: 'Mostrar os atalhos' },
        { keys: ['Esc'], label: 'Fechar' },
      ],
    },
    {
      label: 'Ir para',
      items: modules.map((module) => ({
        keys: ['G', module.chord.toUpperCase()],
        label: module.label,
      })),
    },
  ]
}
