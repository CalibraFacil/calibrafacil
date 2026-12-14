import { createFileRoute } from '@tanstack/react-router'

import { CountryModuleGate } from '@/components/country-module-gate'
import { TanStackUnsavedChangesGate } from '@/lib/unsaved-changes-gate'
import { NfseSettingsPage } from '@/features/settings/nfse/nfse-settings-page'
import { routeHead } from '@/app/router/route-registry'

export const Route = createFileRoute('/dashboard/settings/nfse')({
  head: () => routeHead('/dashboard/settings/nfse'),
  component: () => (
    <CountryModuleGate module="nfse">
      <NfseSettingsPage UnsavedChangesGate={TanStackUnsavedChangesGate} />
    </CountryModuleGate>
  ),
})
