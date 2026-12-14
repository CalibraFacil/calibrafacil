import type { ComponentType, ReactNode } from 'react'
import { t } from '@lingui/core/macro'

import { PropertyPill } from '@calibra-facil/ui/property-pill'

import {
  Popover,
  PopoverPopup,
  PopoverTrigger,
} from '@calibra-facil/ui/popover'
import type { SignalTone } from '@calibra-facil/shared/status-vocabulary'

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
  icon: ComponentType<{ className?: string; 'aria-hidden'?: boolean }>
  label: ReactNode
  state: BenchPillState
  content: ReactNode
}

const STATE_TONE: Record<BenchPillState, SignalTone | undefined> = {
  done: undefined,
  missing: 'critical',
  warning: 'warning',
  optional: undefined,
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
              render={
                <PropertyPill
                  icon={pill.icon}
                  tone={STATE_TONE[pill.state]}
                  unset={pill.state === 'optional'}
                  className={
                    pill.state === 'missing'
                      ? 'border-destructive/48 border-dashed'
                      : pill.state === 'warning'
                        ? 'border-warning/48'
                        : undefined
                  }
                  data-state={pill.state}
                  data-slot="bench-setup-pill"
                />
              }
            >
              {pill.label}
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
