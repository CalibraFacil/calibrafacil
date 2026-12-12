// @vitest-environment jsdom

import { afterEach, describe, expect, it } from 'vitest'

import {
  RECORD_MEMORY_LIMIT,
  isPinned,
  parseRecordMemory,
  recordMemoryKey,
  recordMemoryStore,
  recordRefFromPath,
  withPinToggled,
  withVisit,
  type RecordMemory,
} from './record-memory'

const job = (id: string, label: string | null = null) => ({
  kind: 'job' as const,
  id,
  path: `/dashboard/jobs/${id}`,
  label,
})

describe('recordRefFromPath', () => {
  it('reads the record of a detail page and its sub-pages', () => {
    expect(recordRefFromPath('/dashboard/clients/c-1')).toEqual({
      kind: 'customer',
      id: 'c-1',
      path: '/dashboard/clients/c-1',
    })
    expect(recordRefFromPath('/dashboard/clients/c-1/assets')?.path).toBe(
      '/dashboard/clients/c-1',
    )
    expect(recordRefFromPath('/dashboard/jobs/42/execute')).toEqual({
      kind: 'job',
      id: '42',
      path: '/dashboard/jobs/42',
    })
  })

  it('does not take a static child route for an id', () => {
    for (const pathname of [
      '/dashboard/clients/groups',
      '/dashboard/clients/groups/g-1/overview',
      '/dashboard/clients/new',
      '/dashboard/methods/from-template',
      '/dashboard/standards/composition-profiles',
      '/dashboard/assets/new',
    ]) {
      expect(recordRefFromPath(pathname)).toBeNull()
    }
  })

  it('ignores lists, settings and other apps', () => {
    expect(recordRefFromPath('/dashboard/settings/members')).toBeNull()
    expect(recordRefFromPath('/dashboard/jobs')).toBeNull()
    expect(recordRefFromPath('/dashboard')).toBeNull()
    expect(recordRefFromPath('/sign-in')).toBeNull()
  })
})

describe('record memory', () => {
  const empty: RecordMemory = { pinned: [], recent: [] }

  it('puts the latest visit first, once, and keeps five', () => {
    let memory = empty
    for (const id of ['1', '2', '3', '4', '5', '6']) {
      memory = withVisit(memory, job(id))
    }
    memory = withVisit(memory, job('3'))
    expect(memory.recent.map((record) => record.id)).toEqual([
      '3',
      '6',
      '5',
      '4',
      '2',
    ])
    expect(memory.recent).toHaveLength(RECORD_MEMORY_LIMIT)
  })

  it('keeps a known name when a later visit has none', () => {
    let memory = withVisit(empty, job('1', 'CAL-2026-0001'))
    memory = withVisit(memory, job('1'))
    expect(memory.recent[0]?.label).toBe('CAL-2026-0001')
  })

  it('pins and unpins', () => {
    const pinned = withPinToggled(empty, job('9', 'CAL-9'))
    expect(isPinned(pinned, job('9'))).toBe(true)
    expect(isPinned(withPinToggled(pinned, job('9')), job('9'))).toBe(false)
  })

  it('parses stored data defensively', () => {
    expect(parseRecordMemory('nonsense')).toBeUndefined()
    expect(
      parseRecordMemory({
        pinned: [job('1'), { kind: 'job', id: 2 }, { kind: 'x', id: '3' }],
        recent: [{ ...job('4'), path: 'https://evil.example' }],
      }),
    ).toEqual({ pinned: [job('1')], recent: [] })
  })

  it('keys the lists by user and laboratory', () => {
    expect(recordMemoryKey('u1', 'lab-1')).toBe(
      'calibra:shell:records:u1:lab-1',
    )
    expect(recordMemoryKey(undefined, 'lab-1')).toBeNull()
    expect(recordMemoryKey('u1', null)).toBeNull()
  })
})

describe('recordMemoryStore', () => {
  afterEach(() => localStorage.clear())

  it('round-trips through localStorage and survives corrupt data', () => {
    const key = 'calibra:shell:records:test'
    recordMemoryStore.set(key, withVisit({ pinned: [], recent: [] }, job('7')))
    expect(recordMemoryStore.get(key).recent[0]?.id).toBe('7')
    localStorage.setItem(key, '{not json')
    expect(recordMemoryStore.get(key)).toEqual({ pinned: [], recent: [] })
  })
})
