import { useId, type ReactElement, type ReactNode } from 'react'
import { ChevronRightIcon } from 'lucide-react'
import { t } from '@lingui/core/macro'
import { Trans } from '@lingui/react/macro'

import { Alert, AlertDescription, AlertTitle } from '@calibra-facil/ui/alert'
import { Button } from '@calibra-facil/ui/button'
import { Skeleton } from '@calibra-facil/ui/skeleton'
import { StageTracker, type Stage } from '@calibra-facil/ui/stage-tracker'

/** The pane's top row: what the record is, back (phone), and "Abrir". */
export function IntakeDetailHeader({
  back,
  kindLabel,
  openLabel,
  open,
}: {
  back?: ReactNode
  kindLabel: string
  openLabel: string
  /** A router `<Link />` to the record page. */
  open: ReactElement
}) {
  return (
    <div className="flex min-w-0 items-center justify-between gap-3">
      <div className="flex min-w-0 items-center gap-2">
        {back}
        <p className="truncate text-muted-foreground text-sm">{kindLabel}</p>
      </div>
      <Button variant="outline" size="sm" render={open}>
        {openLabel}
        <ChevronRightIcon />
      </Button>
    </div>
  )
}

/** A titled block of the pane (sentence-case muted heading, no card). */
export function DetailSection({
  title,
  children,
}: {
  title: string
  children: ReactNode
}) {
  const headingId = useId()
  return (
    <section aria-labelledby={headingId} className="flex flex-col gap-3">
      <h3 id={headingId} className="font-medium text-muted-foreground text-sm">
        {title}
      </h3>
      {children}
    </section>
  )
}

/**
 * The machine's stages with the next-step sentence: the full tracker where
 * the pane is wide, the compact bar on a phone.
 */
export function StageBlock({
  label,
  stages,
  next,
}: {
  label: string
  stages: ReadonlyArray<Stage>
  next?: ReactNode
}) {
  if (stages.length === 0) return null
  return (
    <>
      <StageTracker
        className="max-sm:hidden"
        label={label}
        stages={stages}
        next={next}
      />
      <StageTracker
        className="sm:hidden"
        label={label}
        stages={stages}
        next={next}
        variant="compact"
      />
    </>
  )
}

/** The record moved out of the lane on screen (after a command, or from a link). */
export function LaneMovedNote({
  lane,
  onShowLane,
}: {
  /** The lane it is in now, or null when it left Entrada. */
  lane: string | null
  onShowLane?: () => void
}) {
  return (
    <Alert variant="info">
      <AlertTitle>
        {lane === null ? t`Saiu da Entrada` : t`Agora em “${lane}”`}
      </AlertTitle>
      <AlertDescription>
        {lane === null
          ? t`Este registro não está mais em nenhuma etapa da Entrada.`
          : t`Este registro não está na etapa que a lista mostra.`}
        {onShowLane ? (
          <Button
            variant="link"
            size="sm"
            className="h-auto p-0 sm:h-auto"
            onClick={onShowLane}
          >
            <Trans>Ver “{lane}”</Trans>
          </Button>
        ) : null}
      </AlertDescription>
    </Alert>
  )
}

export function DetailSkeleton({ back }: { back?: ReactNode }) {
  return (
    <div aria-busy="true" className="flex flex-col gap-6 p-4 sm:p-6">
      {back ? <div>{back}</div> : null}
      <div className="flex items-center gap-3">
        <Skeleton className="size-9 rounded-lg" />
        <Skeleton className="h-5 w-40" />
      </div>
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-3">
        {Array.from({ length: 6 }).map((_, index) => (
          <div key={index} className="flex flex-col gap-1.5">
            <Skeleton className="h-3 w-16" />
            <Skeleton className="h-4 w-28" />
          </div>
        ))}
      </div>
      <Skeleton className="h-10 w-full" />
    </div>
  )
}

export function DetailError({
  back,
  title,
  error,
  onRetry,
}: {
  back?: ReactNode
  title: string
  error: Error
  onRetry: () => void
}) {
  return (
    <div className="flex flex-col gap-4 p-4 sm:p-6">
      {back ? <div>{back}</div> : null}
      <Alert variant="error">
        <AlertTitle>{title}</AlertTitle>
        <AlertDescription>
          {error.message}
          <Button variant="outline" size="sm" onClick={onRetry}>
            <Trans>Tentar novamente</Trans>
          </Button>
        </AlertDescription>
      </Alert>
    </div>
  )
}
