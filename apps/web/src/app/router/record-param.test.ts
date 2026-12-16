import { isNotFound } from '@tanstack/react-router'
import { describe, expect, it } from 'vitest'

import { requireRecordPublicId } from './record-param'

function thrown(value: string): unknown {
  try {
    requireRecordPublicId(value)
    return null
  } catch (error) {
    return error
  }
}

describe('requireRecordPublicId', () => {
  it('lets a public id through', () => {
    expect(thrown('9095ff34-8765-483a-89df-8e66785f3486')).toBeNull()
  })

  it('answers not found for a sequential id, a tag or anything else', () => {
    for (const value of ['1', '42', 'TAG-007', '']) {
      expect(isNotFound(thrown(value))).toBe(true)
    }
  })
})
