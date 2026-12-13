import { createFileRoute } from '@tanstack/react-router'
import { t } from '@lingui/core/macro'

import { routeHead } from '@/app/router/route-registry'
import { DashboardIndex } from '@/features/dashboard/page'
import { loadDashboardIndexData } from '@/features/dashboard/queries'

export const Route = createFileRoute('/dashboard/')({
  loader: ({ context }) => loadDashboardIndexData(context.queryClient),
  head: () =>
    routeHead('/dashboard', [
      {
        name: 'description',
        content: t`Meu trabalho - o que aguarda você no laboratório`,
      },
    ]),
  component: DashboardIndex,
})
