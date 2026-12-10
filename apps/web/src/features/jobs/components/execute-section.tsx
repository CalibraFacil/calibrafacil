import { useId, type ReactNode } from 'react'
import { HugeiconsIcon } from '@hugeicons/react'
import { ArrowDown01Icon, Tick02Icon } from '@hugeicons/core-free-icons'
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from '@calibra-facil/ui/collapsible'
import { STATUS_TONE } from '@calibra-facil/ui/status-tone'
import { cn } from '@calibra-facil/ui/utils'

/**
 * One step of the execution bench: a numbered card the technician works
 * through top to bottom (date, standards, location, environment, readings).
 * The step marker turns into a check once the step holds what submission
 * needs. With `open`/`onOpenChange` the whole header is a 56px+ toggle, easy
 * to hit with a gloved thumb on a tablet.
 */
export function ExecuteSection({
  step,
  title,
  description,
  status,
  complete = false,
  open,
  onOpenChange,
  contentClassName,
  children,
}: {
  /** Shown in the marker; omit for the side panels. */
  step?: number
  title: ReactNode
  description?: ReactNode
  /** A short badge or count after the title ("2 selecionados"). */
  status?: ReactNode
  complete?: boolean
  open?: boolean
  onOpenChange?: (open: boolean) => void
  contentClassName?: string
  children: ReactNode
}) {
  const descriptionId = useId()
  const collapsible = open !== undefined && Boolean(onOpenChange)
  const marker =
    step !== undefined ? (
      <span
        aria-hidden
        className={cn(
          'mt-px flex size-7 shrink-0 items-center justify-center rounded-full border font-medium text-xs tabular-nums',
          complete
            ? cn('border-transparent', STATUS_TONE.ok.surface)
            : 'bg-background text-muted-foreground',
        )}
      >
        {complete ? (
          <HugeiconsIcon icon={Tick02Icon} className="size-4" />
        ) : (
          step
        )}
      </span>
    ) : null
  const titleText = (
    <>
      {step !== undefined ? (
        <span className="sr-only">
          Etapa {step}
          {complete ? ' (concluída)' : ''}:{' '}
        </span>
      ) : null}
      {title}
    </>
  )
  const descriptionNode = description ? (
    <p
      id={descriptionId}
      className="mt-0.5 max-w-3xl text-pretty text-muted-foreground text-sm"
    >
      {description}
    </p>
  ) : null

  const cardClass =
    'min-w-0 rounded-xl border bg-card text-card-foreground shadow-xs/5 not-dark:bg-clip-padding'
  const bodyClass = cn(
    'flex flex-col gap-4 px-4 pb-5 sm:px-5',
    step !== undefined && 'sm:ps-15',
    contentClassName,
  )

  if (!collapsible || !onOpenChange) {
    return (
      <section className={cardClass}>
        <div className="flex min-w-0 items-start gap-3 px-4 pt-4 pb-3 sm:px-5">
          {marker}
          <div className="min-w-0 flex-1">
            <div className="flex min-h-7 flex-wrap items-center gap-x-2 gap-y-1">
              <h2 className="text-balance font-semibold text-[0.9375rem]">
                {titleText}
              </h2>
              {status}
            </div>
            {descriptionNode}
          </div>
        </div>
        <div className={bodyClass}>{children}</div>
      </section>
    )
  }

  // The heading holds the toggle (a button inside the h2, not a heading
  // inside a button); the description and the badge sit outside it and the
  // button points at the description. The button's ::after stretches over the
  // whole header, so the 56px+ row stays one big target for a gloved thumb.
  return (
    <section className={cardClass}>
      <Collapsible open={open} onOpenChange={onOpenChange}>
        <div className="relative flex min-h-14 items-start justify-between gap-3 rounded-xl px-4 py-4 transition-colors hover:bg-accent/40 has-focus-visible:ring-2 has-focus-visible:ring-ring has-focus-visible:ring-inset sm:px-5">
          <div className="flex min-w-0 items-start gap-3">
            {marker}
            <div className="min-w-0 flex-1">
              <div className="flex min-h-7 flex-wrap items-center gap-x-2 gap-y-1">
                <h2 className="text-balance font-semibold text-[0.9375rem]">
                  <CollapsibleTrigger
                    aria-describedby={description ? descriptionId : undefined}
                    className="cursor-pointer text-left outline-none after:absolute after:inset-0 after:rounded-xl"
                  >
                    {titleText}
                  </CollapsibleTrigger>
                </h2>
                {status}
              </div>
              {descriptionNode}
            </div>
          </div>
          <HugeiconsIcon
            icon={ArrowDown01Icon}
            aria-hidden
            className={cn(
              'mt-1.5 size-4 shrink-0 text-muted-foreground transition-transform duration-200 motion-reduce:transition-none',
              open && 'rotate-180',
            )}
          />
        </div>
        <CollapsibleContent>
          <div className={bodyClass}>{children}</div>
        </CollapsibleContent>
      </Collapsible>
    </section>
  )
}
