import { afterEach, describe, expect, it } from 'vitest'

import { activateLocale } from '@calibra-facil/i18n/activate'
import {
  INTEGRATION_FAILURE_CODES,
  type IntegrationFailure,
} from '@calibra-facil/contracts/integration-events'

import { catalogLoaders } from '@/app/i18n'
import { integrationEventText } from './event-text'
import {
  integrationFailureDetail,
  integrationFailureText,
  integrationProviderMessage,
} from './failure-text'

const REJECTED: IntegrationFailure = {
  code: 'rejected',
  httpStatus: 422,
  providerCode: 'E_TAX_ID',
  providerMessage: 'CNPJ do cliente inválido',
}

afterEach(async () => {
  await activateLocale('pt-BR', [])
})

describe('integration activity text', { timeout: 60_000 }, () => {
  it('renders a stored event and its failure in the reader’s language', async () => {
    await activateLocale('en', catalogLoaders)

    expect(
      integrationEventText({
        key: 'sync_record_failed',
        target: 'customer',
        recordId: 'customer:7',
        failure: REJECTED,
      }),
    ).toBe('Customers: record customer:7 was not sent.')
    expect(integrationFailureText(REJECTED)).toBe(
      'The ERP refused the data sent.',
    )
    expect(integrationFailureDetail(REJECTED)).toBe('HTTP 422 · code E_TAX_ID')
  })

  it('keeps what the ERP said apart from the sentence, word for word', async () => {
    await activateLocale('en', catalogLoaders)

    expect(integrationFailureText(REJECTED)).not.toContain('CNPJ')
    expect(integrationProviderMessage(REJECTED)).toBe(
      'CNPJ do cliente inválido',
    )
    expect(
      integrationProviderMessage({ code: 'blocked', warning: null }),
    ).toBeNull()
  })

  it('reads in pt-BR with the plural the count needs', () => {
    expect(
      integrationEventText({
        key: 'mdfe_link_completed',
        provider: 'conta_azul',
        accessKeyCount: 1,
      }),
    ).toBe('MDF-e vinculado a 1 nota fiscal.')
    expect(
      integrationEventText({
        key: 'poll_skipped',
        provider: 'conta_azul',
        poll: 'protocols',
        reason: 'running',
      }),
    ).toBe(
      'Consulta de protocolos: não executada, a anterior ainda está em andamento.',
    )
  })

  it('has a sentence for every failure code', async () => {
    await activateLocale('en', catalogLoaders)
    const sentences = INTEGRATION_FAILURE_CODES.map((code) =>
      integrationFailureText({
        code,
        httpStatus: null,
        providerCode: null,
        providerMessage: null,
      }),
    )

    expect(new Set(sentences).size).toBe(INTEGRATION_FAILURE_CODES.length)
    for (const sentence of sentences) expect(sentence).toMatch(/^[A-Z]/)
  })
})
