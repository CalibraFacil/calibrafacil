import { configure } from '@testing-library/react'
import { afterAll } from 'vitest'
import { i18n } from '@lingui/core'

const zeroRect = {
  x: 0,
  y: 0,
  top: 0,
  left: 0,
  right: 0,
  bottom: 0,
  width: 0,
  height: 0,
  toJSON: () => ({}),
}

if (typeof Range !== 'undefined') {
  if (typeof Range.prototype.getClientRects !== 'function') {
    Range.prototype.getClientRects = function getClientRects() {
      const list = []
      list.item = () => null
      return list
    }
  }
  if (typeof Range.prototype.getBoundingClientRect !== 'function') {
    Range.prototype.getBoundingClientRect = function getBoundingClientRect() {
      return { ...zeroRect }
    }
  }
}

if (
  typeof document !== 'undefined' &&
  typeof document.elementFromPoint !== 'function'
) {
  document.elementFromPoint = () => null
}

configure({ asyncUtilTimeout: 5_000 })

if (typeof window !== 'undefined') {
  const realSetTimeout = globalThis.setTimeout
  const realNow = Date.now
  const storageListeners = new Set()
  const add = window.addEventListener.bind(window)
  const remove = window.removeEventListener.bind(window)
  window.addEventListener = (type, listener, options) => {
    if (type === 'storage') storageListeners.add(listener)
    return add(type, listener, options)
  }
  window.removeEventListener = (type, listener, options) => {
    if (type === 'storage') storageListeners.delete(listener)
    return remove(type, listener, options)
  }
  const settle = (deadline) =>
    storageListeners.size === 0 || realNow() >= deadline
      ? Promise.resolve()
      : new Promise((resolve) => realSetTimeout(resolve, 50)).then(() =>
          settle(deadline),
        )
  afterAll(() => settle(realNow() + 1_500))
}

i18n.loadAndActivate({ locale: 'pt-BR', messages: {} })
