import { createFileRoute } from '@tanstack/react-router'

import { CountryModuleGate } from '@/components/country-module-gate'
import { InstrumentCatalogSettingsPage } from '@/features/settings/instrument-catalog-page'
import { routeHead } from '@/app/router/route-registry'

export const Route = createFileRoute('/dashboard/settings/instrument-catalog')({
  head: () => routeHead('/dashboard/settings/instrument-catalog'),
  component: () => (
    <CountryModuleGate module="inmetro">
      <InstrumentCatalogSettingsPage />
    </CountryModuleGate>
  ),
})
