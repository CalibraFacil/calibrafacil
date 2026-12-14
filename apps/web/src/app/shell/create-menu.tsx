import { PlusIcon, type LucideIcon } from 'lucide-react'
import { i18n, type MessageDescriptor } from '@lingui/core'
import { msg, t } from '@lingui/core/macro'
import { useRouter } from '@tanstack/react-router'

import type { RoleName } from '@calibra-facil/auth/access'
import { checkRolePermission } from '@calibra-facil/auth/client'
import { Button } from '@calibra-facil/ui/button'
import { ShortcutHint } from '@calibra-facil/ui/shortcuts'
import {
  Menu,
  MenuGroup,
  MenuGroupLabel,
  MenuItem,
  MenuPopup,
  MenuTrigger,
} from '@calibra-facil/ui/menu'

import type { DashboardRouteId } from '@/app/router/route-registry'
import { isDesktopOfflineRoute } from '@/runtime/desktop-offline-routes'
import {
  useOptionalCreateDialogs,
  type CreateDialogKind,
} from '@/features/create-flows/create-dialogs'
import { navIcons } from './icons'
import { ShellTooltip } from './shell-tooltip'
import { SHELL_SHORTCUT } from './shortcuts'

type Permission = Parameters<typeof checkRolePermission>[1]

type CreateItem = {
  label: MessageDescriptor
  to: DashboardRouteId
  icon: LucideIcon
  permission: Permission
  dialog?: CreateDialogKind
}

const CREATE_ITEMS = [
  {
    label: msg`Ordem de serviço`,
    to: '/dashboard/service-orders/new',
    icon: navIcons.serviceOrders,
    permission: { service_order: ['create'] },
    dialog: 'service-order',
  },
  {
    label: msg`Solicitação recebida`,
    to: '/dashboard/requests',
    icon: navIcons.requests,
    permission: { request: ['create'] },
    dialog: 'request',
  },
  {
    label: msg`Calibração avulsa`,
    to: '/dashboard/jobs/new',
    icon: navIcons.jobs,
    permission: { calibration: ['create'] },
  },
  {
    label: msg`Cliente`,
    to: '/dashboard/clients/new',
    icon: navIcons.customers,
    permission: { client: ['create'] },
  },
  {
    label: msg`Instrumento`,
    to: '/dashboard/assets/new',
    icon: navIcons.assets,
    permission: { equipment: ['create'] },
  },
  {
    label: msg`Não conformidade`,
    to: '/dashboard/nc/new',
    icon: navIcons.nonconformity,
    permission: { non_conformance: ['create'] },
  },
  {
    label: msg`CAPA`,
    to: '/dashboard/capa/new',
    icon: navIcons.capa,
    permission: { capa: ['create'] },
  },
  {
    label: msg`Padrão`,
    to: '/dashboard/standards/new',
    icon: navIcons.standards,
    permission: { standard: ['create'] },
  },
  {
    label: msg`Método`,
    to: '/dashboard/methods/new',
    icon: navIcons.methods,
    permission: { template: ['create'] },
  },
] as const satisfies readonly CreateItem[]

function createItemsFor(role: RoleName) {
  return CREATE_ITEMS.filter((item) =>
    checkRolePermission(role, item.permission),
  )
}

export function CreateMenu({
  role,
  open,
  onOpenChange,
  offline,
  compact = false,
  singleKeyShortcuts = true,
}: {
  role: RoleName
  open: boolean
  onOpenChange: (open: boolean) => void
  offline: boolean
  compact?: boolean
  singleKeyShortcuts?: boolean
}) {
  const router = useRouter()
  const createDialogs = useOptionalCreateDialogs()
  const items = createItemsFor(role)
  if (items.length === 0) return null

  return (
    <Menu open={open} onOpenChange={onOpenChange}>
      <ShellTooltip
        label={t`Novo`}
        shortcutId={singleKeyShortcuts ? SHELL_SHORTCUT.create : undefined}
        side={compact ? 'right' : 'bottom'}
        render={
          <MenuTrigger
            render={
              <Button
                type="button"
                variant={compact ? 'ghost' : 'outline'}
                size="icon"
                aria-label={t`Novo`}
                aria-keyshortcuts={singleKeyShortcuts ? 'C' : undefined}
                className={compact ? 'text-sidebar-foreground' : undefined}
              />
            }
          >
            <PlusIcon aria-hidden />
          </MenuTrigger>
        }
      />
      <MenuPopup
        className="min-w-56"
        align="start"
        side={compact ? 'right' : 'bottom'}
        sideOffset={6}
      >
        <MenuGroup>
          <MenuGroupLabel className="flex items-center justify-between">
            {t`Novo`}
            {singleKeyShortcuts ? (
              <ShortcutHint id={SHELL_SHORTCUT.create} />
            ) : null}
          </MenuGroupLabel>
          {items.map((item) => {
            const unavailable = offline && !isDesktopOfflineRoute(item.to)
            return (
              <MenuItem
                key={item.to}
                disabled={unavailable}
                onClick={() => {
                  const dialog = 'dialog' in item ? item.dialog : undefined
                  if (dialog && createDialogs) createDialogs.openCreate(dialog)
                  else void router.navigate({ to: item.to })
                }}
              >
                <item.icon />
                {i18n._(item.label)}
                {unavailable ? (
                  <span className="ms-auto text-xs text-muted-foreground">
                    {t`Online`}
                  </span>
                ) : null}
              </MenuItem>
            )
          })}
        </MenuGroup>
      </MenuPopup>
    </Menu>
  )
}
