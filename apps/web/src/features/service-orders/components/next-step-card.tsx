import { useId } from 'react'
import { HugeiconsIcon } from '@hugeicons/react'
import {
  ArrowRight01Icon,
  CheckmarkCircle02Icon,
  Clock01Icon,
} from '@hugeicons/core-free-icons'

import { Button } from '@calibra-facil/ui/button'
import {
  WORKFLOW_TABS,
  type ServiceOrderNextStep,
  type WorkflowTabValue,
} from '@/features/service-orders/detail-model'

/**
 * "Próximo passo": the one thing the lab does next on this order, with a
 * button that opens the stage where it is done. Under it the stepper shows the
 * whole map; this says where to stand on it.
 */
export function NextStepCard({
  step,
  activeStage,
  onOpenStage,
}: {
  step: ServiceOrderNextStep
  activeStage: WorkflowTabValue
  onOpenStage: (stage: WorkflowTabValue) => void
}) {
  const titleId = useId()
  const stageIcon = WORKFLOW_TABS.find((tab) => tab.value === step.stage)?.icon
  const icon =
    step.tone === 'done'
      ? CheckmarkCircle02Icon
      : step.tone === 'waiting'
        ? Clock01Icon
        : (stageIcon ?? ArrowRight01Icon)
  const showAction =
    step.stage !== null &&
    step.actionLabel !== null &&
    step.stage !== activeStage

  return (
    <section
      aria-labelledby={titleId}
      className="flex flex-wrap items-center gap-x-4 gap-y-3 rounded-xl border bg-card p-4 text-card-foreground shadow-xs/5"
    >
      <span
        aria-hidden
        className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-muted text-primary"
      >
        <HugeiconsIcon icon={icon} className="size-5" />
      </span>
      <div className="min-w-0 flex-1">
        <p className="font-medium text-muted-foreground text-xs">
          {step.tone === 'done'
            ? 'Situação'
            : step.tone === 'waiting'
              ? 'Em espera'
              : 'Próximo passo'}
        </p>
        <p id={titleId} className="text-pretty font-medium text-sm">
          {step.title}
        </p>
        <p className="text-pretty text-muted-foreground text-sm">
          {step.description}
        </p>
      </div>
      {showAction && step.stage ? (
        <Button
          // Always outline: the filled button of the page is the stage's own
          // action (or the header's "Abrir calibração"), never a second one here.
          variant="outline"
          className="max-sm:w-full"
          onClick={() => {
            if (step.stage) onOpenStage(step.stage)
          }}
        >
          {step.actionLabel}
          <HugeiconsIcon icon={ArrowRight01Icon} />
        </Button>
      ) : null}
    </section>
  )
}
