import { CheckIcon, TriangleAlertIcon } from 'lucide-react'
import { t } from '@lingui/core/macro'
import { Trans } from '@lingui/react/macro'
import { FocusStepRail, type FocusStep } from '@calibra-facil/ui/focus-shell'
import { Kbd } from '@calibra-facil/ui/kbd'
import { cn } from '@calibra-facil/ui/utils'

/** The desktop step rail, with the grid's keyboard hints at its foot. */
export function BenchStepRail({
  steps,
  onSelect,
}: {
  steps: FocusStep[]
  onSelect: (id: string) => void
}) {
  return (
    <FocusStepRail
      steps={steps}
      onSelect={onSelect}
      footer={
        <p>
          <Trans>
            <Kbd>Esc</Kbd> fora de um campo volta à calibração; num campo,
            cancela a edição. Colar uma coluna de planilha preenche os pontos.
          </Trans>
        </p>
      }
    />
  )
}

/**
 * Phone and tablet: the steps as one scrollable segmented row over the work.
 * Each step keeps its state in an icon and in words (screen readers).
 */
export function BenchStepHeader({
  steps,
  selectedId,
  onSelect,
}: {
  steps: FocusStep[]
  /** The step last chosen (it may be done: it stays highlighted). */
  selectedId: string | null
  onSelect: (id: string) => void
}) {
  const isSelected = (step: FocusStep) =>
    selectedId !== null ? step.id === selectedId : step.state === 'current'
  const current =
    steps.find(isSelected) ??
    steps.find((step) => step.state === 'current') ??
    steps.find((step) => step.state === 'blocked')
  return (
    <div className="flex flex-col gap-2">
      <ol className="-mx-1 flex snap-x gap-1 overflow-x-auto rounded-lg bg-muted p-1 [scrollbar-width:none]">
        {steps.map((step, index) => (
          <li key={step.id} className="snap-start">
            <button
              type="button"
              aria-current={isSelected(step) ? 'step' : undefined}
              onClick={(event) => {
                event.currentTarget.scrollIntoView?.({
                  block: 'nearest',
                  inline: 'nearest',
                })
                onSelect(step.id)
              }}
              className={cn(
                'inline-flex h-9 items-center gap-1.5 whitespace-nowrap rounded-md px-2.5 text-sm outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring pointer-coarse:h-11',
                isSelected(step)
                  ? 'bg-background font-medium text-foreground shadow-sm/5 dark:bg-input'
                  : 'text-muted-foreground hover:text-foreground',
              )}
            >
              {step.state === 'done' ? (
                <CheckIcon aria-hidden className="size-3.5" />
              ) : step.state === 'blocked' ? (
                <TriangleAlertIcon
                  aria-hidden
                  className="size-3.5 text-destructive-foreground"
                />
              ) : (
                <span aria-hidden className="text-xs tabular-nums">
                  {index + 1}
                </span>
              )}
              {step.label}
              <span className="sr-only">
                {step.state === 'done'
                  ? t`, concluída`
                  : step.state === 'blocked'
                    ? t`, bloqueada`
                    : step.state === 'current'
                      ? t`, etapa atual`
                      : ''}
              </span>
            </button>
          </li>
        ))}
      </ol>
      {current?.hint ? (
        <p
          className={cn(
            'text-xs',
            current.state === 'blocked'
              ? 'text-destructive-foreground'
              : 'text-muted-foreground',
          )}
        >
          {current.label} · {current.hint}
        </p>
      ) : null}
    </div>
  )
}
