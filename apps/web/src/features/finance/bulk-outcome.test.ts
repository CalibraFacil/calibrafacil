import { describe, expect, it, vi } from 'vitest'

import { runBulk } from './bulk-outcome'

vi.mock('@calibra-facil/ui/toast-facade', () => ({
  toast: { success: vi.fn(), error: vi.fn(), warning: vi.fn() },
}))

describe('runBulk', () => {
  it('reports the refused ids in order and the first error text', async () => {
    const outcome = await runBulk([1, 2, 3, 4], async (id) => {
      if (id === 2) throw new Error('Cliente sem CNPJ')
      if (id === 4) throw new Error('Outro erro')
    })
    expect(outcome).toEqual({
      total: 4,
      ok: 2,
      failed: 2,
      failedIds: [2, 4],
      firstError: 'Cliente sem CNPJ',
    })
  })

  it('never runs more than the concurrency limit at once', async () => {
    let running = 0
    let peak = 0
    const outcome = await runBulk(
      Array.from({ length: 10 }, (_, index) => index),
      async () => {
        running += 1
        peak = Math.max(peak, running)
        await new Promise((resolve) => setTimeout(resolve, 1))
        running -= 1
      },
      { concurrency: 3 },
    )
    expect(peak).toBe(3)
    expect(outcome.ok).toBe(10)
  })

  it('handles an empty list', async () => {
    expect(await runBulk([], async () => undefined)).toEqual({
      total: 0,
      ok: 0,
      failed: 0,
      failedIds: [],
      firstError: null,
    })
  })
})
