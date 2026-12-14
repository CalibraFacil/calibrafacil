import { i18n, type MessageDescriptor } from '@lingui/core'
import { msg, t } from '@lingui/core/macro'
import { useRouter } from '@tanstack/react-router'
import {
  BellIcon,
  Building2Icon,
  KeyboardIcon,
  LanguagesIcon,
  LogOutIcon,
  SunMoonIcon,
  type LucideIcon,
} from 'lucide-react'
import {
  CalibrationIcon,
  CalibrationRequestIcon,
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
  settingsNavGroupsFor,
  type NavAccess,
} from '@/app/router/route-meta'
import { navIcons } from '@/app/shell/icons'
import { isNavViewAvailableOffline } from '@/app/shell/offline-views'
import type { DashboardRouteId } from '@/app/router/route-registry'
import { useCurrentRole, useIsLabManager } from '@/hooks/use-current-role'
import { useFinanceModuleAvailable } from '@/hooks/use-finance-access'
import { useLabCountry } from '@/hooks/use-lab-country'
import { useDesktopCloudOnlyUnavailable } from '@/runtime/sync-status'
import { moduleShortcutId, SHELL_SHORTCUT } from '@/app/shell/shortcuts'
import { INBOX_PATH } from '@/features/notifications/inbox-path'
import {
  useOptionalCreateDialogs,
  type CreateDialogKind,
} from '@/features/create-flows/create-dialogs'
import {
  SETTINGS_PAGES,
  settingsPageDescription,
  type SettingsKeyword,
} from '@/features/settings/registry'

import type { PaletteCommand } from './commands'
import { useCommandPalette } from './command-context'
import { PALETTE_PAGE } from './palette-pages'
import { useRecordScope } from './use-record-scope'

function words(text: string): string[] {
  return text.split(' ')
}

function icon(Icon: LucideIcon) {
  return <Icon aria-hidden="true" />
}

function keywordWords(keywords: ReadonlyArray<SettingsKeyword>): string[] {
  return keywords.flatMap((keyword) =>
    words(typeof keyword === 'string' ? keyword : i18n._(keyword)),
  )
}

type CreateCommand = {
  id: string
  label: MessageDescriptor
  keywords: MessageDescriptor
  icon: LucideIcon
  to: DashboardRouteId
  needs: PermissionCheck
  dialog?: CreateDialogKind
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
    dialog: 'service-order',
  },
  {
    id: 'create-request',
    label: msg`Registrar solicitação`,
    keywords: msg`pedido telefone e-mail cliente calibração`,
    icon: CalibrationRequestIcon,
    to: '/dashboard/requests',
    needs: { request: ['create'] },
    dialog: 'request',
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

export function usePaletteCommands(): PaletteCommand[] {
  const router = useRouter()
  const { contextActions, setPages, setSearchValue, setShortcutsOpen } =
    useCommandPalette()
  const recordScope = useRecordScope()
  const createDialogs = useOptionalCreateDialogs()
  const role = useCurrentRole()
  const isLabManager = useIsLabManager()
  const financeAvailable = useFinanceModuleAvailable()
  const offline = useDesktopCloudOnlyUnavailable()
  const { hiddenModules } = useLabCountry()

  const access: NavAccess = {
    audience: navAudienceFor(role, isLabManager),
    canAccessFinance: isLabManager && financeAvailable,
  }
  const can = (permission: PermissionCheck) =>
    checkRolePermission(role, permission)
  const go = (href: string) => () => void router.navigate({ href })

  const openDialog = (kind: CreateDialogKind) => () => {
    createDialogs?.openCreate(kind)
  }

  const openPage = (page: string) => () => {
    setSearchValue('')
    setPages((previous) => [...previous, page])
  }

  const commands: PaletteCommand[] = [...(recordScope?.commands ?? [])]
  commands.push(
    ...contextActions.map(
      (action): PaletteCommand => ({
        id: `context-${action.id}`,
        section: 'context',
        label: action.label,
        icon: action.icon,
        keywords: action.keywords ?? [],
        featured: true,
        run: action.onSelect,
      }),
    ),
  )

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
      run:
        create.dialog && createDialogs
          ? openDialog(create.dialog)
          : go(create.to),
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
        shortcutId: moduleShortcutId(module.id),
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

  if (!offline) {
    commands.push({
      id: 'go-inbox',
      section: 'go',
      label: t`Caixa de entrada`,
      hint: t`Notificações`,
      icon: icon(BellIcon),
      keywords: words(t`notificações avisos ir abrir`),
      featured: false,
      shortcutId: SHELL_SHORTCUT.inbox,
      run: go(INBOX_PATH),
    })
  }

  if (!offline) {
    const settingsHint = t`Configurações`
    for (const group of settingsNavGroupsFor(isLabManager, hiddenModules)) {
      for (const page of group.items) {
        const definition = SETTINGS_PAGES[page.to]
        commands.push({
          id: `settings:${page.to}`,
          section: 'go',
          label: page.label,
          hint: settingsHint,
          icon: icon(definition.icon),
          keywords: [
            ...words(t`configurar configurações`),
            ...words(
              i18n._(settingsPageDescription(definition, hiddenModules)),
            ),
            ...keywordWords(definition.keywords),
          ],
          featured: false,
          run: go(page.to),
        })
        for (const setting of definition.settings) {
          commands.push({
            id: `settings:${page.to}#${setting.anchor}`,
            section: 'go',
            label: i18n._(setting.label),
            hint: page.label,
            icon: icon(definition.icon),
            keywords: [
              ...words(settingsHint),
              ...words(page.label),
              ...keywordWords(setting.keywords ?? []),
            ],
            featured: false,
            run: go(`${page.to}#${setting.anchor}`),
          })
        }
      }
    }
  }

  commands.push(
    {
      id: 'preferences-theme',
      section: 'preferences',
      label: t`Mudar o tema…`,
      icon: icon(SunMoonIcon),
      keywords: words(t`tema claro escuro aparência cores`),
      featured: false,
      keepOpen: true,
      run: openPage(PALETTE_PAGE.theme),
    },
    {
      id: 'preferences-language',
      section: 'preferences',
      label: t`Mudar o idioma…`,
      icon: icon(LanguagesIcon),
      keywords: words(t`idioma língua language langue idioma`),
      featured: false,
      keepOpen: true,
      run: openPage(PALETTE_PAGE.language),
    },
    {
      id: 'preferences-shortcuts',
      section: 'preferences',
      label: t`Atalhos de teclado`,
      icon: icon(KeyboardIcon),
      keywords: words(t`teclas teclado ajuda atalhos`),
      featured: false,
      shortcutId: SHELL_SHORTCUT.help,
      run: () => setShortcutsOpen(true),
    },
  )

  commands.push({
    id: 'switch-organization',
    section: 'account',
    label: t`Trocar de laboratório`,
    icon: icon(Building2Icon),
    keywords: words(t`organização unidade alternar`),
    featured: true,
    keepOpen: true,
    run: openPage(PALETTE_PAGE.organizations),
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
