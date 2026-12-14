import { configureShortcuts } from '@calibra-facil/ui/shortcuts'

import { createLocalStore, useLocalStore } from './local-store'

export const PANEL_COLLAPSED_KEY = 'calibra:shell:views-panel-collapsed'

export const panelCollapsedStore = createLocalStore<boolean>({
  parse: (raw) => (typeof raw === 'boolean' ? raw : undefined),
  fallback: false,
})

export const EMPTY_QUEUES_OPEN_KEY = 'calibra:shell:empty-queues-open'

export const emptyQueuesOpenStore = createLocalStore<boolean>({
  parse: (raw) => (typeof raw === 'boolean' ? raw : undefined),
  fallback: false,
})

export const SINGLE_KEY_SHORTCUTS_KEY = 'calibra:shell:single-key-shortcuts'

const singleKeyShortcutsStore = createLocalStore<boolean>({
  parse: (raw) => (typeof raw === 'boolean' ? raw : undefined),
  fallback: true,
})

configureShortcuts({
  singleKeysEnabled: () =>
    singleKeyShortcutsStore.get(SINGLE_KEY_SHORTCUTS_KEY),
})

export function useSingleKeyShortcuts(): boolean {
  return useLocalStore(singleKeyShortcutsStore, SINGLE_KEY_SHORTCUTS_KEY)
}

export function setSingleKeyShortcuts(enabled: boolean) {
  singleKeyShortcutsStore.set(SINGLE_KEY_SHORTCUTS_KEY, enabled)
}
