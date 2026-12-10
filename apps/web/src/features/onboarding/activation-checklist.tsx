import { useState } from 'react'
import { Link } from '@tanstack/react-router'
import { HugeiconsIcon } from '@hugeicons/react'
import {
  ArrowDown01Icon,
  ArrowRight01Icon,
  Cancel01Icon,
  CheckmarkCircle02Icon,
  Compass01Icon,
  LockIcon,
} from '@hugeicons/core-free-icons'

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

/**
 * What is left before this laboratory can issue its first certificate.
 *
 * Lives at the top of the dashboard rather than gating it. A lab must be able
 * to explore, and a technical manager who already knows what a padrão de
 * referência is should be able to ignore this entirely and go straight to the
 * module. Nothing here blocks a route.
 *
 * The open steps carry the weight — a row each, with the destination and a
 * one-line reason — and the finished ones fold into a "N concluídas"
 * disclosure. A laboratory five steps in should read the one thing it still
 * owes, not five sentences about work it already did.
 *
 * It disappears on its own once the first certificate is issued. Until then it
 * can be dismissed per user, because one person collapsing it should not hide
 * it from a colleague who is still working through the same list.
 */

function dismissalKey(organizationId: string) {
  return `calibra:onboarding-dismissed:${organizationId}`
}

function readDismissed(organizationId: string): boolean {
  if (typeof window === 'undefined') return false
  try {
    return window.localStorage.getItem(dismissalKey(organizationId)) === 'true'
  } catch {
    // Private mode or a blocked store: showing the checklist is the safe side.
    return false
  }
}

export function ActivationChecklist({
  organizationId,
}: {
  organizationId: string
}) {
  // Read once at mount through the initialiser rather than an effect.
  const [dismissed, setDismissed] = useState(() =>
    readDismissed(organizationId),
  )
  const { data, isPending } = useActivationChecklist({ enabled: !dismissed })

  if (dismissed || isPending || !data) return null

  const view = buildActivationChecklistView(data)
  if (view.complete) return null

  function dismiss() {
    setDismissed(true)
    try {
      window.localStorage.setItem(dismissalKey(organizationId), 'true')
    } catch {
      // Losing the preference only means it shows again. Not worth reporting.
    }
  }

  const remainingCount = view.totalCount - view.completedCount

  return (
    <Panel className="p-4 sm:p-5" data-tour="activation-checklist">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-balance text-sm font-semibold">
            O que falta para emitir a primeira calibração
          </h2>
          <div className="mt-2 flex items-center gap-3">
            <Progress
              className="w-32 sm:w-40"
              value={(view.completedCount / view.totalCount) * 100}
              aria-label={`${view.completedCount} de ${view.totalCount} etapas concluídas`}
            />
            <p className="shrink-0 text-xs tabular-nums text-muted-foreground">
              {view.completedCount} de {view.totalCount} etapas
            </p>
          </div>
        </div>
        {/* Negative margins pull the ghost padding out to the panel edge. */}
        <div className="-me-2 -mt-1 flex shrink-0 items-center gap-1">
          {/* The tour points at the sidebar, which a phone keeps closed:
              offered where it has something to show. */}
          <Button
            variant="ghost"
            size="sm"
            onClick={startInterfaceTour}
            className="text-muted-foreground max-sm:hidden"
          >
            <HugeiconsIcon icon={Compass01Icon} />
            Conhecer o sistema
          </Button>
          <Button
            variant="ghost"
            size="icon-sm"
            onClick={dismiss}
            aria-label="Ocultar"
            className="text-muted-foreground"
          >
            <HugeiconsIcon icon={Cancel01Icon} />
          </Button>
        </div>
      </div>

      <ul
        aria-label={`${remainingCount} ${remainingCount === 1 ? 'etapa pendente' : 'etapas pendentes'}`}
        className={cn(
          'mt-4 grid gap-2',
          // A laboratory on day one has all six open; stacking those full
          // width leaves a column of near-empty rows on a desktop.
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
            <HugeiconsIcon
              icon={CheckmarkCircle02Icon}
              aria-hidden="true"
              className={cn('size-3.5', STATUS_TONE.ok.icon)}
            />
            {view.completed.length}{' '}
            {view.completed.length === 1 ? 'concluída' : 'concluídas'}
            <HugeiconsIcon
              icon={ArrowDown01Icon}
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

/** Inset surface shared by the open steps, tactile only when it is a link. */
const OPEN_STEP_CLASS =
  'flex h-full min-h-11 items-start gap-3 rounded-lg border px-3 py-2.5'

function OpenStep({ step }: { step: ActivationStepView }) {
  const marker = (
    <span className="mt-0.5 flex size-4 shrink-0 items-center justify-center">
      {step.locked ? (
        <HugeiconsIcon
          icon={LockIcon}
          className="size-4 text-muted-foreground/70"
        />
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
        {step.locked ? `Antes disso: ${step.blockedBy.join(', ')}.` : step.help}
      </span>
    </span>
  )

  // A blocked step is not a failure and is not a dead link: it states what
  // comes first and sits back until that is done.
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
        {/* Always drawn, never hover-only: on a phone there is no hover, and
            this is the one affordance that says the row opens a screen. */}
        <HugeiconsIcon
          icon={ArrowRight01Icon}
          className="mt-0.5 size-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5 motion-reduce:transition-none"
        />
      </Link>
    </li>
  )
}

function DoneStep({ step }: { step: ActivationStepView }) {
  return (
    <li className="flex items-start gap-2">
      <HugeiconsIcon
        icon={CheckmarkCircle02Icon}
        aria-hidden="true"
        className={cn('mt-px size-4 shrink-0', STATUS_TONE.ok.icon)}
      />
      <span className="min-w-0 text-sm leading-snug text-muted-foreground">
        {step.label}
      </span>
    </li>
  )
}
