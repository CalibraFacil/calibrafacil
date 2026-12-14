import { t } from '@lingui/core/macro'
import type { ReactNode } from 'react'

import { TooltipLabel } from '@calibra-facil/ui/shortcuts'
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
import { moduleShortcutId } from './shortcuts'

const TOUR_TARGETS: Partial<Record<DashboardModuleId, string>> = {
  operation: 'nav-jobs',
  registers: 'nav-customers',
  laboratory: 'nav-methods',
  quality: 'nav-quality',
}

export type RailModule = NavModule & {
  href: string
  attention: boolean
  unavailable: boolean
}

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
  const hint = module.unavailable ? t`${label}: disponível online` : label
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
        <TooltipLabel
          label={hint}
          shortcutId={
            module.unavailable ? undefined : moduleShortcutId(module.id)
          }
        />
      </TooltipPopup>
    </Tooltip>
  )
}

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
  tools?: ReactNode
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
