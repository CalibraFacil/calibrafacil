import { createLocalStore, useLocalStore } from './local-store'

/** Whether the views panel is collapsed (`[`), remembered per browser. */
export const PANEL_COLLAPSED_KEY = 'calibra:shell:views-panel-collapsed'

export const panelCollapsedStore = createLocalStore<boolean>({
  parse: (raw) => (typeof raw === 'boolean' ? raw : undefined),
  fallback: false,
})

/**
 * Whether single-key shortcuts (`G` chords, `C`, `/`, `[`, `?`) are on, per
 * browser (WCAG 2.1.4: speech input can fire a stray letter). Off leaves only
 * ⌘K/Ctrl+K and the other modifier shortcuts. On by default. A list that
 * mounts `useListNavigation` with `global` (window-wide `J`/`K`) must pass
 * `global: useSingleKeyShortcuts()` so the switch covers it too.
 */
export const SINGLE_KEY_SHORTCUTS_KEY = 'calibra:shell:single-key-shortcuts'

const singleKeyShortcutsStore = createLocalStore<boolean>({
  parse: (raw) => (typeof raw === 'boolean' ? raw : undefined),
  fallback: true,
})

export function useSingleKeyShortcuts(): boolean {
  return useLocalStore(singleKeyShortcutsStore, SINGLE_KEY_SHORTCUTS_KEY)
}

export function setSingleKeyShortcuts(enabled: boolean) {
  singleKeyShortcutsStore.set(SINGLE_KEY_SHORTCUTS_KEY, enabled)
}
