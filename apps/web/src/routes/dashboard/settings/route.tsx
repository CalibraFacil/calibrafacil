import { createFileRoute } from '@tanstack/react-router'
import { t } from '@lingui/core/macro'

import { routeHead } from '@/app/router/route-registry'
import { SettingsLayout } from '@/features/settings/layout'

export const Route = createFileRoute('/dashboard/settings')({
  head: () =>
    routeHead('/dashboard/settings', [
      {
        name: 'description',
        content: t`Configurações da sua conta CalibraFácil`,
      },
    ]),
  component: SettingsLayout,
})
