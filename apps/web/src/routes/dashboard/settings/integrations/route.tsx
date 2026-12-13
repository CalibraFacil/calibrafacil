import { Outlet, createFileRoute } from '@tanstack/react-router'

// The integrations page (index.tsx) and its drift queue (drift.tsx) are
// siblings under this layout: without the outlet, the queue's URL rendered
// the integrations page.
export const Route = createFileRoute('/dashboard/settings/integrations')({
  component: IntegrationsLayout,
})

function IntegrationsLayout() {
  return <Outlet />
}
