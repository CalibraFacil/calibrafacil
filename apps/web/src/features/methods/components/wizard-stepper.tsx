import { i18n } from '@lingui/core'
import { msg, t } from '@lingui/core/macro'
import { Fragment } from 'react'

import { cn } from '@calibra-facil/ui/utils'

/**
 * A small numbered-circle stepper for the from-template wizard. Net-new — NOT the
 * status-bound LifecycleStepper (which tracks DRAFT→PUBLISHED), this tracks the
 * 1-Modelo / 2-Contexto / 3-Confirmação wizard step index.
 */
const FROM_TEMPLATE_STEPS = [
  {
    key: 'catalog',
    label: msg({ message: 'Modelo', context: 'method template' }),
  },
  { key: 'context', label: msg`Contexto` },
  { key: 'confirm', label: msg`Confirmação` },
] as const

export type FromTemplateStepKey = (typeof FROM_TEMPLATE_STEPS)[number]['key']

function backToStepLabel(step: string): string {
  return t`Voltar para ${step}`
}

export function WizardStepper({
  current,
  onStepSelect,
}: {
  current: FromTemplateStepKey
  /**
   * When provided, already-completed steps become clickable so the user can step
   * back (e.g. from Contexto/Confirmação back to Modelo to pick another template)
   * without leaving the wizard. Forward steps stay locked behind their gates.
   */
  onStepSelect?: (step: FromTemplateStepKey) => void
}) {
  const currentIndex = FROM_TEMPLATE_STEPS.findIndex(
    (step) => step.key === current,
  )

  return (
    <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
      {FROM_TEMPLATE_STEPS.map((step, index) => {
        const done = index < currentIndex
        const active = index === currentIndex
        const isLast = index === FROM_TEMPLATE_STEPS.length - 1
        const canGoBack = done && onStepSelect != null
        const label = i18n._(step.label)
        return (
          <Fragment key={step.key}>
            <button
              type="button"
              disabled={!canGoBack}
              aria-current={active ? 'step' : undefined}
              onClick={canGoBack ? () => onStepSelect(step.key) : undefined}
              aria-label={canGoBack ? backToStepLabel(label) : undefined}
              className={cn(
                'flex shrink-0 items-center gap-2 text-left',
                canGoBack
                  ? 'cursor-pointer rounded-md transition-opacity hover:opacity-80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40'
                  : 'cursor-default',
              )}
            >
              <span
                className={cn(
                  'flex size-5 items-center justify-center rounded-full text-[10px] font-semibold tabular-nums',
                  done || active
                    ? 'bg-primary text-primary-foreground'
                    : 'bg-muted text-muted-foreground ring-1 ring-inset ring-foreground/15',
                  active && 'ring-4 ring-primary/15',
                )}
              >
                {index + 1}
              </span>
              <span
                className={cn(
                  'text-xs whitespace-nowrap',
                  active
                    ? 'font-medium text-foreground'
                    : done
                      ? 'text-foreground/70'
                      : 'text-muted-foreground',
                )}
              >
                {label}
              </span>
            </button>
            {!isLast && (
              <span
                aria-hidden
                className={cn(
                  'h-px w-5 shrink-0 sm:w-8',
                  index < currentIndex ? 'bg-primary' : 'bg-foreground/15',
                )}
              />
            )}
          </Fragment>
        )
      })}
    </div>
  )
}
