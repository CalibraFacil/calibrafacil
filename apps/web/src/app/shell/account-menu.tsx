import {
  ArrowUpRightIcon,
  BellIcon,
  BookOpenIcon,
  CircleUserIcon,
  CompassIcon,
  KeyboardIcon,
  LogOutIcon,
  MonitorIcon,
  MoonIcon,
  SunIcon,
} from 'lucide-react'
import { t } from '@lingui/core/macro'
import { useTheme } from 'next-themes'
import { useQueryClient } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'

import { signOut, useSession } from '@calibra-facil/auth/client'
import { Avatar, AvatarFallback, AvatarImage } from '@calibra-facil/ui/avatar'
import {
  Menu,
  MenuGroup,
  MenuGroupLabel,
  MenuItem,
  MenuPopup,
  MenuRadioGroup,
  MenuRadioItem,
  MenuSeparator,
  MenuTrigger,
} from '@calibra-facil/ui/menu'
import { LanguageMenuGroup } from '@calibra-facil/ui/language-menu'
import { Skeleton } from '@calibra-facil/ui/skeleton'
import { useIsMobile } from '@calibra-facil/ui/use-mobile'

import { startInterfaceTour } from '@/features/onboarding/interface-tour'
import {
  forgetDesktopOfflineAccess,
  markDesktopSignedOut,
} from '@/runtime/desktop-auth'
import { resolveSignOutWarning } from '@/runtime/sign-out-warning'
import { useSyncStatus } from '@/runtime/sync-status'

import { forgetRecordMemory } from './record-memory'

function initialsOf(name: string) {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((word) => word[0])
    .join('')
    .toUpperCase()
}

/**
 * The signed-in user at the foot of the module rail: profile, theme,
 * language, the shortcut sheet, documentation and sign-out.
 */
export function AccountMenu({
  onShowShortcuts,
}: {
  onShowShortcuts: () => void
}) {
  const isMobile = useIsMobile()
  const { theme, setTheme } = useTheme()
  const { data: session, isPending } = useSession()
  const sync = useSyncStatus()
  const queryClient = useQueryClient()

  const handleSignOut = async () => {
    // Unsent field work stays in this account's own local database: never
    // deleted, never handed to whoever signs in next. The person walking away
    // from a shared bench PC cannot see that, so say it before they go.
    const warning = resolveSignOutWarning({
      isDesktop: sync.isDesktop,
      pendingOutboxCount: sync.pendingOutboxCount,
    })
    if (
      warning &&
      !window.confirm(`${warning.title}\n\n${warning.description}`)
    ) {
      return
    }
    await signOut()
    markDesktopSignedOut()
    await forgetDesktopOfflineAccess()
    // Nothing cached may outlive the session that fetched it, Fixados and
    // Recentes (record names) included.
    queryClient.clear()
    forgetRecordMemory()
    window.location.replace('/sign-in')
  }

  if (isPending) return <Skeleton className="size-7 rounded-full" />
  if (!session?.user) return null
  const user = session.user

  return (
    <Menu>
      <MenuTrigger
        aria-label={t`Conta de ${user.name}`}
        className="grid size-9 place-items-center rounded-full outline-none transition-colors hover:bg-sidebar-accent focus-visible:ring-2 focus-visible:ring-ring data-popup-open:bg-sidebar-accent"
      >
        <Avatar className="size-7 border border-sidebar-border">
          <AvatarImage src={user.image ?? ''} alt="" />
          <AvatarFallback className="text-[11px] font-semibold">
            {initialsOf(user.name)}
          </AvatarFallback>
        </Avatar>
      </MenuTrigger>
      <MenuPopup
        className="min-w-60"
        align="end"
        side={isMobile ? 'top' : 'right'}
        sideOffset={8}
      >
        <div className="flex items-center gap-2.5 px-2 py-2">
          <Avatar className="size-8">
            <AvatarImage src={user.image ?? ''} alt="" />
            <AvatarFallback className="text-xs font-medium">
              {initialsOf(user.name)}
            </AvatarFallback>
          </Avatar>
          <div className="grid min-w-0 flex-1 leading-tight">
            <span className="truncate text-sm font-medium">{user.name}</span>
            <span className="truncate text-xs text-muted-foreground">
              {user.email}
            </span>
          </div>
        </div>
        <MenuSeparator />
        <MenuGroup>
          <MenuItem render={<Link to="/dashboard/settings/profile" />}>
            <CircleUserIcon />
            {t`Meu perfil`}
          </MenuItem>
          <MenuItem render={<Link to="/dashboard/settings/notifications" />}>
            <BellIcon />
            {t`Preferências de notificação`}
          </MenuItem>
          <MenuItem onClick={onShowShortcuts}>
            <KeyboardIcon />
            {t`Atalhos de teclado`}
          </MenuItem>
          {/* The tour points at the rail, which a phone keeps in a drawer. */}
          {!isMobile ? (
            <MenuItem onClick={startInterfaceTour}>
              <CompassIcon />
              {t`Conhecer o sistema`}
            </MenuItem>
          ) : null}
          <MenuItem
            render={
              <a
                href="https://calibrafacil.com/docs"
                target="_blank"
                rel="noopener noreferrer"
              />
            }
          >
            <BookOpenIcon />
            {t`Documentação`}
            <ArrowUpRightIcon aria-hidden className="ms-auto opacity-70" />
            <span className="sr-only">{t`(abre em nova aba)`}</span>
          </MenuItem>
        </MenuGroup>
        <MenuSeparator />
        <MenuGroup>
          <MenuGroupLabel>{t`Tema`}</MenuGroupLabel>
          <MenuRadioGroup
            value={theme ?? 'system'}
            onValueChange={(value) => {
              if (typeof value === 'string') setTheme(value)
            }}
          >
            <MenuRadioItem value="light" closeOnClick={false}>
              <SunIcon />
              {t`Claro`}
            </MenuRadioItem>
            <MenuRadioItem value="dark" closeOnClick={false}>
              <MoonIcon />
              {t`Escuro`}
            </MenuRadioItem>
            <MenuRadioItem value="system" closeOnClick={false}>
              <MonitorIcon />
              {t`Do sistema`}
            </MenuRadioItem>
          </MenuRadioGroup>
        </MenuGroup>
        <MenuSeparator />
        <LanguageMenuGroup />
        <MenuSeparator />
        <MenuItem onClick={handleSignOut}>
          <LogOutIcon />
          {t`Sair`}
        </MenuItem>
      </MenuPopup>
    </Menu>
  )
}
