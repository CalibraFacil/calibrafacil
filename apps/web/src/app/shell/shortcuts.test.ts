// @vitest-environment jsdom

import { describe, expect, it } from 'vitest'

import {
  CHORD_TIMEOUT_MS,
  createShortcutReader,
  isEditableTarget,
  shortcutSheetGroups,
  type ShortcutKeyEvent,
} from './shortcuts'

const key = (
  value: string,
  timeStamp: number,
  extra: Partial<ShortcutKeyEvent> = {},
): ShortcutKeyEvent => ({
  key: value,
  metaKey: false,
  ctrlKey: false,
  altKey: false,
  inEditableContext: false,
  timeStamp,
  ...extra,
})

const chords = [
  { module: 'work', key: 'm' },
  { module: 'operation', key: 'o' },
  { module: 'registers', key: 'c' },
] as const

describe('createShortcutReader', () => {
  it('opens a module with G and its letter', () => {
    const read = createShortcutReader(chords)
    expect(read(key('g', 0))).toBeNull()
    expect(read(key('o', 200))).toEqual({ type: 'module', module: 'operation' })
  })

  it('reads G C as Cadastros, and C alone as the create menu', () => {
    const read = createShortcutReader(chords)
    read(key('g', 0))
    expect(read(key('c', 100))).toEqual({
      type: 'module',
      module: 'registers',
    })
    expect(read(key('c', 300))).toEqual({ type: 'create' })
  })

  it('drops a chord that waited too long', () => {
    const read = createShortcutReader(chords)
    read(key('g', 0))
    expect(read(key('o', CHORD_TIMEOUT_MS + 1))).toBeNull()
  })

  it('ignores typing and modified keys', () => {
    const read = createShortcutReader(chords)
    expect(read(key('c', 0, { inEditableContext: true }))).toBeNull()
    expect(read(key('c', 0, { metaKey: true }))).toBeNull()
    read(key('g', 10))
    expect(read(key('o', 20, { inEditableContext: true }))).toBeNull()
    expect(read(key('o', 30))).toBeNull()
  })

  it('answers the panel, filter and help keys', () => {
    const read = createShortcutReader(chords)
    expect(read(key('[', 0))).toEqual({ type: 'togglePanel' })
    expect(read(key('/', 0))).toEqual({ type: 'focusFilter' })
    expect(read(key('?', 0))).toEqual({ type: 'help' })
    expect(read(key('a', 0))).toBeNull()
  })
})

describe('isEditableTarget', () => {
  it('treats fields, editors and open dialogs as typing', () => {
    document.body.innerHTML = `
      <input id="field" />
      <div role="dialog"><button id="in-dialog">ok</button></div>
      <div contenteditable="true" id="editor"></div>
      <button id="plain">ok</button>`
    expect(isEditableTarget(document.getElementById('field'))).toBe(true)
    expect(isEditableTarget(document.getElementById('in-dialog'))).toBe(true)
    expect(isEditableTarget(document.getElementById('editor'))).toBe(true)
    expect(isEditableTarget(document.getElementById('plain'))).toBe(false)
    expect(isEditableTarget(null)).toBe(false)
  })
})

describe('shortcutSheetGroups', () => {
  it('lists the modules the user has, with their chords', () => {
    const groups = shortcutSheetGroups(
      [
        { label: 'Meu trabalho', chord: 'm' },
        { label: 'Operação', chord: 'o' },
      ],
      false,
    )
    expect(groups[0]?.items[0]?.keys).toEqual(['Ctrl', 'K'])
    expect(groups[1]?.items).toEqual([
      { keys: ['G', 'M'], label: 'Meu trabalho' },
      { keys: ['G', 'O'], label: 'Operação' },
    ])
  })
})
