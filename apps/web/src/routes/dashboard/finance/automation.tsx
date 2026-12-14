import { createFileRoute, redirect } from '@tanstack/react-router'

import {
  automationRedirectTarget,
  validateAutomationSearch,
} from '@/features/finance/analytics-search'

export const Route = createFileRoute('/dashboard/finance/automation')({
  validateSearch: validateAutomationSearch,
  beforeLoad: ({ search }) => {
    throw redirect({
      to: automationRedirectTarget(search.view),
      replace: true,
    })
  },
})
