import type { ReactNode } from 'react'
import { t } from '@lingui/core/macro'

import {
  Popover,
  PopoverPopup,
  PopoverTrigger,
} from '@calibra-facil/ui/popover'
import { STATUS_TONE } from '@calibra-facil/ui/status-tone'
import { cn } from '@calibra-facil/ui/utils'

import { ExecuteSectionAs } from '../components/execute-section'

export type BenchPillId =
  | 'standards'
  | 'date'
  | 'environment'
  | 'location'
  | 'deviations'

export type BenchPillState = 'done' | 'missing' | 'warning' | 'optional'

export type BenchPill = {
  id: BenchPillId
  elementId: string
  icon: ReactNode
  label: ReactNode
  state: BenchPillState
  content: ReactNode
}

const STATE_CLASS: Record<BenchPillState, string> = {
  done: 'border-border text-foreground',
  missing: cn('border-dashed border-destructive/48', STATUS_TONE.critical.text),
  warning: cn('border-warning/48', STATUS_TONE.warning.text),
  optional: 'border-dashed border-border text-muted-foreground',
}

const STATE_SPOKEN: Record<BenchPillState, () => string> = {
  done: () => t`preenchido`,
  missing: () => t`falta`,
  warning: () => t`com alerta`,
  optional: () => t`opcional`,
}

export function BenchSetupPills({
  pills,
  openId,
  onOpenChange,
}: {
  pills: ReadonlyArray<BenchPill>
  openId: BenchPillId | null
  onOpenChange: (id: BenchPillId | null) => void
}) {
  return (
    <ul
      aria-label={t`Preparação da calibração`}
      className="flex min-w-0 flex-wrap gap-2"
      data-slot="bench-setup-pills"
    >
      {pills.map((pill) => (
        <li key={pill.id} className="min-w-0 max-w-full">
          <Popover
            open={openId === pill.id}
            onOpenChange={(open) => onOpenChange(open ? pill.id : null)}
          >
            <PopoverTrigger
              className={cn(
                'inline-flex h-8 min-w-0 max-w-full items-center gap-1.5 rounded-full border bg-background px-3 text-sm outline-none transition-colors hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring data-popup-open:bg-accent [&_svg]:size-4 [&_svg]:shrink-0',
                STATE_CLASS[pill.state],
              )}
              data-state={pill.state}
              data-slot="bench-setup-pill"
            >
              <span aria-hidden className="flex">
                {pill.icon}
              </span>
              <span className="truncate">{pill.label}</span>
              <span className="sr-only">, {STATE_SPOKEN[pill.state]()}</span>
            </PopoverTrigger>
            <PopoverPopup
              align="start"
              side="bottom"
              className="w-[min(34rem,calc(100vw-2rem))] p-0"
            >
              <div
                id={pill.elementId}
                tabIndex={-1}
                className="max-h-[min(70vh,40rem)] overflow-y-auto p-4 outline-none"
              >
                <ExecuteSectionAs presentation="bare">
                  {pill.content}
                </ExecuteSectionAs>
              </div>
            </PopoverPopup>
          </Popover>
        </li>
      ))}
    </ul>
  )
}
