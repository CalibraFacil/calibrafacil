// @vitest-environment jsdom

import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({
  getDocumentDelivery: vi.fn(),
  getCreditNoteDelivery: vi.fn(),
  sendDocument: vi.fn(),
  sendCreditNote: vi.fn(),
  retryTransmission: vi.fn(),
  refreshTransmission: vi.fn(),
  getLegalInvoiceFile: vi.fn(),
  cancelTransmission: vi.fn(),
  sendPaymentComplement: vi.fn(),
  getTransmissionReceipt: vi.fn(),
}))

const toasts = vi.hoisted(() => ({
  success: vi.fn(),
  warning: vi.fn(),
  error: vi.fn(),
}))

vi.mock('@calibra-facil/ui/toast-facade', () => ({ toast: toasts }))
vi.mock('@/utils/einvoice-delivery-api', () => ({
  einvoiceDeliveryApi: mocks,
}))

import { EInvoiceDeliverySection } from './delivery-section'
import { deliveryFixture, transmissionFixture } from './fixtures.testing'

function renderSection(canSend = true, onOpenEInvoice?: () => void) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })
  return render(
    <QueryClientProvider client={client}>
      <EInvoiceDeliverySection
        target={{ kind: 'document', id: 7 }}
        title="FAT-2026-0042"
        canSend={canSend}
        onOpenEInvoice={onOpenEInvoice}
      />
    </QueryClientProvider>,
  )
}

describe('EInvoiceDeliverySection', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })
  afterEach(() => {
    cleanup()
  })

  it('offers the Peppol send with the recipient, and sends after confirming', async () => {
    mocks.getDocumentDelivery.mockResolvedValue({ data: deliveryFixture() })
    mocks.sendDocument.mockResolvedValue({
      data: deliveryFixture({
        channels: [
          {
            ...deliveryFixture().channels[0]!,
            block: 'already_sent',
          },
        ],
        transmissions: [transmissionFixture({ status: 'SUBMITTED' })],
      }),
    })
    renderSection()
    expect(await screen.findByText('Rede Peppol')).toBeTruthy()
    expect(screen.getByText('0208:0437299999')).toBeTruthy()
    fireEvent.click(
      screen.getByRole('button', { name: /Enviar pela rede Peppol/ }),
    )
    const confirm = await screen.findAllByRole('button', {
      name: /Enviar pela rede Peppol/,
    })
    fireEvent.click(confirm.at(-1)!)
    await waitFor(() =>
      expect(mocks.sendDocument).toHaveBeenCalledWith({
        params: { id: 7 },
        body: { channel: 'peppol' },
      }),
    )
    await waitFor(() => expect(toasts.success).toHaveBeenCalled())
  })

  it('explains what blocks a channel and keeps the button off', async () => {
    mocks.getDocumentDelivery.mockResolvedValue({
      data: deliveryFixture({
        channels: [
          {
            ...deliveryFixture().channels[0]!,
            recipientScheme: null,
            recipientIdentifier: null,
            block: 'recipient_missing',
          },
        ],
      }),
    })
    renderSection()
    expect(
      await screen.findByText(/O cliente não tem identificador Peppol/),
    ).toBeTruthy()
    const button = screen.getByRole('button', {
      name: /Enviar pela rede Peppol/,
    })
    expect(button.hasAttribute('disabled')).toBe(true)
  })

  it('shows a failure in plain words with the provider code and offers to send again', async () => {
    mocks.getDocumentDelivery.mockResolvedValue({
      data: deliveryFixture({
        transmissions: [
          transmissionFixture({
            status: 'FAILED',
            lastErrorCode: 'recipient_not_registered',
            lastErrorProviderCode: '0208:0437299999',
            lastErrorMessage:
              'The participant is not registered in the Peppol directory.',
          }),
        ],
      }),
    })
    mocks.retryTransmission.mockResolvedValue({
      data: transmissionFixture({ status: 'SUBMITTED' }),
    })
    renderSection()
    expect(
      await screen.findByText(
        'O cliente não recebe faturas eletrônicas por este canal com o identificador informado.',
      ),
    ).toBeTruthy()
    expect(screen.getByText(/0208:0437299999 · The participant/)).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: /Enviar de novo/ }))
    await waitFor(() =>
      expect(mocks.retryTransmission).toHaveBeenCalledWith({
        params: { id: 41 },
      }),
    )
  })

  it('points a public buyer to the XRechnung download', async () => {
    const open = vi.fn()
    mocks.getDocumentDelivery.mockResolvedValue({
      data: deliveryFixture({
        sellerCountry: 'DE',
        publicBuyer: true,
        channels: [],
      }),
    })
    renderSection(true, open)
    fireEvent.click(
      await screen.findByRole('button', { name: /Baixar XRechnung/ }),
    )
    expect(open).toHaveBeenCalled()
  })

  it('renders nothing when the country has no channel', async () => {
    mocks.getDocumentDelivery.mockResolvedValue({
      data: deliveryFixture({ sellerCountry: 'BR', channels: [] }),
    })
    const { container } = renderSection()
    await waitFor(() => expect(mocks.getDocumentDelivery).toHaveBeenCalled())
    await waitFor(() => expect(container.textContent).toBe(''))
  })

  it('shows a Xero posting in bookkeeping words and warns when its tax differs', async () => {
    mocks.getDocumentDelivery.mockResolvedValue({
      data: deliveryFixture({
        sellerCountry: 'GB',
        currency: 'GBP',
        taxCents: 4_000,
        channels: [
          {
            channel: 'xero',
            provider: 'xero',
            connectionId: 'c-2',
            environment: 'production',
            format: 'xero-json',
            processingRule: null,
            recipientScheme: null,
            recipientIdentifier: null,
            block: 'already_sent',
            problems: [],
          },
        ],
        transmissions: [
          transmissionFixture({
            provider: 'xero',
            channel: 'xero',
            environment: 'production',
            format: 'xero-json',
            providerReference: 'inv-1',
            providerStatus: 'AUTHORISED · allocated',
            providerStatusCode: null,
            providerTaxCents: 3_999,
          }),
        ],
      }),
    })
    renderSection()
    expect(await screen.findAllByText('Lançada')).not.toHaveLength(0)
    expect(
      screen.getByText('Aprovada, em aberto · Abatida da fatura'),
    ).toBeTruthy()
    expect(screen.getByText(/Xero calculou .*39,99.* de imposto/)).toBeTruthy()
  })

  it('shows the legal invoice the issuer returned, and downloads its files', async () => {
    mocks.getDocumentDelivery.mockResolvedValue({
      data: deliveryFixture({
        channels: [],
        transmissions: [
          transmissionFixture({
            provider: 'fatture_in_cloud',
            channel: 'fatture_in_cloud',
            environment: 'production',
            format: 'fatture-in-cloud-json',
            providerReference: '9001',
            providerStatus: 'sdi:sent',
            providerStatusCode: 'RC',
            legalNumber: '12/A',
            legalStatus: 'delivered',
            legalStatusCode: 'RC',
            legalStatusAt: '2026-12-15T10:00:00.000Z',
          }),
        ],
      }),
    })
    mocks.getLegalInvoiceFile.mockResolvedValue({
      blob: new Blob(['<xml/>']),
      fileName: '12_A.xml',
    })
    const createObjectURL = vi.fn(() => 'blob:legal')
    const revokeObjectURL = vi.fn()
    vi.stubGlobal(
      'URL',
      Object.assign(URL, { createObjectURL, revokeObjectURL }),
    )
    renderSection()
    expect(await screen.findByText('12/A')).toBeTruthy()
    expect(screen.getByText('Entregue ao cliente pelo SdI')).toBeTruthy()
    expect(screen.getByText(/Entregue pelo SdI/)).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: /XML FatturaPA/ }))
    await waitFor(() =>
      expect(mocks.getLegalInvoiceFile).toHaveBeenCalledWith(41, 'xml'),
    )
    await waitFor(() => expect(createObjectURL).toHaveBeenCalled())
    vi.unstubAllGlobals()
  })

  it('stamps a CFDI with the customer options, then shows the UUID and asks the reason to cancel', async () => {
    const cfdiChannel = {
      ...deliveryFixture().channels[0]!,
      channel: 'cfdi' as const,
      provider: 'sw_sapien' as const,
      format: 'cfdi-4.0',
      recipientScheme: null,
      recipientIdentifier: null,
    }
    const stamped = transmissionFixture({
      id: 52,
      provider: 'sw_sapien',
      channel: 'cfdi',
      status: 'CLEARED',
      format: 'cfdi-4.0',
      clearanceNumber: 'E710E588-269D-421E-81C3-2B77F58C31AA',
      clearanceAt: '2026-12-14T16:14:30.000Z',
      verificationUrl:
        'https://verificacfdi.facturaelectronica.sat.gob.mx/default.aspx?id=E710E588-269D-421E-81C3-2B77F58C31AA',
      hasReceipt: true,
      sendOptions: {
        kind: 'cfdi',
        receiverTaxRegime: '601',
        use: 'G03',
        paymentMethod: 'PPD',
        paymentForm: '99',
      },
    })
    mocks.getDocumentDelivery.mockResolvedValue({
      data: deliveryFixture({
        sellerCountry: 'MX',
        channels: [cfdiChannel],
        cfdiDefaults: {
          kind: 'cfdi',
          receiverTaxRegime: '626',
          use: 'G03',
          paymentMethod: 'PUE',
          paymentForm: '03',
        },
      }),
    })
    mocks.sendDocument.mockResolvedValue({
      data: deliveryFixture({
        sellerCountry: 'MX',
        channels: [{ ...cfdiChannel, block: 'already_sent' }],
        transmissions: [stamped],
      }),
    })
    renderSection()
    fireEvent.click(
      await screen.findByRole('button', { name: /Timbrar o CFDI/ }),
    )
    expect(
      await screen.findByText('626 - Régimen Simplificado de Confianza'),
    ).toBeTruthy()
    const confirm = await screen.findAllByRole('button', {
      name: /Timbrar o CFDI/,
    })
    fireEvent.click(confirm.at(-1)!)
    await waitFor(() =>
      expect(mocks.sendDocument).toHaveBeenCalledWith({
        params: { id: 7 },
        body: {
          channel: 'cfdi',
          options: {
            kind: 'cfdi',
            receiverTaxRegime: '626',
            use: 'G03',
            paymentMethod: 'PUE',
            paymentForm: '03',
          },
        },
      }),
    )
    await waitFor(() =>
      expect(toasts.success).toHaveBeenCalledWith('CFDI timbrado'),
    )
  })

  it('a stamped CFDI offers the SAT link, the XML and the cancellation, and a PPD invoice its payment complements', async () => {
    mocks.getDocumentDelivery.mockResolvedValue({
      data: deliveryFixture({
        sellerCountry: 'MX',
        channels: [],
        transmissions: [
          transmissionFixture({
            id: 52,
            provider: 'sw_sapien',
            channel: 'cfdi',
            status: 'CLEARED',
            clearanceNumber: 'E710E588-269D-421E-81C3-2B77F58C31AA',
            verificationUrl:
              'https://verificacfdi.facturaelectronica.sat.gob.mx/default.aspx?id=E710',
            hasReceipt: true,
          }),
        ],
        payments: [
          {
            receiptId: 9,
            receivedAt: '2026-12-20T18:00:00.000Z',
            amountCents: 232_000,
            installmentNumber: 1,
            method: 'BANK_TRANSFER',
            transmissions: [],
          },
        ],
      }),
    })
    mocks.cancelTransmission.mockResolvedValue({
      data: transmissionFixture({ status: 'CANCEL_REQUESTED' }),
    })
    renderSection()
    expect(
      await screen.findByText('E710E588-269D-421E-81C3-2B77F58C31AA'),
    ).toBeTruthy()
    expect(
      screen.getByText('Verificar no SAT').closest('a')?.getAttribute('href'),
    ).toContain('verificacfdi.facturaelectronica.sat.gob.mx')
    expect(
      screen.getByRole('button', { name: /Baixar XML timbrado/ }),
    ).toBeTruthy()
    expect(
      screen.getByRole('button', { name: /Emitir complemento/ }),
    ).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: /Pedir cancelamento/ }))
    const submit = await screen.findAllByRole('button', {
      name: /Pedir cancelamento/,
    })
    fireEvent.click(submit.at(-1)!)
    await waitFor(() =>
      expect(mocks.cancelTransmission).toHaveBeenCalledWith({
        params: { id: 52 },
        body: { reason: '02', replacement: null },
      }),
    )
  })
})
