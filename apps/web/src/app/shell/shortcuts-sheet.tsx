import { t } from '@lingui/core/macro'
import { useId } from 'react'

import {
  Dialog,
  DialogDescription,
  DialogHeader,
  DialogPanel,
  DialogPopup,
  DialogTitle,
} from '@calibra-facil/ui/dialog'
import { Kbd, KbdGroup } from '@calibra-facil/ui/kbd'
import { Switch } from '@calibra-facil/ui/switch'

import type { ShortcutSheetGroup } from './shortcuts'

/**
 * The `?` sheet: every shortcut the shell answers to, and the switch that
 * turns the single-key ones off (WCAG 2.1.4). `?` itself is single-key, so
 * the sheet is also reachable from the account menu.
 */
export function ShortcutsSheet({
  open,
  onOpenChange,
  groups,
  singleKeyEnabled,
  onSingleKeyChange,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  groups: readonly ShortcutSheetGroup[]
  singleKeyEnabled: boolean
  onSingleKeyChange: (enabled: boolean) => void
}) {
  const switchId = useId()
  const hintId = useId()

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogPopup className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{t`Atalhos de teclado`}</DialogTitle>
          <DialogDescription>
            {t`Atalhos de uma tecla só navegam: nenhum aprova, libera, assina, cancela ou exclui.`}
          </DialogDescription>
        </DialogHeader>
        <DialogPanel className="grid gap-5">
          <div className="flex items-start justify-between gap-4 rounded-lg border p-3">
            <div className="grid gap-0.5">
              <label htmlFor={switchId} className="text-sm font-medium">
                {t`Atalhos de uma tecla`}
              </label>
              <p id={hintId} className="text-xs text-muted-foreground">
                {t`Desligue se usa entrada por voz ou digita sem querer. A busca (Ctrl K ou ⌘K) e os atalhos com modificador continuam ativos.`}
              </p>
            </div>
            <Switch
              id={switchId}
              aria-describedby={hintId}
              checked={singleKeyEnabled}
              onCheckedChange={(checked) => onSingleKeyChange(checked)}
            />
          </div>
          {groups.map((group) => (
            <section
              key={group.label}
              aria-label={group.label}
              className="grid gap-1.5"
            >
              <p className="text-xs font-medium text-muted-foreground">
                {group.label}
              </p>
              <dl className="grid gap-1">
                {group.items.map((item) => (
                  <div
                    key={item.label}
                    className="flex min-h-7 items-center justify-between gap-4 text-sm"
                  >
                    <dt>{item.label}</dt>
                    <dd>
                      <KbdGroup>
                        {item.keys.map((key) => (
                          <Kbd key={key}>{key}</Kbd>
                        ))}
                      </KbdGroup>
                    </dd>
                  </div>
                ))}
              </dl>
            </section>
          ))}
        </DialogPanel>
      </DialogPopup>
    </Dialog>
  )
}
