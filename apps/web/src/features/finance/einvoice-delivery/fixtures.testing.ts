import type {
  EInvoiceDocumentDeliveryDto,
  EInvoiceTransmissionDto,
} from '@calibra-facil/contracts/einvoice-delivery'

export function transmissionFixture(
  overrides: Partial<EInvoiceTransmissionDto> = {},
): EInvoiceTransmissionDto {
  return {
    id: 41,
    publicId: '1b0c5d2e-41aa-4c55-9b7e-2f6d8c0a1e41',
    subject: 'invoice',
    paymentReceiptId: null,
    provider: 'billit',
    channel: 'peppol',
    environment: 'sandbox',
    status: 'DELIVERED',
    format: 'peppol-bis',
    processingRule: null,
    recipientScheme: '0208',
    recipientIdentifier: '0437299999',
    fileName: 'FAT-2026-0042.peppol-bis.xml',
    payloadSha256:
      '9f2b6c1e4d7a8b3c5e6f7a8b9c0d1e2f3a4b5c6d7e8f9a0b1c2d3e4f5a6b7c8d',
    providerReference: '987654',
    providerStatus: 'Delivered',
    providerStatusCode: 'Delivered',
    responseReason: null,
    providerTaxCents: null,
    legalNumber: null,
    legalStatus: null,
    legalStatusCode: null,
    legalDetail: null,
    legalStatusAt: null,
    attempts: 1,
    nextAttemptAt: null,
    lastErrorCode: null,
    lastErrorProviderCode: null,
    lastErrorMessage: null,
    submittedAt: '2026-12-14T09:12:00.000Z',
    deliveredAt: '2026-12-14T09:14:00.000Z',
    respondedAt: null,
    paidAt: null,
    failedAt: null,
    sendOptions: null,
    clearanceNumber: null,
    clearanceAt: null,
    verificationUrl: null,
    hasReceipt: false,
    cancelReason: null,
    cancelReplacement: null,
    cancelRequestedAt: null,
    cancelledAt: null,
    createdAt: '2026-12-14T09:11:58.000Z',
    updatedAt: '2026-12-14T09:14:00.000Z',
    ...overrides,
  }
}

export function deliveryFixture(
  overrides: Partial<EInvoiceDocumentDeliveryDto> = {},
): EInvoiceDocumentDeliveryDto {
  return {
    sellerCountry: 'BE',
    currency: 'EUR',
    taxCents: 4_284,
    publicBuyer: false,
    channels: [
      {
        channel: 'peppol',
        provider: 'billit',
        connectionId: 'c-1',
        environment: 'sandbox',
        format: 'peppol-bis',
        processingRule: null,
        recipientScheme: '0208',
        recipientIdentifier: '0437299999',
        block: null,
        problems: [],
      },
    ],
    transmissions: [],
    cfdiDefaults: null,
    payments: [],
    ...overrides,
  }
}
