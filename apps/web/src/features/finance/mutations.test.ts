import { describe, expect, it, vi } from 'vitest'

vi.mock('@/utils/api', () => ({ calibraApi: { finance: {} } }))

import { sendInBatches, summarizeSendResults } from './mutations'

describe('summarizeSendResults', () => {
  it('counts every ok result as sent', () => {
    expect(
      summarizeSendResults([
        { serviceOrderId: 1, ok: true, billingDocumentId: 7, error: null },
        { serviceOrderId: 2, ok: true, billingDocumentId: 8, error: null },
      ]),
    ).toEqual({
      total: 2,
      ok: 2,
      failed: 0,
      firstError: null,
      exportFailed: 0,
      firstExportError: null,
    })
  })

  it('reads a 200 with failed orders as failures and keeps the first error', () => {
    expect(
      summarizeSendResults([
        { serviceOrderId: 1, ok: true, billingDocumentId: 7, error: null },
        {
          serviceOrderId: 2,
          ok: false,
          billingDocumentId: null,
          error: 'Cliente sem CNPJ',
        },
        {
          serviceOrderId: 3,
          ok: false,
          billingDocumentId: null,
          error: 'Serviço sem preço',
        },
      ]),
    ).toEqual({
      total: 3,
      ok: 1,
      failed: 2,
      firstError: 'Cliente sem CNPJ',
      exportFailed: 0,
      firstExportError: null,
    })
  })

  it('treats a malformed result as a failure without an error text', () => {
    expect(summarizeSendResults([null, 'x', { ok: 'yes' }])).toEqual({
      total: 3,
      ok: 0,
      failed: 3,
      firstError: null,
      exportFailed: 0,
      firstExportError: null,
    })
  })

  it('counts an order billed whose ERP export failed as sent, with the export error apart', () => {
    expect(
      summarizeSendResults([
        {
          serviceOrderId: 1,
          ok: true,
          billingDocumentId: 7,
          error: null,
          exportStatus: 'failed',
          exportError: 'ERP indisponível',
        },
        {
          serviceOrderId: 2,
          ok: true,
          billingDocumentId: 8,
          error: null,
          exportStatus: 'exported',
          exportError: null,
        },
      ]),
    ).toEqual({
      total: 2,
      ok: 2,
      failed: 0,
      firstError: null,
      exportFailed: 1,
      firstExportError: 'ERP indisponível',
    })
  })
})

const okResult = (id: number) => ({
  serviceOrderId: id,
  ok: true,
  billingDocumentId: id,
  error: null,
})

describe('sendInBatches', () => {
  it('splits 120 orders into batches of at most 50 and merges the outcomes', async () => {
    const ids = Array.from({ length: 120 }, (_, index) => index + 1)
    const sizes: number[] = []
    const outcome = await sendInBatches(ids, async (batch) => {
      sizes.push(batch.length)
      return {
        data: batch.map((id) =>
          id === 51
            ? {
                serviceOrderId: id,
                ok: false,
                billingDocumentId: null,
                error: 'Cliente sem CNPJ',
              }
            : okResult(id),
        ),
      }
    })
    expect(sizes).toEqual([50, 50, 20])
    expect(outcome).toEqual({
      total: 120,
      ok: 119,
      failed: 1,
      failedIds: [51],
      firstError: 'Cliente sem CNPJ',
      exportFailed: 0,
      firstExportError: null,
    })
  })

  it('counts the orders of a batch that failed outright and keeps the others', async () => {
    const ids = Array.from({ length: 60 }, (_, index) => index + 1)
    let call = 0
    const outcome = await sendInBatches(ids, async (batch) => {
      call += 1
      if (call === 2) throw new Error('Sem conexão')
      return { data: batch.map(okResult) }
    })
    expect(outcome).toEqual({
      total: 60,
      ok: 50,
      failed: 10,
      failedIds: ids.slice(50),
      firstError: 'Sem conexão',
      exportFailed: 0,
      firstExportError: null,
    })
  })

  it('sends nothing for an empty selection', async () => {
    const send = vi.fn()
    expect(await sendInBatches([], send)).toEqual({
      total: 0,
      ok: 0,
      failed: 0,
      failedIds: [],
      firstError: null,
      exportFailed: 0,
      firstExportError: null,
    })
    expect(send).not.toHaveBeenCalled()
  })
})
