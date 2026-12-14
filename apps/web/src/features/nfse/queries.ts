import { queryOptions } from '@tanstack/react-query'

import { calibraApi } from '@/utils/api'

export const nfseKeys = {
  all: ['nfse', 'documents'] as const,
  ofBillingDocument: (billingDocumentId: number) =>
    ['nfse', 'documents', 'billing-document', billingDocumentId] as const,
  issueCheck: (billingDocumentId: number) =>
    ['nfse', 'documents', 'issue-check', billingDocumentId] as const,
}

export function nfseOfBillingDocumentQueryOptions(billingDocumentId: number) {
  return queryOptions({
    queryKey: nfseKeys.ofBillingDocument(billingDocumentId),
    queryFn: () =>
      calibraApi.nfse.listDocuments({ query: { billingDocumentId } }),
  })
}

export function nfseIssueCheckQueryOptions(billingDocumentId: number) {
  return queryOptions({
    queryKey: nfseKeys.issueCheck(billingDocumentId),
    queryFn: () => calibraApi.nfse.checkIssue({ query: { billingDocumentId } }),
    staleTime: 0,
    gcTime: 0,
  })
}
