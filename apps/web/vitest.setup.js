import { configure } from '@testing-library/react'
import { afterAll } from 'vitest'
import { i18n } from '@lingui/core'

// Shared vitest setup (jsdom + node suites).
//
// jsdom implements getClientRects/getBoundingClientRect on Element but NOT on
// Range. ProseMirror's scrollToSelection calls them on a Range whenever the
// caret sits inside text (coordsAtPos -> singleRect), which jsdom turns into
// an uncaught "target.getClientRects is not a function" AFTER the test body —
// every test passes but vitest exits 1. Zero-rects are fine: scroll math in
// jsdom is meaningless anyway.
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

// jsdom does not implement document.elementFromPoint. input-otp probes it on a
// timer to decide whether a password-manager badge overlaps the last slot, so
// any suite that mounts an OTP field crashes with an uncaught TypeError after
// the test body. Hit-testing is meaningless without layout: report a miss.
if (
  typeof document !== 'undefined' &&
  typeof document.elementFromPoint !== 'function'
) {
  document.elementFromPoint = () => null
}

// A busy CI runner can take longer than Testing Library's 1 s default to
// settle a page whose content arrives after its queries resolve (the methods
// from-template catalog timed out there twice, first test of its file, cold).
// Waiting longer costs nothing when a test passes, so findBy* and waitFor get
// 5 s, as in the portal's setup.
configure({ asyncUtilTimeout: 5_000 })

// better-auth's session hooks are nanostores atoms: when the last component
// using one unmounts, nanostores runs its cleanup on a 1 s timer, and that
// cleanup calls `window.removeEventListener('storage', …)`. A suite that ends
// inside that second has its jsdom torn down first, so the timer throws
// "window is not defined" as an unhandled error that fails the whole run (seen
// at random under load). The session store's only window listener is that
// `storage` one: count it, and before a jsdom file tears down wait (≤ 1.5 s)
// until the store has removed it. Files that never mounted it don't wait.
if (typeof window !== 'undefined') {
  // The real clock and timer, captured now: a suite that leaves fake timers on
  // must not turn this wait into a hang.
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
  // Polls every 50 ms until the store has removed its listener or 1.5 s pass.
  const settle = (deadline) =>
    storageListeners.size === 0 || realNow() >= deadline
      ? Promise.resolve()
      : new Promise((resolve) => realSetTimeout(resolve, 50)).then(() =>
          settle(deadline),
        )
  afterAll(() => settle(realNow() + 1_500))
}

// Lingui: every suite renders in pt-BR, the source locale. No catalog is
// loaded: outside a production build the macros keep the pt-BR text next to
// the ID, so a message renders as written (docs/architecture/i18n.md).
i18n.loadAndActivate({ locale: 'pt-BR', messages: {} })
