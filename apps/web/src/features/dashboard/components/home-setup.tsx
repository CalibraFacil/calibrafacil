import { ChevronRightIcon, XIcon } from 'lucide-react'
import { t } from '@lingui/core/macro'
import { Button } from '@calibra-facil/ui/button'
import {
  Popover,
  PopoverPopup,
  PopoverTrigger,
} from '@calibra-facil/ui/popover'
import { Progress } from '@calibra-facil/ui/progress'

import { createLocalStore, useLocalStore } from '@/app/shell/local-store'
import { NavAnchor } from '@/app/shell/nav-anchor'
import { ActivationChecklist } from '@/features/onboarding/activation-checklist'
import { useActivationChecklist } from '@/features/onboarding/queries'
import { buildActivationChecklistView } from '@/features/onboarding/steps'

// The key `ActivationChecklist` keeps its "Ocultar" under (the raw string
// `true`, which is also its JSON): hiding the strip and hiding the full
// checklist are the same per-laboratory preference.
const setupDismissedStore = createLocalStore<boolean>({
  parse: (raw) => raw === true,
  fallback: false,
})

function dismissalKey(organizationId: string) {
  return `calibra:onboarding-dismissed:${organizationId}`
}

/**
 * "Configuração 5/6": what a laboratory still owes before its first
 * certificate, as a compact strip at the foot of the views panel (spec §2.4,
 * kill list §7.1 #1: out of the home's main column). The next step is one
 * link; "Ver etapas" opens the full checklist beside the panel. It hides with
 * "×" (per laboratory, in this browser; storage can be missing and the strip
 * then just shows again) and goes away on its own once the first certificate
 * is issued.
 */
export function SetupFootStrip({ organizationId }: { organizationId: string }) {
  const key = dismissalKey(organizationId)
  const dismissed = useLocalStore(setupDismissedStore, key)
  const { data } = useActivationChecklist({ enabled: !dismissed })

  if (dismissed || !data) return null
  const view = buildActivationChecklistView(data)
  if (view.complete) return null
  const next = view.remaining.find((step) => !step.locked)
  const completedCount = view.completedCount
  const totalCount = view.totalCount
  const progress = `${completedCount}/${totalCount}`

  return (
    <section
      aria-label={t`Configuração do laboratório`}
      data-tour="activation-checklist"
      className="flex flex-col gap-2 rounded-lg bg-sidebar-accent p-2.5"
    >
      <div className="flex items-center gap-2">
        <p className="min-w-0 flex-1 truncate text-xs font-medium">
          {t`Configuração`}{' '}
          <span className="text-muted-foreground tabular-nums">{progress}</span>
        </p>
        <Button
          variant="ghost"
          size="icon-xs"
          className="-my-1 -me-1 text-muted-foreground"
          aria-label={t`Ocultar configuração`}
          onClick={() => setupDismissedStore.set(key, true)}
        >
          <XIcon aria-hidden />
        </Button>
      </div>
      <Progress
        value={(view.completedCount / view.totalCount) * 100}
        aria-label={t`${completedCount} de ${totalCount} etapas para emitir a primeira calibração`}
      />
      {next ? (
        <NavAnchor
          href={next.href}
          className="group flex items-start gap-1 rounded-sm text-xs outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <span className="min-w-0 flex-1">
            <span className="text-muted-foreground">{t`Próximo:`} </span>
            <span className="font-medium group-hover:underline">
              {next.label}
            </span>
          </span>
          <ChevronRightIcon
            aria-hidden
            className="mt-px size-3.5 shrink-0 text-muted-foreground"
          />
        </NavAnchor>
      ) : null}
      <Popover>
        <PopoverTrigger
          render={
            <Button
              variant="link"
              size="xs"
              className="h-auto self-start p-0 text-xs text-muted-foreground sm:h-auto"
            />
          }
        >
          {t`Ver todas as etapas`}
        </PopoverTrigger>
        <PopoverPopup
          side="right"
          align="end"
          sideOffset={12}
          className="w-[min(28rem,calc(100vw-2rem))] p-0"
        >
          <ActivationChecklist organizationId={organizationId} />
        </PopoverPopup>
      </Popover>
    </section>
  )
}
