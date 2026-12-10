import {
  AlertDiamondIcon,
  ArrowDown01Icon,
  Building06Icon,
  HierarchyIcon,
  Key01Icon,
  Globe02Icon,
  LoginMethodIcon,
  Mail01Icon,
  MailSend01Icon,
  PlugSocketIcon,
  Notification01Icon,
  Settings02Icon,
  ShieldKeyIcon,
  UserGroupIcon,
  UserIcon,
  PenTool01Icon,
  SecurityCheckIcon,
  FingerPrintIcon,
} from '@hugeicons/core-free-icons'
import {
  AccreditedScopeIcon,
  CalibrationCertificateIcon,
  EnvironmentalConditionsIcon,
} from '@calibra-facil/ui/metrology-icons'
import { HugeiconsIcon } from '@hugeicons/react'
import { Link, useLocation } from '@tanstack/react-router'
import { useState } from 'react'

import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from '@calibra-facil/ui/collapsible'
import {
  getSettingsNavGroups,
  type SettingsNavRouteId,
} from '@/app/router/route-registry'
import { cn } from '@calibra-facil/ui/utils'

const settingsNavIcons = {
  '/dashboard/settings/profile': UserIcon,
  '/dashboard/settings/notifications': Notification01Icon,
  '/dashboard/settings/appearance': Settings02Icon,
  '/dashboard/settings/security': ShieldKeyIcon,
  '/dashboard/settings/authentication': LoginMethodIcon,
  '/dashboard/settings/passkeys': FingerPrintIcon,
  '/dashboard/settings/organization': Building06Icon,
  '/dashboard/settings/units': HierarchyIcon,
  '/dashboard/settings/members': UserGroupIcon,
  '/dashboard/settings/environment': EnvironmentalConditionsIcon,
  '/dashboard/settings/accredited-scope': AccreditedScopeIcon,
  '/dashboard/settings/certificate-numbering': CalibrationCertificateIcon,
  // The handwritten signature image keeps the pen; the ICP-Brasil A1
  // certificate (.p12) is a key, not a signature.
  '/dashboard/settings/signature': PenTool01Icon,
  '/dashboard/settings/certificates': Key01Icon,
  '/dashboard/settings/certificate-release': SecurityCheckIcon,
  '/dashboard/settings/automatic-send': MailSend01Icon,
  '/dashboard/settings/portal-domain': Globe02Icon,
  '/dashboard/settings/email-domain': Mail01Icon,
  '/dashboard/settings/integrations': PlugSocketIcon,
  '/dashboard/settings/danger': AlertDiamondIcon,
} satisfies Record<SettingsNavRouteId, typeof UserIcon>

interface SettingsNavItem {
  value: string
  label: string
  href: SettingsNavRouteId
  icon: React.ReactNode
}

interface SettingsNavGroup {
  label: string
  items: SettingsNavItem[]
}

const dangerRoute = '/dashboard/settings/danger'

function toNavItem(item: {
  to: SettingsNavRouteId
  value: string
  label: string
}): SettingsNavItem {
  return {
    value: item.value,
    label: item.label,
    href: item.to,
    icon: (
      <HugeiconsIcon
        icon={settingsNavIcons[item.to]}
        aria-hidden
        className={cn(
          'size-4 shrink-0',
          item.to === dangerRoute && 'text-destructive',
        )}
      />
    ),
  }
}

// Titles, grouping and order come from the route registry; only the icons are
// local. The "Avançado" group holds the danger zone, which sits apart.
const registryGroups = getSettingsNavGroups()
const advancedGroup = registryGroups.find((group) => group.id === 'advanced')
const dangerEntry = advancedGroup?.items.find((item) => item.to === dangerRoute)
if (!advancedGroup || !dangerEntry) {
  throw new Error('The route registry has no settings danger zone')
}

const settingsNavGroups: Array<SettingsNavGroup> = registryGroups
  .filter((group) => group.id !== 'advanced')
  .map((group) => ({ label: group.label, items: group.items.map(toNavItem) }))

const dangerNavItem = toNavItem(dangerEntry)

// The app's one active-state language (see NAV_ITEM_ACTIVE_CLASS in the
// sidebar): a quiet neutral fill, full-strength text at medium weight and the
// icon in the brand colour. The danger zone keeps its red icon throughout.
function navItemClass(isActive: boolean, isDanger = false) {
  return cn(
    'flex h-8 items-center gap-2.5 rounded-lg px-2.5 text-sm outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring',
    isActive
      ? cn(
          'bg-accent font-medium text-foreground',
          !isDanger && '[&>svg]:text-primary',
        )
      : 'text-muted-foreground hover:bg-accent/60 hover:text-foreground [&>svg]:opacity-80',
  )
}

export function SettingsNav() {
  const location = useLocation()

  const [openGroups, setOpenGroups] = useState<ReadonlySet<string>>(
    () => new Set(settingsNavGroups.map((group) => group.label)),
  )
  const setGroupOpen = (label: string, open: boolean) => {
    setOpenGroups((prev) => {
      const next = new Set(prev)
      if (open) {
        next.add(label)
      } else {
        next.delete(label)
      }
      return next
    })
  }

  return (
    <nav
      className="w-56 shrink-0 md:sticky md:top-4 md:self-start"
      aria-label="Configurações"
    >
      <div className="flex flex-col gap-3">
        {settingsNavGroups.map((group) => {
          const isOpen = openGroups.has(group.label)
          return (
            <Collapsible
              key={group.label}
              open={isOpen}
              onOpenChange={(open) => setGroupOpen(group.label, open)}
            >
              <CollapsibleTrigger className="group flex h-7 w-full items-center justify-between rounded-lg px-2.5 text-xs font-medium text-muted-foreground outline-none transition-colors hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring">
                <span>{group.label}</span>
                <HugeiconsIcon
                  icon={ArrowDown01Icon}
                  aria-hidden
                  className={cn(
                    'size-3.5 opacity-0 transition-[transform,opacity] duration-200 group-hover:opacity-100 group-focus-visible:opacity-100 motion-reduce:transition-none',
                    !isOpen && '-rotate-90 opacity-100',
                  )}
                />
              </CollapsibleTrigger>
              <CollapsibleContent>
                <ul className="mt-0.5 flex flex-col gap-0.5">
                  {group.items.map((item) => {
                    const isActive = location.pathname.startsWith(item.href)
                    return (
                      <li key={item.value}>
                        <Link
                          to={item.href}
                          className={navItemClass(isActive)}
                          aria-current={isActive ? 'page' : undefined}
                        >
                          {item.icon}
                          {item.label}
                        </Link>
                      </li>
                    )
                  })}
                </ul>
              </CollapsibleContent>
            </Collapsible>
          )
        })}

        <div className="border-t pt-2">
          <Link
            to={dangerNavItem.href}
            className={navItemClass(
              location.pathname.startsWith(dangerNavItem.href),
              true,
            )}
            aria-current={
              location.pathname.startsWith(dangerNavItem.href)
                ? 'page'
                : undefined
            }
          >
            {dangerNavItem.icon}
            {dangerNavItem.label}
          </Link>
        </div>
      </div>
    </nav>
  )
}
