import type { ReactNode } from 'react'

import { cn } from '@calibra-facil/ui/utils'

import { NoBreakCodes } from './code-text'

export type RecordIdentityFact = { key: string; node: ReactNode }

const NO_IDENTITY: ReadonlyArray<RecordIdentityFact> = []

export function RecordTitle({
  label,
  title,
  titleFull,
  titleMono = false,
  badges,
  identity = NO_IDENTITY,
}: {
  label: string
  title: ReactNode
  titleFull?: string
  titleMono?: boolean
  badges?: ReactNode
  identity?: ReadonlyArray<RecordIdentityFact>
}) {
  const facts = identity.slice(0, 3)
  return (
    <header
      aria-label={label}
      className="flex min-w-0 flex-col gap-1.5"
      data-slot="page-header"
    >
      <div className="flex min-w-0 flex-wrap items-center gap-x-2.5 gap-y-1">
        <h1
          title={titleFull}
          className={cn(
            'line-clamp-2 min-w-0 break-words font-semibold text-foreground tracking-tight max-sm:text-lg max-sm:leading-6 sm:text-[1.375rem] sm:leading-8',
            titleMono && 'font-mono tabular-nums',
          )}
          data-slot="record-header-title"
        >
          <NoBreakCodes>{title}</NoBreakCodes>
        </h1>
        {badges ? (
          <span className="flex shrink-0 flex-wrap items-center gap-1.5">
            {badges}
          </span>
        ) : null}
      </div>
      {facts.length > 0 ? (
        <p
          className="min-w-0 text-muted-foreground text-sm max-sm:block max-sm:truncate sm:flex sm:flex-wrap sm:items-center sm:gap-x-2 sm:gap-y-0.5"
          data-slot="record-header-identity"
        >
          {facts.map((fact, index) => (
            <span
              key={fact.key}
              className="min-w-0 max-sm:inline sm:flex sm:items-center sm:gap-2"
            >
              {index > 0 ? (
                <span aria-hidden className="max-sm:mx-1.5">
                  ·
                </span>
              ) : null}
              <span className="min-w-0">{fact.node}</span>
            </span>
          ))}
        </p>
      ) : null}
    </header>
  )
}
