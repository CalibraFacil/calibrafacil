import { t } from '@lingui/core/macro'
import type { ShortcutDefinition } from '@calibra-facil/ui/shortcuts'

import type { DashboardModuleId } from '@/app/router/route-meta'
import { INBOX_SHORTCUT_ID } from '@/features/notifications/inbox-path'

export const SHELL_SHORTCUT = {
  search: 'shell.search',
  create: 'shell.create',
  filter: 'shell.filter',
  togglePanel: 'shell.toggle-panel',
  help: 'shell.help',
  inbox: INBOX_SHORTCUT_ID,
  close: 'shell.close',
  createSubmit: 'shell.create-submit',
} as const

export function moduleShortcutId(module: DashboardModuleId): string {
  return `shell.go.${module}`
}

const INBOX_CHORD = 'i'

function shellGroupLabels() {
  return { general: t`Geral`, goTo: t`Ir para` }
}

export type ShellShortcutHandlers = {
  onModule: (module: DashboardModuleId) => boolean | void
  onTogglePanel: () => boolean | void
  onCreate: () => boolean | void
  onFocusFilter: () => boolean | void
  onHelp: () => boolean | void
  onInbox: () => boolean | void
}

export function shellShortcuts(
  modules: ReadonlyArray<{
    id: DashboardModuleId
    label: string
    chord: string
  }>,
  handlers: ShellShortcutHandlers,
): ShortcutDefinition[] {
  const { general, goTo } = shellGroupLabels()
  return [
    {
      id: SHELL_SHORTCUT.create,
      binding: { keys: ['c'] },
      label: t`Criar (menu Novo)`,
      group: general,
      order: 2,
      run: () => handlers.onCreate(),
    },
    filterShortcut(() => handlers.onFocusFilter()),
    {
      id: SHELL_SHORTCUT.togglePanel,
      binding: { keys: ['['] },
      label: t`Recolher ou abrir o painel de visões`,
      group: general,
      order: 4,
      run: () => handlers.onTogglePanel(),
    },
    {
      id: SHELL_SHORTCUT.help,
      binding: { keys: ['?'] },
      label: t`Mostrar os atalhos`,
      group: general,
      order: 5,
      run: () => handlers.onHelp(),
    },
    {
      id: SHELL_SHORTCUT.close,
      binding: { keys: ['Escape'] },
      label: t`Fechar`,
      group: general,
      order: 6,
    },
    {
      id: SHELL_SHORTCUT.inbox,
      binding: { keys: ['g', INBOX_CHORD] },
      label: t`Caixa de entrada`,
      group: goTo,
      order: 0,
      run: () => handlers.onInbox(),
    },
    ...modules.map(
      (module, index): ShortcutDefinition => ({
        id: moduleShortcutId(module.id),
        binding: { keys: ['g', module.chord] },
        label: module.label,
        group: goTo,
        order: index + 1,
        run: () => handlers.onModule(module.id),
      }),
    ),
  ]
}

export function searchShortcut(run: () => boolean | void): ShortcutDefinition {
  return {
    id: SHELL_SHORTCUT.search,
    binding: { keys: ['k'], mod: true },
    label: t`Buscar ou ir para…`,
    group: shellGroupLabels().general,
    order: 1,
    anywhere: true,
    run: () => run(),
  }
}

export function filterShortcut(run: () => boolean | void): ShortcutDefinition {
  return {
    id: SHELL_SHORTCUT.filter,
    binding: { keys: ['/'] },
    label: t`Filtrar a lista`,
    group: shellGroupLabels().general,
    order: 3,
    run: () => run(),
  }
}

export function createSubmitShortcut(
  run: (event: KeyboardEvent) => boolean | void,
): ShortcutDefinition {
  return {
    id: SHELL_SHORTCUT.createSubmit,
    binding: { keys: ['Enter'], mod: true },
    label: t`Criar (no formulário aberto)`,
    group: shellGroupLabels().general,
    order: 7,
    anywhere: true,
    run,
  }
}
