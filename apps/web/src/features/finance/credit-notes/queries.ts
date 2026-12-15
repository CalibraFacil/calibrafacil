import { queryOptions, useQuery } from '@tanstack/react-query'
import type { BillingCreditNoteStatus } from '@calibra-facil/shared'

import { calibraApi } from '@/utils/api'
import { routeData } from '@/lib/route-data'
import { financeKeys } from '@/features/finance/keys'

export type CreditNoteListFilters = {
  status?: BillingCreditNoteStatus
  query?: string
}

export function creditNotesQueryOptions(filters: CreditNoteListFilters = {}) {
  return queryOptions({
    queryKey: financeKeys.creditNoteList(
      `${filters.status ?? 'all'}:${filters.query ?? ''}`,
    ),
    queryFn: () =>
      calibraApi.creditNotes.listCreditNotes({
        query: {
          status: filters.status,
          query: filters.query || undefined,
        },
      }),
  })
}

export function creditNoteDetailQueryOptions(id: string | number) {
  return queryOptions({
    queryKey: financeKeys.creditNoteDetail(id),
    queryFn: () => calibraApi.creditNotes.getCreditNote({ params: { id } }),
  })
}

export function documentCreditQueryOptions(documentId: number) {
  return queryOptions({
    queryKey: financeKeys.documentCredit(documentId),
    queryFn: () =>
      calibraApi.creditNotes.getDocumentCredit({
        params: { id: documentId },
      }),
  })
}

const creditNotesRouteData = routeData(() => [creditNotesQueryOptions()])
export const loadCreditNotesData = creditNotesRouteData.load

export function useCreditNotes(filters: CreditNoteListFilters = {}) {
  return useQuery(creditNotesQueryOptions(filters))
}

export function useCreditNoteDetail(id: string | number) {
  return useQuery(creditNoteDetailQueryOptions(id))
}

export function useDocumentCredit(documentId: number, enabled = true) {
  return useQuery({ ...documentCreditQueryOptions(documentId), enabled })
}
