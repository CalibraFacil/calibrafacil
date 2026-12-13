import { i18n, type MessageDescriptor } from '@lingui/core'
import { msg, t } from '@lingui/core/macro'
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

/** The words of a keyword message ("criar nova nc"). */
function words(text: string): string[] {
  return text.split(' ')
}

function icon(Icon: LucideIcon) {
  return <Icon aria-hidden="true" />
}

type CreateCommand = {
  id: string
  label: MessageDescriptor
  /** Space-separated words that find it, in the active language. */
  keywords: MessageDescriptor
  icon: LucideIcon
  to: DashboardRouteId
  needs: PermissionCheck
}

const CREATE_COMMANDS: readonly CreateCommand[] = [
  {
    id: 'create-job',
    label: msg`Nova calibração`,
    keywords: msg`criar avulsa job`,
    icon: CalibrationIcon,
    to: '/dashboard/jobs/new',
    needs: { calibration: ['create'] },
  },
  {
    id: 'create-service-order',
    label: msg`Nova ordem de serviço`,
    keywords: msg`criar os balcão entrada`,
    icon: ServiceOrderIcon,
    to: '/dashboard/service-orders/new',
    needs: { service_order: ['create'] },
  },
  {
    id: 'create-asset',
    label: msg`Registrar instrumento`,
    keywords: msg`criar novo entrada cadastrar`,
    icon: MeasuringInstrumentIcon,
    to: '/dashboard/assets/new',
    needs: { equipment: ['create'] },
  },
  {
    id: 'create-nc',
    label: msg`Registrar não conformidade`,
    keywords: msg`criar nova nc`,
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
      label: i18n._(create.label),
      icon: icon(create.icon),
      keywords: words(i18n._(create.keywords)),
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
        keywords: words(t`ir abrir módulo`),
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
        keywords: words(t`ir abrir`),
        featured: false,
        run: go(navViewHref(view)),
      })
    }
  }

  if (isLabManager && !offline) {
    commands.push({
      id: 'go-environment',
      section: 'go',
      label: t`Condições ambientais`,
      hint: t`Configurações`,
      icon: icon(EnvironmentalConditionsIcon),
      keywords: words(t`configurar ambiente temperatura umidade`),
      featured: false,
      run: go('/dashboard/settings/environment'),
    })
  }

  commands.push({
    id: 'switch-organization',
    section: 'account',
    label: t`Trocar de laboratório`,
    icon: icon(Building2Icon),
    keywords: words(t`organização unidade alternar`),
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
    label: t`Sair`,
    icon: icon(LogOutIcon),
    keywords: words(t`encerrar logout desconectar`),
    featured: true,
    run: () => {
      void (async () => {
        try {
          const result = await signOut()
          if (result.error) throw new Error(result.error.message)
          toast.success(t`Sessão encerrada`, {
            description: t`Você foi desconectado com sucesso.`,
          })
          void router.navigate({ to: '/sign-in' })
        } catch {
          toast.error(t`Erro ao sair`, {
            description: t`Não foi possível encerrar a sessão.`,
          })
        }
      })()
    },
  })

  return commands
}
