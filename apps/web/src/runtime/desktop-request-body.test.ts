import { describe, expect, it } from 'vitest'

import {
  assertDesktopRequestBodyWithinLimit,
  DESKTOP_REQUEST_BODY_LIMIT_BYTES,
  DesktopRequestBodyTooLargeError,
  encodeDesktopRequestBody,
} from './desktop-request-body'

function bufferOf(bytes: number[]) {
  return new Uint8Array(bytes).buffer
}

function decode(base64: string) {
  return [...atob(base64)].map((character) => character.charCodeAt(0))
}

describe('encodeDesktopRequestBody', () => {
  it('round-trips an ASCII body', () => {
    const bytes = [...'{"nome":"Lab"}'].map((c) => c.charCodeAt(0))

    expect(decode(encodeDesktopRequestBody(bufferOf(bytes)))).toEqual(bytes)
  })

  it('round-trips arbitrary binary, including the high bytes', () => {
    const bytes = Array.from({ length: 256 }, (_, index) => index)

    expect(decode(encodeDesktopRequestBody(bufferOf(bytes)))).toEqual(bytes)
  })

  it('round-trips a body spanning several chunks', () => {
    const bytes = Array.from({ length: 0x8000 * 2 + 7 }, (_, i) => i % 256)

    expect(decode(encodeDesktopRequestBody(bufferOf(bytes)))).toEqual(bytes)
  })

  it('round-trips exactly one chunk', () => {
    const bytes = Array.from({ length: 0x8000 }, (_, i) => i % 256)

    expect(decode(encodeDesktopRequestBody(bufferOf(bytes)))).toEqual(bytes)
  })

  it('encodes an empty body as an empty string', () => {
    expect(encodeDesktopRequestBody(bufferOf([]))).toBe('')
  })

  it('rejects a body that would take the renderer down with it', () => {
    expect(() => encodeDesktopRequestBody(bufferOf([1, 2, 3]), 2)).toThrow(
      DesktopRequestBodyTooLargeError,
    )
  })

  it('accepts a body exactly at the limit', () => {
    expect(() => encodeDesktopRequestBody(bufferOf([1, 2]), 2)).not.toThrow()
  })

  it('reports the size and the limit in the message', () => {
    const oversize = new ArrayBuffer(DESKTOP_REQUEST_BODY_LIMIT_BYTES + 1)

    expect(() => encodeDesktopRequestBody(oversize)).toThrow(/32 MB/)
  })

  it('stays above every server-side upload limit', () => {
    expect(DESKTOP_REQUEST_BODY_LIMIT_BYTES).toBeGreaterThan(25 * 1024 * 1024)
  })
})

describe('assertDesktopRequestBodyWithinLimit', () => {
  it('rejects before anything is buffered', () => {
    expect(() =>
      assertDesktopRequestBodyWithinLimit(DESKTOP_REQUEST_BODY_LIMIT_BYTES + 1),
    ).toThrow(DesktopRequestBodyTooLargeError)
  })

  it('accepts a body at the limit', () => {
    expect(() =>
      assertDesktopRequestBodyWithinLimit(DESKTOP_REQUEST_BODY_LIMIT_BYTES),
    ).not.toThrow()
  })

  it('says nothing when the size is genuinely unknown', () => {
    expect(() => assertDesktopRequestBodyWithinLimit(null)).not.toThrow()
  })
})
