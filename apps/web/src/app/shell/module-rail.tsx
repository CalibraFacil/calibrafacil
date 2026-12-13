import { t } from '@lingui/core/macro'
import type { ReactNode } from 'react'

import { STATUS_TONE } from '@calibra-facil/ui/status-tone'
import {
  Tooltip,
  TooltipPopup,
  TooltipTrigger,
} from '@calibra-facil/ui/tooltip'
import { cn } from '@calibra-facil/ui/utils'

import type { DashboardModuleId, NavModule } from '@/app/router/route-meta'
import { BrandMark } from '@/components/brand'
import { navIcons } from './icons'
import { NavAnchor } from './nav-anchor'

// What the guided tour points at (features/onboarding/interface-tour.ts).
const TOUR_TARGETS: Partial<Record<DashboardModuleId, string>> = {
  operation: 'nav-jobs',
  registers: 'nav-customers',
  laboratory: 'nav-methods',
  quality: 'nav-quality',
}

export type RailModule = NavModule & {
  /** Where the button goes (the module's home, or its first offline view). */
  href: string
  /** Something late or blocking waits here: a dot, never a number. */
  attention: boolean
  /** Nothing of the module works on a disconnected desktop. */
  unavailable: boolean
}

/**
 * The button's accessible name: its visible words first (WCAG 2.5.3, so
 * "clicar Config." works by voice), then the module's full name when the rail
 * shortens it, then whether something waits there.
 */
function railAccessibleName(
  module: Pick<RailModule, 'label' | 'railLabel' | 'attention'>,
): string {
  const { label, railLabel } = module
  const name = railLabel === label ? label : t`${railLabel} (${label})`
  return module.attention ? t`${name}, há pendências` : name
}

function RailButton({
  module,
  active,
  onSelect,
}: {
  module: RailModule
  active: boolean
  onSelect: (module: RailModule) => void
}) {
  const label = module.label
  const chord = module.chord.toUpperCase()
  const hint = module.unavailable
    ? t`${label}: disponível online`
    : t`${label} · G ${chord}`
  const Icon = navIcons[module.icon]

  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <NavAnchor
            href={module.href}
            onNavigate={() => onSelect(module)}
            aria-current={active ? 'page' : undefined}
            aria-disabled={module.unavailable || undefined}
            aria-label={railAccessibleName(module)}
            data-tour={TOUR_TARGETS[module.id]}
            data-module={module.id}
            className={cn(
              'relative flex w-12 flex-col items-center gap-0.5 rounded-lg px-0 pt-1.5 pb-1.5 text-[10px] leading-3 font-medium text-sidebar-foreground outline-none transition-colors',
              'hover:bg-sidebar-accent hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring',
              active &&
                'bg-sidebar-accent text-foreground before:absolute before:inset-y-2 before:-left-1 before:w-0.5 before:rounded-full before:bg-brand',
              module.unavailable && 'cursor-not-allowed opacity-64',
            )}
          />
        }
      >
        <Icon aria-hidden className="size-5" />
        <span className="-mx-1 text-center tracking-[-0.01em] text-balance">
          {module.railLabel}
        </span>
        {module.attention ? (
          <span
            aria-hidden
            className={cn(
              'absolute top-1 right-2.5 size-1.5 rounded-full ring-2 ring-sidebar',
              STATUS_TONE.critical.dot,
            )}
          />
        ) : null}
      </TooltipTrigger>
      <TooltipPopup side="right" sideOffset={8}>
        {hint}
      </TooltipPopup>
    </Tooltip>
  )
}

/**
 * The 56 px module rail (spec §2.1): icon with its word under it (never
 * icon-only), the active module marked by a brand bar, a dot where something
 * late or blocking waits. Configurações and the account sit at the foot.
 */
export function ModuleRail({
  modules,
  activeModule,
  onSelect,
  tools,
  footer,
  className,
}: {
  modules: readonly RailModule[]
  activeModule: DashboardModuleId
  onSelect: (module: RailModule) => void
  /** Search and create, while the views panel that holds them is hidden. */
  tools?: ReactNode
  /** Rendered above the account at the foot (notifications, account menu). */
  footer?: ReactNode
  className?: string
}) {
  const main = modules.filter((module) => !module.foot)
  const foot = modules.filter((module) => module.foot)

  return (
    <nav
      aria-label={t`Módulos`}
      className={cn(
        'flex w-14 shrink-0 flex-col items-center gap-0.5 border-e border-sidebar-border bg-sidebar py-2.5',
        className,
      )}
    >
      <div className="mb-2.5 grid size-8 place-items-center">
        <BrandMark alt="CalibraFácil" className="size-7" />
      </div>
      {tools ? (
        <div className="mb-2 flex flex-col items-center gap-1 border-b border-sidebar-border pb-2">
          {tools}
        </div>
      ) : null}
      {main.map((module) => (
        <RailButton
          key={module.id}
          module={module}
          active={module.id === activeModule}
          onSelect={onSelect}
        />
      ))}
      <div className="mt-auto flex flex-col items-center gap-1.5">
        {foot.map((module) => (
          <RailButton
            key={module.id}
            module={module}
            active={module.id === activeModule}
            onSelect={onSelect}
          />
        ))}
        {footer}
      </div>
    </nav>
  )
}
