import { useLocation, useNavigate } from '@tanstack/react-router'

import {
  NativeSelect,
  NativeSelectOption,
} from '@calibra-facil/ui/native-select'

import { getSettingsNavGroups } from '@/app/router/route-registry'

const groups = getSettingsNavGroups()

/**
 * The settings sub-nav as a select, for every width that cannot spare a fixed
 * 14rem column next to the form (the app sidebar already takes its share).
 * The vertical nav takes over from `xl` (see `SettingsLayout`).
 */
export function SettingsSectionSelect() {
  const pathname = useLocation({ select: (location) => location.pathname })
  const navigate = useNavigate()

  const items = groups.flatMap((group) => group.items)
  const current = items.find((item) => pathname.startsWith(item.to))

  return (
    <NativeSelect
      aria-label="Seção das configurações"
      value={current?.to ?? ''}
      onChange={(event) => {
        const next = items.find((item) => item.to === event.target.value)
        if (next) void navigate({ to: next.to })
      }}
      className="w-full sm:max-w-xs"
    >
      {groups.map((group) => (
        <optgroup key={group.id} label={group.label}>
          {group.items.map((item) => (
            <NativeSelectOption key={item.to} value={item.to}>
              {item.label}
            </NativeSelectOption>
          ))}
        </optgroup>
      ))}
    </NativeSelect>
  )
}
