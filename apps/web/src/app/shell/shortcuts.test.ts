// @vitest-environment jsdom

import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  configureShortcuts,
  groupShortcuts,
  registerShortcuts,
  type RegisteredShortcut,
} from '@calibra-facil/ui/shortcuts'

import { filterShortcuts } from './shortcuts-sheet'
import {
  moduleShortcutId,
  searchShortcut,
  SHELL_SHORTCUT,
  shellShortcuts,
} from './shortcuts'

const modules = [
  { id: 'work', label: 'Meu trabalho', chord: 'm' },
  { id: 'operation', label: 'Operação', chord: 'o' },
  { id: 'registers', label: 'Cadastros', chord: 'c' },
] as const

function handlers() {
  return {
    onModule: vi.fn(),
    onTogglePanel: vi.fn(),
    onCreate: vi.fn(),
    onFocusFilter: vi.fn(),
    onHelp: vi.fn(),
    onInbox: vi.fn(),
  }
}

describe('shellShortcuts', () => {
  it('declares one G chord per module and the inbox', () => {
    const list = shellShortcuts(modules, handlers())
    expect(
      list.find((entry) => entry.id === moduleShortcutId('operation'))?.binding,
    ).toEqual({ keys: ['g', 'o'] })
    expect(
      list.find((entry) => entry.id === SHELL_SHORTCUT.inbox)?.binding,
    ).toEqual({ keys: ['g', 'i'] })
  })

  it('never binds a letter that a chord already starts with', () => {
    const list = shellShortcuts(modules, handlers())
    const singles = list
      .filter((entry) => entry.binding.keys.length === 1)
      .map((entry) => entry.binding.keys[0])
    expect(singles).not.toContain('g')
  })

  it('keeps single keys to navigation and menus', () => {
    const ids = shellShortcuts(modules, handlers()).map((entry) => entry.id)
    expect(ids).toEqual(
      expect.arrayContaining([
        SHELL_SHORTCUT.create,
        SHELL_SHORTCUT.filter,
        SHELL_SHORTCUT.togglePanel,
        SHELL_SHORTCUT.help,
      ]),
    )
    expect(
      ids.some((id) => /approve|sign|release|delete|cancel/.test(id)),
    ).toBe(false)
  })

  it('runs the handler of the chord the user typed', () => {
    const calls = handlers()
    const list = shellShortcuts(modules, calls)
    const event = new KeyboardEvent('keydown')
    list
      .find((entry) => entry.id === moduleShortcutId('registers'))
      ?.run?.(event)
    expect(calls.onModule).toHaveBeenCalledWith('registers')
  })

  it('opens search anywhere, even from a field', () => {
    const shortcut = searchShortcut(() => {})
    expect(shortcut.binding).toEqual({ keys: ['k'], mod: true })
    expect(shortcut.anywhere).toBe(true)
  })
})

describe('the registered shell keys', () => {
  afterEach(() => configureShortcuts({ singleKeysEnabled: () => true }))

  it('goes to a module with G then its letter, and creates with C alone', () => {
    const calls = handlers()
    const off = registerShortcuts(shellShortcuts(modules, calls))
    const press = (key: string) =>
      document.body.dispatchEvent(
        new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }),
      )
    press('g')
    press('c')
    expect(calls.onModule).toHaveBeenCalledWith('registers')
    expect(calls.onCreate).not.toHaveBeenCalled()
    press('c')
    expect(calls.onCreate).toHaveBeenCalledTimes(1)
    configureShortcuts({ singleKeysEnabled: () => false })
    press('c')
    expect(calls.onCreate).toHaveBeenCalledTimes(1)
    off()
  })
})

describe('filterShortcuts', () => {
  const list: RegisteredShortcut[] = [
    {
      id: 'a',
      binding: { keys: ['g', 'o'] },
      label: 'Operação',
      group: 'Ir para',
      singleKey: true,
    },
    {
      id: 'b',
      binding: { keys: ['k'], mod: true },
      label: 'Buscar ou ir para…',
      group: 'Geral',
      singleKey: false,
    },
  ]

  it('matches label and group words without accents', () => {
    expect(filterShortcuts(list, 'operacao').map((entry) => entry.id)).toEqual([
      'a',
    ])
    expect(
      filterShortcuts(list, 'geral buscar').map((entry) => entry.id),
    ).toEqual(['b'])
    expect(groupShortcuts(filterShortcuts(list, ''))).toHaveLength(2)
  })
})
