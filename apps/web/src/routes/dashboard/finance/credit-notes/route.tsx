import { Outlet, createFileRoute } from '@tanstack/react-router'

export const Route = createFileRoute('/dashboard/finance/credit-notes')({
  component: FinanceCreditNotesLayout,
})

function FinanceCreditNotesLayout() {
  return <Outlet />
}
