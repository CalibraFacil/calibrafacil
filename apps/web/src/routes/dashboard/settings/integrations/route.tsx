import { Outlet, createFileRoute } from '@tanstack/react-router'

export const Route = createFileRoute('/dashboard/settings/integrations')({
  component: IntegrationsLayout,
})

function IntegrationsLayout() {
  return <Outlet />
}
