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

/**
 * The header of a record page (direction B, principles 1–2): three lines at
 * most, no chip row, no "Detalhes" grid.
 *
 * 1. the way back to the register;
 * 2. ONE title line: the human title, the code muted in mono beside it, ONE
 *    status badge (the only colour in the header), and the `⋯` panel with
 *    every command at the far end;
 * 3. ONE muted identity line with at most three facts, "·"-separated (the
 *    customer, the instrument tag, the serial…). Every other fact has its
 *    one home in the rail's `PropertiesList`.
 *
 * The primary command is not here: it lives in the rail's `NextActionCard`,
 * next to the evidence it decides. `primaryId` names the `⋯` action that
 * stands for it (listed first, Enter runs it). A command picked in the panel
 * opens its dialog with focus parked on the `⋯` trigger, so closing the
 * dialog returns there.
 */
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
  /** Accessible name of the heading region ("Dados da calibração"). */
  label: string
  /** The register link (a router `Link` element rendered as the back link). */
  back: { label: string; render: ReactElement }
  title: ReactNode
  /** The whole text when `title` is a cut of it: shown on hover and read in full. */
  titleFull?: string
  /** A title that is itself a code (no human name): set in mono. */
  titleMono?: boolean
  /** The record's code, muted beside the title ("CAL-2026-0117"). */
  code?: string | null
  /** The one status badge. */
  status?: ReactNode
  /**
   * A second badge only for a fact that changes how the record is read
   * ("Retificação v2"); never a property.
   */
  badges?: ReactNode
  /** At most three identity facts (keys required), muted, "·"-separated. */
  identity?: ReadonlyArray<{ key: string; node: ReactNode }>
  actions: ReadonlyArray<ActionPanelAction>
  /** Accessible name of the `⋯` panel ("Ações da calibração"). */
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
        {/* On a phone the way back is a chevron in the title's own row (the
            text link above is hidden): the header spends no row on it. */}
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
                // A phone sets the title smaller and on its own row (code and
                // badge wrap under it); two lines at most, the full text in `title`.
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
              // One line on a phone (inline text, ending in an ellipsis when
              // it runs out); the facts wrap on a wider screen.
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
