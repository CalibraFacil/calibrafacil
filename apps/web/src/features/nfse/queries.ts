import { queryOptions } from '@tanstack/react-query'

import { calibraApi } from '@/utils/api'

/** Query keys and options of the NFS-e records. */
export const nfseKeys = {
  all: ['nfse', 'documents'] as const,
  ofBillingDocument: (billingDocumentId: number) =>
    ['nfse', 'documents', 'billing-document', billingDocumentId] as const,
}

export function nfseOfBillingDocumentQueryOptions(billingDocumentId: number) {
  return queryOptions({
    queryKey: nfseKeys.ofBillingDocument(billingDocumentId),
    queryFn: () =>
      calibraApi.nfse.listDocuments({ query: { billingDocumentId } }),
  })
}
