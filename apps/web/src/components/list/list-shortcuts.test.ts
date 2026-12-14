// @vitest-environment jsdom

import { describe, expect, it, vi } from 'vitest'

import { SHELL_SHORTCUT } from '@/app/shell/shortcuts'

import { listShortcutDefinitions } from './list-shortcuts'

describe('listShortcutDefinitions', () => {
  it('registers the list keys with the shell registry, the row keys for the sheet only', () => {
    const run = vi.fn(() => true)
    const definitions = listShortcutDefinitions(
      new Set(['filter', 'search', 'clearSelection']),
      run,
    )
    const byId = new Map(definitions.map((entry) => [entry.id, entry]))

    expect(byId.get('list.next')?.binding.keys).toEqual(['j'])
    expect(byId.get('list.next')?.run).toBeUndefined()
    expect(byId.get('list.peek')?.binding.keys).toEqual(['Space'])
    expect(byId.get('list.select')?.run).toBeUndefined()

    byId.get('list.filter')?.run?.(new KeyboardEvent('keydown'))
    byId.get('list.clearSelection')?.run?.(new KeyboardEvent('keydown'))
    byId.get(SHELL_SHORTCUT.filter)?.run?.(new KeyboardEvent('keydown'))
    expect(run.mock.calls).toEqual([['filter'], ['clearSelection'], ['search']])
    expect(byId.has('list.search')).toBe(false)
  })

  it('leaves out a list key the page does not handle', () => {
    const definitions = listShortcutDefinitions(
      new Set(['clearSelection']),
      () => true,
    )
    const ids = definitions.map((entry) => entry.id)
    expect(ids).not.toContain('list.filter')
    expect(ids).not.toContain(SHELL_SHORTCUT.filter)
    expect(ids).toContain('list.clearSelection')
  })
})
