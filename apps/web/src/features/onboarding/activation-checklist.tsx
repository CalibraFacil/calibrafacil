import { plural, t } from '@lingui/core/macro'
import { useState } from 'react'
import { Link } from '@tanstack/react-router'
import {
  ChevronDownIcon,
  ChevronRightIcon,
  CircleCheckIcon,
  CompassIcon,
  LockIcon,
  XIcon,
} from 'lucide-react'

import { Panel } from '@calibra-facil/ui/instrument-panel'
import { Button } from '@calibra-facil/ui/button'
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from '@calibra-facil/ui/collapsible'
import { Progress } from '@calibra-facil/ui/progress'
import { STATUS_TONE } from '@calibra-facil/ui/status-tone'
import { cn } from '@calibra-facil/ui/utils'

import { startInterfaceTour } from './interface-tour'
import { useActivationChecklist } from './queries'
import { buildActivationChecklistView, type ActivationStepView } from './steps'
import { useChecklistCountry } from './checklist-country'

function dismissalKey(organizationId: string) {
  return `calibra:onboarding-dismissed:${organizationId}`
}

function readDismissed(organizationId: string): boolean {
  if (typeof window === 'undefined') return false
  try {
    return window.localStorage.getItem(dismissalKey(organizationId)) === 'true'
  } catch {
    return false
  }
}

export function ActivationChecklist({
  organizationId,
}: {
  organizationId: string
}) {
  const [dismissed, setDismissed] = useState(() =>
    readDismissed(organizationId),
  )
  const { data, isPending } = useActivationChecklist({ enabled: !dismissed })
  const checklistCountry = useChecklistCountry()

  if (dismissed || isPending || !data) return null

  const view = buildActivationChecklistView(data, checklistCountry)
  if (view.complete) return null

  function dismiss() {
    setDismissed(true)
    try {
      window.localStorage.setItem(dismissalKey(organizationId), 'true')
    } catch {}
  }

  const remainingCount = view.totalCount - view.completedCount
  const completedCount = view.completedCount
  const totalCount = view.totalCount

  return (
    <Panel className="p-4 sm:p-5" data-tour="activation-checklist">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-balance text-sm font-semibold">
            {t`O que falta para emitir a primeira calibração`}
          </h2>
          <div className="mt-2 flex items-center gap-3">
            <Progress
              className="w-32 sm:w-40"
              value={(view.completedCount / view.totalCount) * 100}
              aria-label={t`${completedCount} de ${totalCount} etapas concluídas`}
            />
            <p className="shrink-0 text-xs tabular-nums text-muted-foreground">
              {t`${completedCount} de ${totalCount} etapas`}
            </p>
          </div>
        </div>
        <div className="-me-2 -mt-1 flex shrink-0 items-center gap-1">
          <Button
            variant="ghost"
            size="sm"
            onClick={startInterfaceTour}
            className="text-muted-foreground max-sm:hidden"
          >
            <CompassIcon />
            {t`Conhecer o sistema`}
          </Button>
          <Button
            variant="ghost"
            size="icon-sm"
            onClick={dismiss}
            aria-label={t`Ocultar`}
            className="text-muted-foreground"
          >
            <XIcon />
          </Button>
        </div>
      </div>

      <ul
        aria-label={plural(remainingCount, {
          0: '0 etapas pendentes',
          one: '# etapa pendente',
          other: '# etapas pendentes',
        })}
        className={cn(
          'mt-4 grid gap-2',
          view.remaining.length > 1 && 'md:grid-cols-2',
        )}
      >
        {view.remaining.map((step) => (
          <OpenStep key={step.id} step={step} />
        ))}
      </ul>

      {view.completed.length > 0 ? (
        <Collapsible className="mt-3">
          <CollapsibleTrigger className="group inline-flex items-center gap-1.5 rounded-md text-xs font-medium text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring">
            <CircleCheckIcon
              aria-hidden="true"
              className={cn('size-3.5', STATUS_TONE.ok.icon)}
            />
            {plural(view.completed.length, {
              0: '0 concluídas',
              one: '# concluída',
              other: '# concluídas',
            })}
            <ChevronDownIcon
              aria-hidden="true"
              className="size-3.5 transition-transform group-data-panel-open:rotate-180 motion-reduce:transition-none"
            />
          </CollapsibleTrigger>
          <CollapsibleContent>
            <ul className="mt-2.5 grid gap-1.5 sm:flex sm:flex-wrap sm:gap-x-6">
              {view.completed.map((step) => (
                <DoneStep key={step.id} step={step} />
              ))}
            </ul>
          </CollapsibleContent>
        </Collapsible>
      ) : null}
    </Panel>
  )
}

const OPEN_STEP_CLASS =
  'flex h-full min-h-11 items-start gap-3 rounded-lg border px-3 py-2.5'

function OpenStep({ step }: { step: ActivationStepView }) {
  const blockedBy = step.blockedBy.join(', ')
  const marker = (
    <span className="mt-0.5 flex size-4 shrink-0 items-center justify-center">
      {step.locked ? (
        <LockIcon className="size-4 text-muted-foreground/70" />
      ) : (
        <span
          aria-hidden="true"
          className="size-3.5 rounded-full border-[1.5px] border-dashed border-muted-foreground/60"
        />
      )}
    </span>
  )

  const body = (
    <span className="min-w-0 flex-1">
      <span className="block text-sm font-medium leading-snug">
        {step.label}
      </span>
      <span
        className={cn(
          'mt-0.5 block text-xs leading-relaxed',
          step.locked ? 'text-muted-foreground/80' : 'text-muted-foreground',
        )}
      >
        {step.locked ? t`Antes disso: ${blockedBy}.` : step.help}
      </span>
    </span>
  )

  if (step.locked) {
    return (
      <li className={cn(OPEN_STEP_CLASS, 'border-dashed bg-transparent')}>
        {marker}
        {body}
      </li>
    )
  }

  return (
    <li>
      <Link
        to={step.to}
        search={{ onboarding: step.id }}
        className={cn(
          OPEN_STEP_CLASS,
          'group bg-background outline-none transition-colors hover:bg-accent/50',
          'focus-visible:ring-2 focus-visible:ring-ring',
        )}
      >
        {marker}
        {body}
        <ChevronRightIcon className="mt-0.5 size-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5 motion-reduce:transition-none" />
      </Link>
    </li>
  )
}

function DoneStep({ step }: { step: ActivationStepView }) {
  return (
    <li className="flex items-start gap-2">
      <CircleCheckIcon
        aria-hidden="true"
        className={cn('mt-px size-4 shrink-0', STATUS_TONE.ok.icon)}
      />
      <span className="min-w-0 text-sm leading-snug text-muted-foreground">
        {step.label}
      </span>
    </li>
  )
}
