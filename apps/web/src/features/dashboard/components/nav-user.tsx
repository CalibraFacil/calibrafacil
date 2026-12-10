import {
  Compass01Icon,
  ComputerIcon,
  Logout01Icon,
  Moon01Icon,
  Notification02Icon,
  Sun01Icon,
  UserCircleIcon,
} from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/react'
import { useTheme } from 'next-themes'

import { signOut, useSession } from '@calibra-facil/auth/client'
import { useQueryClient } from '@tanstack/react-query'
import { resolveSignOutWarning } from '@/runtime/sign-out-warning'
import { useSyncStatus } from '@/runtime/sync-status'
import { Link } from '@tanstack/react-router'

import { Avatar, AvatarFallback, AvatarImage } from '@calibra-facil/ui/avatar'
import { Button } from '@calibra-facil/ui/button'
import {
  Menu,
  MenuPopup,
  MenuGroup,
  MenuItem,
  MenuGroupLabel,
  MenuRadioGroup,
  MenuRadioItem,
  MenuSeparator,
  MenuTrigger,
} from '@calibra-facil/ui/menu'
import { useIsMobile } from '@calibra-facil/ui/use-mobile'
import { Skeleton } from '@calibra-facil/ui/skeleton'
import { startInterfaceTour } from '@/features/onboarding/interface-tour'
import {
  forgetDesktopOfflineAccess,
  markDesktopSignedOut,
} from '@/runtime/desktop-auth'

function getInitials(name: string) {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((word) => word[0])
    .join('')
    .toUpperCase()
}

/** The signed-in user's menu, at the right end of the app header. */
export function NavUser() {
  const isMobile = useIsMobile()
  const { theme, setTheme } = useTheme()
  const labSessionQuery = useSession()
  const session = labSessionQuery.data
  const sync = useSyncStatus()
  const queryClient = useQueryClient()
  const isPending = labSessionQuery.isPending

  const handleSignOut = async () => {
    // Unsent field work stays in this account's own local database — never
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
    // Nothing cached may outlive the session that fetched it.
    queryClient.clear()
    window.location.replace('/sign-in')
  }

  if (isPending) {
    return <Skeleton className="size-8 rounded-full" />
  }

  if (!session?.user) {
    return null
  }

  const user = session.user

  return (
    <Menu>
      <MenuTrigger
        render={
          <Button
            variant="ghost"
            size="icon"
            aria-label={`Conta de ${user.name}`}
            className="rounded-full"
          />
        }
      >
        <Avatar className="size-7">
          <AvatarImage src={user.image ?? ''} alt="" />
          <AvatarFallback className="text-[11px] font-medium">
            {getInitials(user.name)}
          </AvatarFallback>
        </Avatar>
      </MenuTrigger>
      <MenuPopup className="min-w-60" align="end" sideOffset={6}>
        <div className="flex items-center gap-2.5 px-2 py-2">
          <Avatar className="size-8">
            <AvatarImage src={user.image ?? ''} alt="" />
            <AvatarFallback className="text-xs font-medium">
              {getInitials(user.name)}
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
            <HugeiconsIcon icon={UserCircleIcon} />
            Meu perfil
          </MenuItem>
          <MenuItem render={<Link to="/dashboard/settings/notifications" />}>
            <HugeiconsIcon icon={Notification02Icon} />
            Preferências de notificação
          </MenuItem>
          {/* The tour points at the sidebar, which a phone keeps closed. */}
          {!isMobile ? (
            <MenuItem onClick={startInterfaceTour}>
              <HugeiconsIcon icon={Compass01Icon} />
              Conhecer o sistema
            </MenuItem>
          ) : null}
        </MenuGroup>
        <MenuSeparator />
        <MenuGroup>
          <MenuGroupLabel>Tema</MenuGroupLabel>
          <MenuRadioGroup
            value={theme ?? 'system'}
            onValueChange={(value) => {
              if (typeof value === 'string') setTheme(value)
            }}
          >
            <MenuRadioItem value="light" closeOnClick={false}>
              <HugeiconsIcon icon={Sun01Icon} />
              Claro
            </MenuRadioItem>
            <MenuRadioItem value="dark" closeOnClick={false}>
              <HugeiconsIcon icon={Moon01Icon} />
              Escuro
            </MenuRadioItem>
            <MenuRadioItem value="system" closeOnClick={false}>
              <HugeiconsIcon icon={ComputerIcon} />
              Do sistema
            </MenuRadioItem>
          </MenuRadioGroup>
        </MenuGroup>
        <MenuSeparator />
        <MenuItem onClick={handleSignOut}>
          <HugeiconsIcon icon={Logout01Icon} />
          Sair
        </MenuItem>
      </MenuPopup>
    </Menu>
  )
}
