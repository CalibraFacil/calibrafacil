import { Clock01Icon, Tick02Icon } from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/react'

import { cn } from '@calibra-facil/ui/utils'

export type LifecycleStage<TValue extends string> = {
  value: TValue
  label: string
}

/**
 * The stages of a controlled record's lifecycle, in order: the ones behind it
 * are done (tick), the current one is marked (clock, "etapa atual" for screen
 * readers), the rest are still ahead. `complete` marks every stage done (a
 * closed CAPA, an active competence). State is never colour alone: each stage
 * carries an icon or a spoken status. On a phone only the current label is
 * shown.
 */
export function LifecycleStepper<TValue extends string>({
  stages,
  current,
  complete = false,
  'aria-label': ariaLabel,
  className,
}: {
  stages: ReadonlyArray<LifecycleStage<TValue>>
  current: TValue | null
  complete?: boolean
  'aria-label': string
  className?: string
}) {
  const currentIndex = stages.findIndex((stage) => stage.value === current)
  return (
    <ol
      aria-label={ariaLabel}
      className={cn(
        'flex gap-2 rounded-xl border bg-card p-3 shadow-xs/5 sm:p-4',
        className,
      )}
    >
      {stages.map((stage, index) => {
        const done = complete || index < currentIndex
        const active = !complete && index === currentIndex
        // A phone shows one label: the current stage, or the last once complete.
        const labelOnPhone = active || (complete && index === stages.length - 1)
        return (
          <li
            key={stage.value}
            aria-current={active ? 'step' : undefined}
            className={cn(
              'flex min-w-0 flex-col gap-1.5',
              labelOnPhone ? 'flex-[2] sm:flex-1' : 'flex-1',
            )}
          >
            <span
              aria-hidden
              className={cn(
                'h-1 rounded-full',
                done ? 'bg-primary' : active ? 'bg-primary/55' : 'bg-border',
              )}
            />
            <span
              className={cn(
                'flex min-w-0 items-center gap-1 text-xs',
                active
                  ? 'font-medium text-foreground'
                  : 'text-muted-foreground',
              )}
            >
              {done ? (
                <HugeiconsIcon
                  icon={Tick02Icon}
                  aria-hidden
                  className="size-3.5 shrink-0 text-primary"
                />
              ) : active ? (
                <HugeiconsIcon
                  icon={Clock01Icon}
                  aria-hidden
                  className="size-3.5 shrink-0 text-primary"
                />
              ) : null}
              <span
                className={cn('truncate', !labelOnPhone && 'max-sm:sr-only')}
              >
                {stage.label}
              </span>
              <span className="sr-only">
                {done
                  ? ' (concluída)'
                  : active
                    ? ' (etapa atual)'
                    : ' (pendente)'}
              </span>
            </span>
          </li>
        )
      })}
    </ol>
  )
}
