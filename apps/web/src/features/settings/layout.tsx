import { Outlet } from '@tanstack/react-router'

import { PageContainer } from '@calibra-facil/ui/page-container'

import { SettingsProvider } from '@/contexts/settings-context'
import { SettingsNav } from '@/components/settings-nav'

import { SettingsHashScroll } from './hash-scroll'
import { SettingsNavDisclosure } from './settings-nav-disclosure'

/**
 * The settings shell: the groups-and-search nav on the left from `xl` up, a
 * disclosure above the page below it (the app sidebar leaves a 14rem nav + the
 * form too little room on a tablet), and the page itself. Each page renders
 * its own `PageHeader`, so the page title is the one `h1` (the breadcrumb
 * already says "Configurações").
 */
export function SettingsLayout() {
  return (
    <SettingsProvider>
      <PageContainer width="default">
        <div className="flex flex-col gap-6 xl:flex-row xl:items-start xl:gap-10">
          <div className="xl:hidden">
            <SettingsNavDisclosure />
          </div>
          <div className="hidden xl:sticky xl:top-4 xl:block xl:self-start">
            <SettingsNav />
          </div>
          {/* The container the settings sections measure themselves against. */}
          <div className="@container min-w-0 flex-1">
            <Outlet />
          </div>
        </div>
      </PageContainer>
      <SettingsHashScroll />
    </SettingsProvider>
  )
}
