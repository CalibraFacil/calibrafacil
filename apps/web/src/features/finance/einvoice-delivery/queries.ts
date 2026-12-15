import { queryOptions } from '@tanstack/react-query'

import { einvoiceDeliveryApi } from '@/utils/einvoice-delivery-api'

export type DeliveryTarget =
  | { kind: 'document'; id: number }
  | { kind: 'creditNote'; id: number }

export const einvoiceDeliveryKeys = {
  all: ['einvoice-delivery'] as const,
  connections: ['einvoice-delivery', 'connections'] as const,
  lexwareCategories: (connectionId: string) =>
    ['einvoice-delivery', 'connections', connectionId, 'lexware'] as const,
  accountingOptions: (connectionId: string) =>
    ['einvoice-delivery', 'connections', connectionId, 'accounting'] as const,
  legalOptions: (connectionId: string) =>
    ['einvoice-delivery', 'connections', connectionId, 'legal'] as const,
  target: (target: DeliveryTarget) =>
    ['einvoice-delivery', target.kind, target.id] as const,
}

export function deliveryQueryOptions(target: DeliveryTarget) {
  return queryOptions({
    queryKey: einvoiceDeliveryKeys.target(target),
    queryFn: () =>
      target.kind === 'document'
        ? einvoiceDeliveryApi.getDocumentDelivery({
            params: { id: target.id },
          })
        : einvoiceDeliveryApi.getCreditNoteDelivery({
            params: { id: target.id },
          }),
  })
}
