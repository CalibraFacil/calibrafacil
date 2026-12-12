import { createFileRoute, redirect } from '@tanstack/react-router'

import {
  automationRedirectTarget,
  validateAutomationSearch,
} from '@/features/finance/analytics-search'

// Automação duplicated two Configurações pages (same components); the old URL,
// and its `?view=envio` tab, land on the page they showed.
export const Route = createFileRoute('/dashboard/finance/automation')({
  validateSearch: validateAutomationSearch,
  beforeLoad: ({ search }) => {
    throw redirect({
      to: automationRedirectTarget(search.view),
      replace: true,
    })
  },
})
