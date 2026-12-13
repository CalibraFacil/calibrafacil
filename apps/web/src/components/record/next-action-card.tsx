import { plural, t } from '@lingui/core/macro'
import { useId, useMemo, useState, type ReactNode } from 'react'
import { CircleCheckIcon, CircleIcon, TriangleAlertIcon } from 'lucide-react'

import type { SignalTone } from '@calibra-facil/shared/status-vocabulary'
import { Card, CardPanel } from '@calibra-facil/ui/card'
import {
  Collapsible,
  CollapsiblePanel,
  CollapsibleTrigger,
} from '@calibra-facil/ui/collapsible'
import { STATUS_TONE } from '@calibra-facil/ui/status-tone'
import { cn } from '@calibra-facil/ui/utils'

import { NoBreakCodes } from './code-text'
import { BlockedCommandNoteSlot } from './primary-command-button'

/** One check the next action rests on ("Padrão rastreável", its detail). */
export type NextActionCheck = {
  id: string
  label: string
  detail?: ReactNode
  /** ok = passed; warning / critical = needs attention; neutral = not recorded. */
  tone: SignalTone
}

function CheckIcon({ tone }: { tone: SignalTone }) {
  const Icon =
    tone === 'ok'
      ? CircleCheckIcon
      : tone === 'neutral' || tone === 'info'
        ? CircleIcon
        : TriangleAlertIcon
  return (
    <Icon
      aria-hidden
      className={cn(
        'mt-0.5 size-4 shrink-0',
        tone === 'neutral' ? 'text-muted-foreground' : STATUS_TONE[tone].icon,
      )}
    />
  )
}

/**
 * The checks summarized in ONE line ("✓ 4 verificações ok · Ver"), the list
 * expanding inline under it. Open from the start when one needs attention.
 */
function ChecksSummary({ checks }: { checks: ReadonlyArray<NextActionCheck> }) {
  const attention = checks.filter(
    (check) => check.tone === 'warning' || check.tone === 'critical',
  )
  const worst: SignalTone = attention.some((check) => check.tone === 'critical')
    ? 'critical'
    : attention.length > 0
      ? 'warning'
      : 'ok'
  const [open, setOpen] = useState(attention.length > 0)
  const attentionCount = attention.length
  const summary =
    attentionCount === 0
      ? plural(checks.length, {
          0: '0 verificações ok',
          one: '# verificação ok',
          other: '# verificações ok',
        })
      : plural(checks.length, {
          0: `${attentionCount} de 0 verificações pedem atenção`,
          one: `${attentionCount} de # verificação pede atenção`,
          other: `${attentionCount} de # verificações pedem atenção`,
        })

  return (
    <Collapsible
      open={open}
      onOpenChange={setOpen}
      data-slot="next-action-checks"
    >
      <div className="flex min-w-0 items-start gap-2 text-sm">
        <CheckIcon tone={worst} />
        <span
          className={cn(
            'min-w-0 flex-1',
            worst !== 'ok' && STATUS_TONE[worst].text,
          )}
        >
          {summary}
        </span>
        <CollapsibleTrigger className="shrink-0 rounded-sm text-link text-sm outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring">
          {open ? t`Ocultar` : t`Ver`}
          <span className="sr-only"> {t`verificações`}</span>
        </CollapsibleTrigger>
      </div>
      <CollapsiblePanel>
        <ul className="mt-3 flex flex-col gap-2.5 border-t pt-3">
          {checks.map((check) => (
            <li key={check.id} className="flex min-w-0 items-start gap-2">
              <CheckIcon tone={check.tone} />
              <div className="min-w-0 text-sm">
                <p
                  className={cn(
                    'text-pretty',
                    (check.tone === 'warning' || check.tone === 'critical') &&
                      STATUS_TONE[check.tone].text,
                  )}
                >
                  {check.label}
                </p>
                {check.detail ? (
                  <p className="text-pretty break-words text-muted-foreground text-xs">
                    {check.detail}
                  </p>
                ) : null}
              </div>
            </li>
          ))}
        </ul>
      </CollapsiblePanel>
    </Collapsible>
  )
}

/**
 * The rail's first card (direction B, principles 6–7): the record's next
 * action, next to the evidence it decides. A title ("Sua decisão", "Próximo
 * passo", "Certificado emitido"), one sentence on the consequence, the checks
 * summarized in one line, then the ONE primary and an optional VISIBLE
 * secondary (outline), and a small note. No other prose.
 *
 * - The commands are passed rendered (`PrimaryCommandButton`, `Button`): the
 *   card only lays them out, full width, primary first.
 * - A blocked `PrimaryCommandButton` shows its reason as visible text under
 *   the commands from the start (the card provides the note slot); so does
 *   one waiting for an input (`missingInput`).
 * - Below `xl` (one column) the card comes first, right after the header, so
 *   the consequence and the checks are read before the evidence; the
 *   properties follow the evidence (`RecordLayout`).
 * - On a phone (`phoneBar`, below `md`) the commands leave the card and sit in
 *   a bar fixed to the bottom of the screen, secondary on the left, primary on
 *   the right, the reason of a blocked one beside them; the page reserves
 *   room for it (`RecordLayout phoneBar`).
 */
export function NextActionCard({
  title,
  description,
  checks,
  primary,
  secondary,
  note,
  noteOnPhone = true,
  phoneBar = true,
}: {
  title: string
  /** One sentence: what the action does, or where the record stands. */
  description?: ReactNode
  checks?: ReadonlyArray<NextActionCheck>
  primary?: ReactNode
  secondary?: ReactNode
  /** A small muted line under the commands ("Devolver exige motivo."). */
  note?: ReactNode
  /** False for a note that only a wider screen needs (static boilerplate). */
  noteOnPhone?: boolean
  phoneBar?: boolean
}) {
  const titleId = useId()
  const [noteSlot, setNoteSlot] = useState<HTMLElement | null>(null)
  const [liveSlot, setLiveSlot] = useState<HTMLElement | null>(null)
  const slots = useMemo(
    () => ({ note: noteSlot, live: liveSlot }),
    [noteSlot, liveSlot],
  )
  const hasCommands = Boolean(primary || secondary)
  const hasChecks = Boolean(checks && checks.length > 0)
  // On a phone a card with no checks (and nothing but a sentence to say; its
  // commands, if any, sit in the fixed bar) goes flat: title and sentence as
  // one line, no frame, so the evidence starts higher.
  const slim =
    !hasChecks && (!note || !noteOnPhone) && (!hasCommands || phoneBar)

  return (
    <Card
      size="sm"
      render={<section aria-labelledby={titleId} />}
      className={cn(
        'max-xl:order-first',
        // Slim on a phone: no frame, no padding, title and sentence as one line.
        slim &&
          'max-md:border-0 max-md:bg-transparent max-md:shadow-none max-md:before:hidden',
      )}
      data-slot="next-action-card"
      data-slim={slim || undefined}
    >
      <CardPanel className={cn('flex flex-col gap-4', slim && 'max-md:p-0')}>
        <div
          className={cn(
            'flex min-w-0 flex-col gap-0.5',
            slim && 'max-md:block',
          )}
        >
          <h2
            id={titleId}
            className={cn(
              'font-semibold text-[0.9375rem] text-foreground leading-6',
              slim &&
                'max-md:me-1 max-md:inline max-md:text-sm max-md:after:content-["."]',
            )}
          >
            {title}
          </h2>
          {description ? (
            <p
              className={cn(
                'text-pretty text-muted-foreground text-sm',
                slim && 'max-md:inline',
              )}
            >
              {typeof description === 'string' ? (
                <NoBreakCodes>{description}</NoBreakCodes>
              ) : (
                description
              )}
            </p>
          ) : null}
        </div>
        {checks && checks.length > 0 ? <ChecksSummary checks={checks} /> : null}
        {hasCommands ? (
          <BlockedCommandNoteSlot.Provider value={slots}>
            <div
              className={cn(
                'flex min-w-0 flex-col gap-2',
                phoneBar &&
                  'max-md:fixed max-md:inset-x-0 max-md:bottom-0 max-md:z-30 max-md:border-t max-md:bg-background max-md:px-4 max-md:pt-3 max-md:pb-[max(0.75rem,env(safe-area-inset-bottom))]',
              )}
              data-slot="next-action-commands"
            >
              <div
                className={cn(
                  'flex min-w-0 flex-col gap-2 *:w-full',
                  phoneBar && 'max-md:flex-row-reverse max-md:*:flex-1',
                )}
              >
                {primary}
                {secondary}
              </div>
              <div
                ref={setNoteSlot}
                className="flex flex-col gap-1 text-pretty text-muted-foreground text-sm empty:hidden"
                data-slot="record-command-note"
              />
              <p
                ref={setLiveSlot}
                aria-live="polite"
                className="sr-only"
                data-slot="record-command-live"
                role="status"
              />
            </div>
          </BlockedCommandNoteSlot.Provider>
        ) : null}
        {note ? (
          <p
            className={cn(
              'text-pretty text-muted-foreground text-xs',
              !noteOnPhone && 'max-md:hidden',
            )}
          >
            {note}
          </p>
        ) : null}
      </CardPanel>
    </Card>
  )
}
