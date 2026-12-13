import { t } from '@lingui/core/macro'
import { ChevronDownIcon } from 'lucide-react'
import { useLocation } from '@tanstack/react-router'
import { useState } from 'react'

import { Button } from '@calibra-facil/ui/button'
import { cn } from '@calibra-facil/ui/utils'

import { settingsNavGroupsFor } from '@/app/router/route-meta'
import { SettingsNav } from '@/components/settings-nav'
import { useIsLabManager } from '@/hooks/use-current-role'

/**
 * The settings navigation below `xl`, where the app sidebar leaves a fixed nav
 * column too little room: a bar naming where you are ("Conta › Perfil") that
 * opens the same groups-and-search list in place. Choosing a page closes it, so
 * the phone flow is the list first, then the page.
 */
export function SettingsNavDisclosure() {
  const pathname = useLocation({ select: (location) => location.pathname })
  const groups = settingsNavGroupsFor(useIsLabManager())
  const [open, setOpen] = useState(false)

  const current = groups
    .flatMap((group) =>
      group.items.map((item) => ({
        group: group.label,
        label: item.label,
        to: item.to,
      })),
    )
    .find((item) => pathname.startsWith(item.to))

  return (
    <div className="flex flex-col gap-3">
      <Button
        type="button"
        variant="outline"
        aria-expanded={open}
        aria-controls="settings-nav-disclosure"
        onClick={() => setOpen((prev) => !prev)}
        className="w-full justify-between sm:max-w-xs"
      >
        <span className="min-w-0 truncate">
          {current ? (
            <>
              <span className="text-muted-foreground">{current.group} › </span>
              {current.label}
            </>
          ) : (
            t`Configurações`
          )}
        </span>
        <ChevronDownIcon
          aria-hidden
          className={cn(
            'size-4 shrink-0 transition-transform duration-200 motion-reduce:transition-none',
            open && 'rotate-180',
          )}
        />
      </Button>
      {open ? (
        <div
          id="settings-nav-disclosure"
          className="rounded-xl border bg-card p-3 sm:max-w-xs"
        >
          <SettingsNav onNavigate={() => setOpen(false)} />
        </div>
      ) : null}
    </div>
  )
}
