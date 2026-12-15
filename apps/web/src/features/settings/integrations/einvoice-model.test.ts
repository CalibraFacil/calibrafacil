import { describe, expect, it } from 'vitest'
import { LEXWARE_DEFAULT_CATEGORIES } from '@calibra-facil/shared/einvoice-delivery'

import {
  channelsOf,
  draftFromConnection,
  emptyDraft,
  parseConnectionDraft,
  providersForChannel,
  withChart,
} from './einvoice-model'

describe('e-invoice connection drafts', () => {
  it('groups the providers of a country by channel', () => {
    expect(
      channelsOf(['billit', 'storecove', 'pennylane', 'afnor_pa']),
    ).toEqual(['peppol', 'fr_platform'])
    expect(
      providersForChannel(['billit', 'storecove', 'pennylane'], 'peppol'),
    ).toEqual(['billit', 'storecove'])
  })

  it('starts sandbox providers in the test environment', () => {
    expect(emptyDraft('billit').environment).toBe('sandbox')
    expect(emptyDraft('lexware_office').environment).toBe('production')
  })

  it('builds a Billit connection and asks for the key', () => {
    const draft = { ...emptyDraft('billit'), partyId: ' 12345 ' }
    expect(
      parseConnectionDraft(draft, 3, { requireSecret: true }),
    ).toMatchObject({
      ok: false,
      field: 'secret',
    })
    const parsed = parseConnectionDraft(
      { ...draft, secret: 'abcd-efgh-1234' },
      3,
      { requireSecret: true },
    )
    expect(parsed).toEqual({
      ok: true,
      value: {
        unitId: 3,
        environment: 'sandbox',
        config: { provider: 'billit', partyId: '12345' },
        secret: 'abcd-efgh-1234',
        clientId: null,
      },
    })
  })

  it('refuses a non-numeric party id', () => {
    const parsed = parseConnectionDraft(
      { ...emptyDraft('billit'), partyId: 'abc', secret: 'abcd-efgh-1234' },
      3,
      { requireSecret: true },
    )
    expect(parsed).toMatchObject({ ok: false, field: 'partyId' })
  })

  it('needs a client ID for an OAuth platform', () => {
    const draft = {
      ...emptyDraft('afnor_pa'),
      platformName: 'Plateforme X',
      baseUrl: 'https://pa.example.test/flow/v1',
      tokenUrl: 'https://pa.example.test/oauth/token',
      authMode: 'client_credentials' as const,
      secret: 'client-secret-123',
    }
    expect(
      parseConnectionDraft(draft, 1, { requireSecret: true }),
    ).toMatchObject({
      ok: false,
      field: 'clientId',
    })
    expect(
      parseConnectionDraft({ ...draft, clientId: 'cid' }, 1, {
        requireSecret: true,
      }),
    ).toMatchObject({ ok: true, value: { clientId: 'cid' } })
    expect(
      parseConnectionDraft(
        { ...draft, clientId: 'cid', baseUrl: 'http://insecure.test' },
        1,
        { requireSecret: true },
      ),
    ).toMatchObject({ ok: false, field: 'baseUrl' })
  })

  it('round-trips DATEV settings and swaps the revenue accounts with the chart', () => {
    const draft = withChart(
      {
        ...emptyDraft('datev'),
        consultantNumber: '29098',
        clientNumber: '55003',
      },
      'SKR04',
    )
    expect(draft.revenueDomestic).toBe('4400')
    const parsed = parseConnectionDraft(draft, 2, { requireSecret: true })
    expect(parsed.ok).toBe(true)
    if (!parsed.ok) return
    expect(parsed.value.secret).toBeNull()
    expect(parsed.value.config).toMatchObject({
      provider: 'datev',
      chart: 'SKR04',
    })
    const back = draftFromConnection({
      provider: 'datev',
      environment: 'production',
      config: parsed.value.config,
    })
    expect(back.consultantNumber).toBe('29098')
    expect(back.revenueReverseCharge).toBe('4337')
  })

  it('updates Lexware categories without a new key', () => {
    const draft = {
      ...emptyDraft('lexware_office'),
      categoryReverseCharge: '9075a4e3-66de-4795-a016-3889feca0d20',
    }
    const parsed = parseConnectionDraft(draft, 2, { requireSecret: false })
    expect(parsed).toMatchObject({
      ok: true,
      value: {
        secret: null,
        config: {
          provider: 'lexware_office',
          categories: {
            domestic: LEXWARE_DEFAULT_CATEGORIES.domestic,
            reverseCharge: '9075a4e3-66de-4795-a016-3889feca0d20',
          },
        },
      },
    })
  })
})
