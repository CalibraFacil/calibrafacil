import { i18n } from '@lingui/core'
import { t } from '@lingui/core/macro'
import { Link } from '@tanstack/react-router'

import {
  SettingsCard,
  SettingsEntry,
  SettingsGroup,
} from '@calibra-facil/ui/setting-rows'

import { getSettingsNavGroups } from '@/app/router/route-registry'
import { settingsNavGroupsFor } from '@/app/router/route-meta'
import { useIsLabManager } from '@/hooks/use-current-role'
import { useLabCountry } from '@/hooks/use-lab-country'

import { SETTINGS_PAGES, settingsPageDescription } from './registry'
import { SettingsPage } from './settings-page'
import { SETTINGS_SUMMARIES } from './summaries'

export function SettingsLandingPage() {
  const isLabManager = useIsLabManager()
  const { hiddenModules } = useLabCountry()
  const visible = new Map(
    settingsNavGroupsFor(true, hiddenModules).map((group) => [group.id, group]),
  )
  const groups = getSettingsNavGroups().flatMap((group) => {
    const shown = visible.get(group.id)
    return shown ? [shown] : []
  })

  return (
    <SettingsPage
      title={t`Configurações`}
      description={
        isLabManager
          ? t`Sua conta e o laboratório. Cada linha mostra como está agora.`
          : t`Sua conta. As configurações do laboratório ficam com os administradores.`
      }
    >
      <div className="flex flex-col gap-8">
        {groups.map((group) => {
          const locked = !isLabManager && group.id !== 'account'
          return (
            <SettingsGroup
              key={group.id}
              title={group.id === 'advanced' ? undefined : group.label}
              description={
                locked
                  ? t`Só administradores do laboratório mudam estas configurações.`
                  : undefined
              }
            >
              <SettingsCard>
                {group.items.map((item) => {
                  const definition = SETTINGS_PAGES[item.to]
                  const Summary = SETTINGS_SUMMARIES[item.to]
                  if (locked) {
                    return (
                      <SettingsEntry
                        key={item.to}
                        locked
                        icon={definition.icon}
                        title={item.label}
                        description={i18n._(
                          settingsPageDescription(definition, hiddenModules),
                        )}
                        value={t`Administradores`}
                      />
                    )
                  }
                  return (
                    <SettingsEntry
                      key={item.to}
                      icon={definition.icon}
                      title={item.label}
                      description={i18n._(
                        settingsPageDescription(definition, hiddenModules),
                      )}
                      value={Summary ? <Summary /> : undefined}
                      render={<Link to={item.to} />}
                    />
                  )
                })}
              </SettingsCard>
            </SettingsGroup>
          )
        })}
      </div>
    </SettingsPage>
  )
}
