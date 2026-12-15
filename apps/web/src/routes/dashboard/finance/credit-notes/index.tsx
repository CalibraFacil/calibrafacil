import { createFileRoute } from '@tanstack/react-router'

import { CreditNotesListPage } from '@/features/finance/credit-notes/credit-notes-list-page'
import { loadCreditNotesData } from '@/features/finance/credit-notes/queries'
import { routeHead } from '@/app/router/route-registry'

export const Route = createFileRoute('/dashboard/finance/credit-notes/')({
  loader: ({ context }) => loadCreditNotesData(context.queryClient),
  head: () => routeHead('/dashboard/finance/credit-notes'),
  component: CreditNotesListPage,
})
