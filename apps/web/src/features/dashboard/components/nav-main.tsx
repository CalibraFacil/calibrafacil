import { ArrowRight01Icon } from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/react'
import { Link, useLocation } from '@tanstack/react-router'
import type { ReactNode } from 'react'

import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from '@calibra-facil/ui/collapsible'
import {
  SidebarGroup,
  SidebarGroupLabel,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarMenuSub,
  SidebarMenuSubButton,
  SidebarMenuSubItem,
} from '@calibra-facil/ui/sidebar'
import { STATUS_TONE } from '@calibra-facil/ui/status-tone'
import { cn } from '@calibra-facil/ui/utils'
import { usePathPrewarmIntent } from '@/lib/use-route-prewarm-intent'

import type { NavCount } from './nav-counts'

export type NavMainItem = {
  title: string
  url: string
  /** `data-tour` value for the guided tour. */
  tourId?: string
  icon?: ReactNode
  count?: NavCount
  items?: Array<{
    icon?: ReactNode
    title: string
    url: string
    count?: NavCount
  }>
}

type NavMainProps = {
  items: Array<NavMainItem>
  label?: string
}

/**
 * The one active-state language of the app's navigation (sidebar and the
 * settings sub-nav): a quiet neutral fill, full-strength text at medium
 * weight, and the icon in the brand colour. Inactive items keep the muted
 * sidebar text and a muted icon.
 */
export const NAV_ITEM_ACTIVE_CLASS =
  '[&>svg]:text-sidebar-foreground/80 data-[active=true]:[&>svg]:text-primary'

export function matchesNavPath(pathname: string, targetUrl: string) {
  if (targetUrl.startsWith('#') || targetUrl.startsWith('http')) {
    return false
  }

  if (targetUrl === '/dashboard') {
    return pathname === targetUrl || pathname === `${targetUrl}/`
  }

  return pathname === targetUrl || pathname.startsWith(`${targetUrl}/`)
}

export function NavMain({ items, label }: NavMainProps) {
  const location = useLocation()
  const matchesPath = (targetUrl: string) =>
    matchesNavPath(location.pathname, targetUrl)

  return (
    <SidebarGroup className="py-1.5">
      {label ? (
        <SidebarGroupLabel className="h-7 text-sidebar-foreground">
          {label}
        </SidebarGroupLabel>
      ) : null}

      <SidebarMenu className="gap-0.5">
        {items.map((item) => {
          const isActive =
            matchesPath(item.url) ||
            item.items?.some((sub) => matchesPath(sub.url))

          return (
            <NavMainItem
              key={item.title}
              isActive={Boolean(isActive)}
              item={item}
              matchesPath={matchesPath}
            />
          )
        })}
      </SidebarMenu>
    </SidebarGroup>
  )
}

/**
 * A count at the end of a nav item. The number is plain sidebar text for a
 * queue and the tone colour for something late. In the collapsed icon rail
 * the number gives way to a small tone dot on the icon (only for a non-neutral
 * count: a queue is not an alarm); the screen-reader text stays in both modes.
 * `inGroupTrigger` hides the number while its group is open, since the
 * children then show their own counts.
 */
export function NavItemCount({
  count,
  inGroupTrigger = false,
}: {
  count: NavCount
  inGroupTrigger?: boolean
}) {
  return (
    <>
      <span
        title={count.label}
        data-slot="nav-count"
        className={cn(
          'ms-auto shrink-0 rounded-md px-1.5 text-xs font-medium tabular-nums leading-5 group-data-[collapsible=icon]:hidden',
          count.tone === 'neutral'
            ? 'text-sidebar-foreground'
            : STATUS_TONE[count.tone].surface,
          inGroupTrigger && 'group-data-open/collapsible:hidden',
        )}
      >
        <span aria-hidden>{count.value > 99 ? '99+' : count.value}</span>
        <span className="sr-only">, {count.label}</span>
      </span>
      {count.tone !== 'neutral' ? (
        <span
          aria-hidden
          data-slot="nav-count-dot"
          className={cn(
            'pointer-events-none absolute end-1 top-1 hidden size-2 rounded-full ring-2 ring-sidebar group-data-[collapsible=icon]:block',
            STATUS_TONE[count.tone].dot,
          )}
        />
      ) : null}
      <span className="sr-only hidden group-data-[collapsible=icon]:inline">
        , {count.label}
      </span>
    </>
  )
}

function NavMainLink({
  url,
  isActive,
  icon,
  title,
  count,
}: {
  url: string
  isActive: boolean
  icon?: ReactNode
  title: string
  count?: NavCount
}) {
  const prewarmIntentHandlers = usePathPrewarmIntent(
    url.startsWith('#') ? null : url,
  )

  return (
    <SidebarMenuButton
      render={url.startsWith('#') ? <a href={url} /> : <Link to={url} />}
      isActive={isActive}
      tooltip={count ? `${title} · ${count.label}` : title}
      className={cn('relative', NAV_ITEM_ACTIVE_CLASS)}
      {...prewarmIntentHandlers}
    >
      {icon}
      <span className="min-w-0 flex-1 truncate">{title}</span>
      {count ? <NavItemCount count={count} /> : null}
    </SidebarMenuButton>
  )
}

function NavMainSubLink({
  icon,
  url,
  isActive,
  title,
  count,
}: {
  icon?: ReactNode
  url: string
  isActive: boolean
  title: string
  count?: NavCount
}) {
  const prewarmIntentHandlers = usePathPrewarmIntent(
    url.startsWith('#') ? null : url,
  )

  return (
    <SidebarMenuSubButton
      isActive={isActive}
      render={url.startsWith('#') ? <a href={url} /> : <Link to={url} />}
      className={cn(
        'text-sidebar-foreground data-[active=true]:font-medium',
        NAV_ITEM_ACTIVE_CLASS,
      )}
      {...prewarmIntentHandlers}
    >
      {icon}
      <span className="min-w-0 flex-1 truncate">{title}</span>
      {count ? <NavItemCount count={count} /> : null}
    </SidebarMenuSubButton>
  )
}

function NavMainItem({
  item,
  isActive,
  matchesPath,
}: {
  item: NavMainItem
  isActive: boolean
  matchesPath: (targetUrl: string) => boolean
}) {
  if (item.items?.length) {
    return (
      <NavMainCollapsible
        isActive={isActive}
        item={item}
        matchesPath={matchesPath}
      />
    )
  }

  return (
    <SidebarMenuItem data-tour={item.tourId}>
      <NavMainLink
        isActive={matchesPath(item.url)}
        icon={item.icon}
        title={item.title}
        url={item.url}
        count={item.count}
      />
    </SidebarMenuItem>
  )
}

function NavMainCollapsible({
  item,
  isActive,
  matchesPath,
}: {
  item: NavMainItem
  isActive: boolean
  matchesPath: (targetUrl: string) => boolean
}) {
  // One active child per group: the deepest match. "Todos os clientes"
  // (/clients) is a prefix of "Grupos" (/clients/groups), so on a group page
  // only "Grupos" lights up.
  const activeSubUrl = (item.items ?? [])
    .map((sub) => sub.url)
    .filter((url) => matchesPath(url))
    .reduce<string | undefined>(
      (deepest, url) =>
        deepest === undefined || url.length > deepest.length ? url : deepest,
      undefined,
    )
  // Open by default when the active route lives inside this group; the user can
  // still toggle it freely afterwards (Base UI tracks the state uncontrolled).
  // The parent row never takes the active fill — the child does — but its icon
  // turns brand-coloured so a collapsed group still shows where you are.
  return (
    <Collapsible
      className="group/collapsible"
      defaultOpen={isActive}
      render={<SidebarMenuItem data-tour={item.tourId} />}
    >
      <CollapsibleTrigger
        render={
          <SidebarMenuButton
            tooltip={
              item.count ? `${item.title} · ${item.count.label}` : item.title
            }
            className={cn(
              'relative [&>svg]:text-sidebar-foreground/80',
              isActive && '[&>svg:first-child]:text-primary',
            )}
          />
        }
      >
        {item.icon}
        <span className="min-w-0 flex-1 truncate">{item.title}</span>
        {item.count ? <NavItemCount count={item.count} inGroupTrigger /> : null}
        <HugeiconsIcon
          icon={ArrowRight01Icon}
          aria-hidden
          className="size-3.5! shrink-0 text-sidebar-foreground/80! transition-transform duration-200 group-data-open/collapsible:rotate-90 motion-reduce:transition-none"
        />
      </CollapsibleTrigger>
      <CollapsibleContent>
        <SidebarMenuSub className="gap-0.5">
          {item.items?.map((subItem) => (
            <SidebarMenuSubItem key={subItem.title}>
              <NavMainSubLink
                icon={subItem.icon}
                isActive={subItem.url === activeSubUrl}
                title={subItem.title}
                url={subItem.url}
                count={subItem.count}
              />
            </SidebarMenuSubItem>
          ))}
        </SidebarMenuSub>
      </CollapsibleContent>
    </Collapsible>
  )
}
