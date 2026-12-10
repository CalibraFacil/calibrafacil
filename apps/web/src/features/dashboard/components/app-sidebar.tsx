import { useIsLabManager } from '@/hooks/use-current-role'
import { useFinanceModuleAvailable } from '@/hooks/use-finance-access'
import {
  Analytics01Icon,
  ArrowUpRight01Icon,
  Book02Icon,
  BoxIcon,
  Building02Icon,
  ClipboardIcon,
  CreditCardIcon,
  File02Icon,
  Wallet03Icon,
  Home01Icon,
  RulerIcon,
  Settings05Icon,
  CatalogueIcon,
  UserGroupIcon,
  UserIcon,
} from '@hugeicons/core-free-icons'
import { HugeiconsIcon, type IconSvgElement } from '@hugeicons/react'
import {
  CalibrationIcon,
  CalibrationMethodIcon,
  CalibrationRequestIcon,
  ControlChartIcon,
  CorrectiveActionIcon,
  MeasuringInstrumentIcon,
  NonconformityIcon,
  OnSiteVisitIcon,
  ProficiencyTestIcon,
  QualityAssuranceIcon,
  ReferenceStandardIcon,
  ServiceOrderIcon,
} from '@calibra-facil/ui/metrology-icons'
import { Link } from '@tanstack/react-router'

import {
  dashboardNavSections,
  dashboardSecondaryNavItems,
  filterDashboardNavItems,
  type DashboardIconId,
  type DashboardNavItem,
} from '@/app/router/route-meta'
import { OrganizationSwitcher } from './organization-switcher'
import { NavMain, type NavMainItem } from './nav-main'
import { useNavCounts, type NavCount } from './nav-counts'

import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarRail,
} from '@calibra-facil/ui/sidebar'

// Generic concepts come from Hugeicons; the laboratory's own (the calibration
// flow, instruments, standards, the quality system) from the metrology set.
const dashboardIconMap = {
  analytics: Analytics01Icon,
  assets: MeasuringInstrumentIcon,
  building: Building02Icon,
  capa: CorrectiveActionIcon,
  clipboard: ClipboardIcon,
  controlChart: ControlChartIcon,
  creditCard: CreditCardIcon,
  customers: UserIcon,
  documentation: Book02Icon,
  file: File02Icon,
  home: Home01Icon,
  jobs: CalibrationIcon,
  materials: BoxIcon,
  methods: CalibrationMethodIcon,
  nonconformity: NonconformityIcon,
  personnel: UserGroupIcon,
  proficiency: ProficiencyTestIcon,
  quality: QualityAssuranceIcon,
  requests: CalibrationRequestIcon,
  ruler: RulerIcon,
  services: CatalogueIcon,
  serviceOrders: ServiceOrderIcon,
  settings: Settings05Icon,
  standards: ReferenceStandardIcon,
  visits: OnSiteVisitIcon,
  wallet: Wallet03Icon,
} satisfies Record<DashboardIconId, IconSvgElement>

type NavCounts = Partial<Record<DashboardIconId, NavCount>>

function toNavMainItems(
  items: DashboardNavItem[],
  counts: NavCounts,
): NavMainItem[] {
  return items.map((item) => ({
    title: item.title,
    url: item.url,
    // What the guided tour points at (features/onboarding/interface-tour.ts).
    tourId: `nav-${item.icon}`,
    icon: <HugeiconsIcon icon={dashboardIconMap[item.icon]} />,
    count: counts[item.icon],
    items: item.items?.map((subItem) => ({
      title: subItem.title,
      url: subItem.url,
      icon: <HugeiconsIcon icon={dashboardIconMap[subItem.icon]} />,
      count: counts[subItem.icon],
    })),
  }))
}

export function AppSidebar() {
  const canAccessAdminOrOwner = useIsLabManager()
  // Finance is a cloud-only module: listed whenever its calls can run.
  const financeAvailable = useFinanceModuleAvailable()
  const canAccessFinance = canAccessAdminOrOwner && financeAvailable
  const counts = useNavCounts()

  const navAccess = { canAccessFinance, canAccessAdminOrOwner }
  const sections = dashboardNavSections
    .map((section) => ({
      label: section.label,
      items: toNavMainItems(
        filterDashboardNavItems(section.items, navAccess),
        counts,
      ),
    }))
    .filter((section) => section.items.length > 0)
  const secondaryItems = toNavMainItems(
    filterDashboardNavItems(dashboardSecondaryNavItems, navAccess),
    counts,
  )

  return (
    <Sidebar variant="inset" collapsible="icon">
      <SidebarHeader className="pb-1">
        <OrganizationSwitcher />
      </SidebarHeader>
      <SidebarContent className="gap-0">
        {sections.map((section) => (
          <NavMain
            key={section.label ?? 'home'}
            items={section.items}
            label={section.label}
          />
        ))}
      </SidebarContent>
      <SidebarFooter className="pt-1">
        <SidebarMenu>
          {secondaryItems.map((item) => (
            <SidebarMenuItem key={item.title} data-tour={item.tourId}>
              <SidebarMenuButton
                tooltip={item.title}
                className="text-sidebar-foreground [&>svg]:text-sidebar-foreground/80"
                render={
                  item.url.startsWith('http') ? (
                    <a
                      href={item.url}
                      target="_blank"
                      rel="noopener noreferrer"
                    />
                  ) : item.url.startsWith('#') ? (
                    <a href={item.url} />
                  ) : (
                    <Link to={item.url} />
                  )
                }
              >
                {item.icon}
                <span className="min-w-0 flex-1 truncate">{item.title}</span>
                {item.url.startsWith('http') ? (
                  <>
                    <HugeiconsIcon
                      icon={ArrowUpRight01Icon}
                      aria-hidden
                      className="size-3.5! opacity-80 group-data-[collapsible=icon]:hidden"
                    />
                    <span className="sr-only">(abre em nova aba)</span>
                  </>
                ) : null}
              </SidebarMenuButton>
            </SidebarMenuItem>
          ))}
        </SidebarMenu>
      </SidebarFooter>

      <SidebarRail />
    </Sidebar>
  )
}
