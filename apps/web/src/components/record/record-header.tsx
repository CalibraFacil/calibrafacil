import { useRef, type ReactElement, type ReactNode } from 'react'
import { ChevronLeftIcon, EllipsisIcon } from 'lucide-react'

import {
  ActionPanel,
  type ActionPanelAction,
} from '@calibra-facil/ui/action-panel'
import { Button } from '@calibra-facil/ui/button'
import { cn } from '@calibra-facil/ui/utils'

import { NoBreakCodes } from './code-text'

const NO_IDENTITY: ReadonlyArray<{ key: string; node: ReactNode }> = []

export function RecordHeader({
  label,
  back,
  title,
  titleFull,
  titleMono = false,
  code,
  status,
  badges,
  identity = NO_IDENTITY,
  actions,
  actionsLabel,
  primaryId,
}: {
  label: string
  back: { label: string; render: ReactElement }
  title: ReactNode
  titleFull?: string
  titleMono?: boolean
  code?: string | null
  status?: ReactNode
  badges?: ReactNode
  identity?: ReadonlyArray<{ key: string; node: ReactNode }>
  actions: ReadonlyArray<ActionPanelAction>
  actionsLabel: string
  primaryId?: string
}) {
  const triggerRef = useRef<HTMLButtonElement>(null)
  const focused = actions.map((action) => ({
    ...action,
    onSelect: () => {
      triggerRef.current?.focus()
      action.onSelect()
    },
  }))
  const facts = identity.slice(0, 3)

  return (
    <header className="flex min-w-0 flex-col gap-1.5" data-slot="page-header">
      <Button
        variant="link"
        size="sm"
        render={back.render}
        className="-ms-0.5 h-auto w-fit gap-1 p-0 text-muted-foreground hover:text-foreground max-sm:hidden sm:h-auto"
      >
        <ChevronLeftIcon aria-hidden />
        {back.label}
      </Button>
      <section
        aria-label={label}
        className="flex min-w-0 items-start justify-between gap-4 max-sm:gap-1.5"
        data-slot="record-header"
      >
        <Button
          variant="ghost"
          size="icon"
          render={back.render}
          aria-label={`Voltar para ${back.label}`}
          className="-ms-2 shrink-0 text-muted-foreground hover:text-foreground sm:hidden"
          data-slot="record-header-back-compact"
        >
          <ChevronLeftIcon aria-hidden />
        </Button>
        <div className="flex min-w-0 flex-1 flex-col gap-1 sm:flex-initial">
          <div className="flex min-w-0 flex-wrap items-center gap-x-2.5 gap-y-1">
            <h1
              title={titleFull}
              className={cn(
                'line-clamp-2 min-w-0 break-words font-semibold text-foreground tracking-tight max-sm:basis-full max-sm:self-center max-sm:text-lg max-sm:leading-6 sm:text-[1.375rem] sm:leading-8',
                titleMono && 'font-mono tabular-nums',
              )}
              data-slot="record-header-title"
            >
              <NoBreakCodes>{title}</NoBreakCodes>
            </h1>
            {code ? (
              <span
                className="shrink-0 whitespace-nowrap font-mono text-[0.8125rem] text-muted-foreground tabular-nums"
                data-slot="record-header-code"
              >
                {code}
              </span>
            ) : null}
            {status || badges ? (
              <span className="flex shrink-0 flex-wrap items-center gap-1.5">
                {status}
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
        </div>
        {focused.length > 0 ? (
          <ActionPanel
            actions={focused}
            primaryId={primaryId}
            label={actionsLabel}
            trigger={
              <Button
                ref={triggerRef}
                aria-label={actionsLabel}
                size="icon"
                variant="outline"
                className="shrink-0"
              >
                <EllipsisIcon />
              </Button>
            }
          />
        ) : null}
      </section>
    </header>
  )
}
