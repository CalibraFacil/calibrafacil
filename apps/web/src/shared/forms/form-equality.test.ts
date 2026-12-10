import { describe, expect, it } from 'vitest'

import { formValuesEqual } from './form-equality'

describe('formValuesEqual', () => {
  it('ignores key order', () => {
    expect(formValuesEqual({ a: 1, b: 'x' }, { b: 'x', a: 1 })).toBe(true)
  })

  it('treats a blank value like a missing key', () => {
    expect(formValuesEqual({ a: 1, b: '' }, { a: 1 })).toBe(true)
    expect(formValuesEqual({ a: 1, b: null }, { a: 1, b: undefined })).toBe(
      true,
    )
    expect(formValuesEqual({ a: 1, b: '  ' }, { a: 1 })).toBe(true)
  })

  it('sees a real edit', () => {
    expect(formValuesEqual({ name: 'Balança' }, { name: 'Balança 2' })).toBe(
      false,
    )
    expect(
      formValuesEqual({ specifications: { a: '1' } }, { specifications: {} }),
    ).toBe(false)
    expect(formValuesEqual({ on: true }, { on: false })).toBe(false)
  })

  it('compares dates by instant', () => {
    expect(
      formValuesEqual(
        { at: new Date('2026-01-01T00:00:00Z') },
        { at: new Date('2026-01-01T00:00:00Z') },
      ),
    ).toBe(true)
    expect(
      formValuesEqual(
        { at: new Date('2026-01-01T00:00:00Z') },
        { at: undefined },
      ),
    ).toBe(false)
  })
})
