import { t } from '@lingui/core/macro'
import { ChevronDownIcon, ChevronLeftIcon } from 'lucide-react'
import { Link, useLocation } from '@tanstack/react-router'
import { useState } from 'react'

import { Button } from '@calibra-facil/ui/button'
import { cn } from '@calibra-facil/ui/utils'

import { useIsLabManager } from '@/hooks/use-current-role'

import { SettingsNav, currentSettingsPage, isSettingsHome } from './nav'

export function SettingsNavDisclosure() {
  const pathname = useLocation({ select: (location) => location.pathname })
  const current = currentSettingsPage(pathname, useIsLabManager())
  const [open, setOpen] = useState(false)

  if (isSettingsHome(pathname)) {
    return <SettingsNav searchOnly className="sm:max-w-xs" />
  }

  return (
    <div className="flex flex-col gap-3">
      <Link
        to="/dashboard/settings"
        className="-ms-1 flex w-fit items-center gap-1 rounded-md px-1 text-muted-foreground text-sm outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring pointer-coarse:min-h-11"
      >
        <ChevronLeftIcon aria-hidden className="size-4 rtl:rotate-180" />
        {t`Configurações`}
      </Link>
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
