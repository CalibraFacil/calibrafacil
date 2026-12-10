import type { ReactNode } from 'react'
import { Alert02Icon } from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/react'

import { Alert, AlertDescription, AlertTitle } from '@calibra-facil/ui/alert'
import { Button } from '@calibra-facil/ui/button'
import { PageContainer } from '@calibra-facil/ui/page-container'
import { PageHeader } from '@calibra-facil/ui/page-header'
import { Skeleton } from '@calibra-facil/ui/skeleton'

/** A standalone analysis route: the page chrome around the same content the Análises hub embeds. */
export function AnalyticsPageShell({
  title,
  description,
  children,
}: {
  title: string
  description: string
  children: ReactNode
}) {
  return (
    <PageContainer>
      <PageHeader title={title} description={description} />
      {children}
    </PageContainer>
  )
}

export function AnalyticsError({
  title,
  message,
  onRetry,
  retrying,
}: {
  title: string
  message?: string
  onRetry: () => void
  retrying: boolean
}) {
  return (
    <Alert variant="error">
      <HugeiconsIcon icon={Alert02Icon} />
      <AlertTitle>{title}</AlertTitle>
      <AlertDescription>
        {message}
        <Button
          variant="outline"
          size="sm"
          className="w-fit"
          loading={retrying}
          onClick={onRetry}
        >
          Tentar novamente
        </Button>
      </AlertDescription>
    </Alert>
  )
}

/** Placeholder for a strip of tiles followed by a panel. */
export function AnalyticsSkeleton({ tiles = 3 }: { tiles?: 3 | 5 }) {
  return (
    <div
      className="flex flex-col gap-6"
      aria-busy="true"
      aria-label="Carregando"
    >
      <div
        className={`grid grid-cols-2 gap-px overflow-hidden rounded-xl border bg-border ${tiles === 5 ? 'sm:grid-cols-5' : 'sm:grid-cols-3'}`}
      >
        {Array.from({ length: tiles }).map((_cell, index) => (
          <div key={index} className="flex flex-col gap-2.5 bg-card p-4">
            <Skeleton className="h-3.5 w-20" />
            <Skeleton className="h-7 w-28" />
            <Skeleton className="h-3.5 w-24" />
          </div>
        ))}
      </div>
      <Skeleton className="h-64 w-full rounded-xl" />
    </div>
  )
}
