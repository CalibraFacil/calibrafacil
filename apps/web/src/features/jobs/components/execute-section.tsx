import { t } from '@lingui/core/macro'
import { useId, type ReactNode } from 'react'
import { CheckIcon, ChevronDownIcon } from 'lucide-react'
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from '@calibra-facil/ui/collapsible'
import { STATUS_TONE } from '@calibra-facil/ui/status-tone'
import { cn } from '@calibra-facil/ui/utils'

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
  step?: number
  title: ReactNode
  description?: ReactNode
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
        {complete ? <CheckIcon className="size-4" /> : step}
      </span>
    ) : null
  const titleText = (
    <>
      {step !== undefined ? (
        <span className="sr-only">
          {complete ? t`Etapa ${step} (concluída):` : t`Etapa ${step}:`}{' '}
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
          <ChevronDownIcon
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
