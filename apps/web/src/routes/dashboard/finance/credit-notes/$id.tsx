import { createFileRoute } from '@tanstack/react-router'

import { CreditNoteDetailPage } from '@/features/finance/credit-notes/credit-note-detail-page'
import { routeHead } from '@/app/router/route-registry'

export const Route = createFileRoute('/dashboard/finance/credit-notes/$id')({
  head: () => routeHead('/dashboard/finance/credit-notes/$id'),
  component: CreditNoteDetailRoute,
})

function CreditNoteDetailRoute() {
  const { id } = Route.useParams()

  return <CreditNoteDetailPage id={id} />
}
