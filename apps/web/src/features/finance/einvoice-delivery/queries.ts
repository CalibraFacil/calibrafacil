import { queryOptions } from '@tanstack/react-query'

import { calibraApi } from '@/utils/api'

export type DeliveryTarget =
  | { kind: 'document'; id: number }
  | { kind: 'creditNote'; id: number }

export const einvoiceDeliveryKeys = {
  all: ['einvoice-delivery'] as const,
  connections: ['einvoice-delivery', 'connections'] as const,
  lexwareCategories: (connectionId: string) =>
    ['einvoice-delivery', 'connections', connectionId, 'lexware'] as const,
  target: (target: DeliveryTarget) =>
    ['einvoice-delivery', target.kind, target.id] as const,
}

export function deliveryQueryOptions(target: DeliveryTarget) {
  return queryOptions({
    queryKey: einvoiceDeliveryKeys.target(target),
    queryFn: () =>
      target.kind === 'document'
        ? calibraApi.einvoiceDelivery.getDocumentDelivery({
            params: { id: target.id },
          })
        : calibraApi.einvoiceDelivery.getCreditNoteDelivery({
            params: { id: target.id },
          }),
  })
}
