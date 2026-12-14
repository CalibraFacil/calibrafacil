import { Outlet } from '@tanstack/react-router'

import { PageContainer } from '@calibra-facil/ui/page-container'

import { SettingsProvider } from '@/contexts/settings-context'

import { SettingsHashScroll } from './hash-scroll'
import { SettingsNav } from './nav'
import { SettingsNavDisclosure } from './settings-nav-disclosure'

export function SettingsLayout() {
  return (
    <SettingsProvider>
      <PageContainer width="default">
        <div className="flex flex-col gap-6 xl:flex-row xl:items-start xl:gap-12">
          <div className="xl:hidden">
            <SettingsNavDisclosure />
          </div>
          <div className="hidden xl:sticky xl:top-4 xl:block xl:max-h-[calc(100dvh-2rem)] xl:self-start xl:overflow-y-auto xl:pb-4">
            <SettingsNav />
          </div>
          <div className="@container min-w-0 max-w-4xl flex-1">
            <Outlet />
          </div>
        </div>
      </PageContainer>
      <SettingsHashScroll />
    </SettingsProvider>
  )
}
