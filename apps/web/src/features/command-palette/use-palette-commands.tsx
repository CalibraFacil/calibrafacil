import { useRouter } from '@tanstack/react-router'
import { Building2Icon, LogOutIcon, type LucideIcon } from 'lucide-react'
import {
  CalibrationIcon,
  EnvironmentalConditionsIcon,
  MeasuringInstrumentIcon,
  NonconformityIcon,
  ServiceOrderIcon,
} from '@calibra-facil/ui/metrology-icons'
import { toast } from '@calibra-facil/ui/toast-facade'
import { signOut, checkRolePermission } from '@calibra-facil/auth/client'
import type { PermissionCheck } from '@calibra-facil/auth/access'

import {
  listNavModules,
  navAudienceFor,
  navViewHref,
  resolveNavModules,
  resolveNavViews,
  type NavAccess,
} from '@/app/router/route-meta'
import { navIcons } from '@/app/shell/icons'
import { isNavViewAvailableOffline } from '@/app/shell/offline-views'
import type { DashboardRouteId } from '@/app/router/route-registry'
import { useCurrentRole, useIsLabManager } from '@/hooks/use-current-role'
import { useFinanceModuleAvailable } from '@/hooks/use-finance-access'
import { useDesktopCloudOnlyUnavailable } from '@/runtime/sync-status'

import type { PaletteCommand } from './commands'
import { useCommandPalette } from './command-context'

function icon(Icon: LucideIcon) {
  return <Icon aria-hidden="true" />
}

type CreateCommand = {
  id: string
  label: string
  keywords: readonly string[]
  icon: LucideIcon
  to: DashboardRouteId
  needs: PermissionCheck
}

const CREATE_COMMANDS: readonly CreateCommand[] = [
  {
    id: 'create-job',
    label: 'Nova calibração',
    keywords: ['criar', 'avulsa', 'job'],
    icon: CalibrationIcon,
    to: '/dashboard/jobs/new',
    needs: { calibration: ['create'] },
  },
  {
    id: 'create-service-order',
    label: 'Nova ordem de serviço',
    keywords: ['criar', 'os', 'balcão', 'entrada'],
    icon: ServiceOrderIcon,
    to: '/dashboard/service-orders/new',
    needs: { service_order: ['create'] },
  },
  {
    id: 'create-asset',
    label: 'Registrar instrumento',
    keywords: ['criar', 'novo', 'entrada', 'cadastrar'],
    icon: MeasuringInstrumentIcon,
    to: '/dashboard/assets/new',
    needs: { equipment: ['create'] },
  },
  {
    id: 'create-nc',
    label: 'Registrar não conformidade',
    keywords: ['criar', 'nova', 'nc'],
    icon: NonconformityIcon,
    to: '/dashboard/nc/new',
    needs: { non_conformance: ['create'] },
  },
]

/**
 * Every command the palette can list for this user on this page: the page's
 * own actions, what they may create, where they may go (the rail's modules and
 * views, filtered by the same access as the rail) and the account. On a
 * disconnected desktop, what needs the cloud is left out. Running one only
 * navigates, or opens another palette page: a regulated action is never run
 * from here.
 */
export function usePaletteCommands(): PaletteCommand[] {
  const router = useRouter()
  const { contextActions, setPages, setSearchValue } = useCommandPalette()
  const role = useCurrentRole()
  const isLabManager = useIsLabManager()
  const financeAvailable = useFinanceModuleAvailable()
  const offline = useDesktopCloudOnlyUnavailable()

  const access: NavAccess = {
    audience: navAudienceFor(role, isLabManager),
    canAccessFinance: isLabManager && financeAvailable,
  }
  const can = (permission: PermissionCheck) =>
    checkRolePermission(role, permission)
  const go = (href: string) => () => void router.navigate({ href })

  const commands: PaletteCommand[] = contextActions.map((action) => ({
    id: `context-${action.id}`,
    section: 'context',
    label: action.label,
    icon: action.icon,
    keywords: action.keywords ?? [],
    featured: true,
    run: action.onSelect,
  }))

  for (const create of CREATE_COMMANDS) {
    if (!can(create.needs)) continue
    if (offline && !isNavViewAvailableOffline({ to: create.to, search: {} })) {
      continue
    }
    commands.push({
      id: create.id,
      section: 'create',
      label: create.label,
      icon: icon(create.icon),
      keywords: create.keywords,
      featured: true,
      run: go(create.to),
    })
  }

  const moduleLabels = new Map(
    listNavModules().map((module) => [module.id, module.label]),
  )
  for (const module of resolveNavModules(access)) {
    const views = resolveNavViews(module.id, access)
    const home = {
      to: module.home,
      search: {},
    }
    if (!offline || isNavViewAvailableOffline(home)) {
      commands.push({
        id: `go-${module.id}`,
        section: 'go',
        label: module.label,
        icon: icon(navIcons[module.icon]),
        keywords: ['ir', 'abrir', 'módulo'],
        featured: true,
        run: go(module.home),
      })
    }
    for (const view of views) {
      if (view.kind === 'home') continue
      if (offline && !isNavViewAvailableOffline(view)) continue
      commands.push({
        id: `go-${view.id}`,
        section: 'go',
        label: view.label,
        hint: moduleLabels.get(view.module),
        icon: icon(navIcons[view.icon]),
        keywords: ['ir', 'abrir'],
        featured: false,
        run: go(navViewHref(view)),
      })
    }
  }

  if (isLabManager && !offline) {
    commands.push({
      id: 'go-environment',
      section: 'go',
      label: 'Condições ambientais',
      hint: 'Configurações',
      icon: icon(EnvironmentalConditionsIcon),
      keywords: ['configurar', 'ambiente', 'temperatura', 'umidade'],
      featured: false,
      run: go('/dashboard/settings/environment'),
    })
  }

  commands.push({
    id: 'switch-organization',
    section: 'account',
    label: 'Trocar de laboratório',
    icon: icon(Building2Icon),
    keywords: ['organização', 'unidade', 'alternar'],
    featured: true,
    keepOpen: true,
    run: () => {
      setSearchValue('')
      setPages((previous) => [...previous, 'organizations'])
    },
  })
  commands.push({
    id: 'sign-out',
    section: 'account',
    label: 'Sair',
    icon: icon(LogOutIcon),
    keywords: ['encerrar', 'logout', 'desconectar'],
    featured: true,
    run: () => {
      void (async () => {
        try {
          const result = await signOut()
          if (result.error) throw new Error(result.error.message)
          toast.success('Sessão encerrada', {
            description: 'Você foi desconectado com sucesso.',
          })
          void router.navigate({ to: '/sign-in' })
        } catch {
          toast.error('Erro ao sair', {
            description: 'Não foi possível encerrar a sessão.',
          })
        }
      })()
    },
  })

  return commands
}
