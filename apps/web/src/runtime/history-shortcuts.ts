import { isTextEntryTarget } from '@/lib/keyboard-targets'

export type HistoryShortcut = 'back' | 'forward'

export type ShortcutEventLike = {
  key: string
  altKey: boolean
  ctrlKey: boolean
  metaKey: boolean
  shiftKey: boolean
  editableTarget: boolean
}

export function matchHistoryShortcut(
  event: ShortcutEventLike,
  platform: 'mac' | 'other',
): HistoryShortcut | null {
  if (event.editableTarget) return null
  if (event.shiftKey) return null

  if (platform === 'mac') {
    if (!event.metaKey || event.ctrlKey || event.altKey) return null
    if (event.key === '[') return 'back'
    if (event.key === ']') return 'forward'
    return null
  }

  if (!event.altKey || event.ctrlKey || event.metaKey) return null
  if (event.key === 'ArrowLeft') return 'back'
  if (event.key === 'ArrowRight') return 'forward'

  return null
}

export const isEditableTarget = isTextEntryTarget

export function shortcutPlatformFor(
  hostPlatform: string | null | undefined,
): 'mac' | 'other' {
  return hostPlatform === 'darwin' ? 'mac' : 'other'
}

export type HistoryNavigator = {
  back(): void
  forward(): void
}

export function installHistoryShortcuts({
  navigator: historyNavigator,
  platform,
  target = typeof window === 'undefined' ? null : window,
  bridge,
}: {
  navigator: HistoryNavigator
  platform: 'mac' | 'other'
  target?: Pick<Window, 'addEventListener' | 'removeEventListener'> | null
  bridge?: { onHistoryCommand(listener: (command: string) => void): () => void }
}) {
  const run = (command: HistoryShortcut) => {
    if (command === 'back') historyNavigator.back()
    else historyNavigator.forward()
  }

  const onKeyDown = (event: KeyboardEvent) => {
    const matched = matchHistoryShortcut(
      {
        key: event.key,
        altKey: event.altKey,
        ctrlKey: event.ctrlKey,
        metaKey: event.metaKey,
        shiftKey: event.shiftKey,
        editableTarget: isEditableTarget(event.target),
      },
      platform,
    )

    if (!matched) return

    event.preventDefault()
    run(matched)
  }

  target?.addEventListener('keydown', onKeyDown)
  const unsubscribeBridge = bridge?.onHistoryCommand((command) => {
    if (command === 'back' || command === 'forward') run(command)
  })

  return () => {
    target?.removeEventListener('keydown', onKeyDown)
    unsubscribeBridge?.()
  }
}
