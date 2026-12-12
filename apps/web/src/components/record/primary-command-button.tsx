import {
  createContext,
  useContext,
  useId,
  useState,
  type ComponentProps,
  type ReactNode,
} from 'react'
import { createPortal } from 'react-dom'
import { InfoIcon, LockIcon } from 'lucide-react'

import { Button } from '@calibra-facil/ui/button'
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@calibra-facil/ui/tooltip'

/**
 * Where a blocked (or waiting) primary shows its reason, provided by the
 * `NextActionCard` under its commands: `note` is the visible line, `live` a
 * visually hidden live line that repeats the reason when the command is
 * tapped (so it is not announced on load, only when asked). Without a slot,
 * a tap opens the tooltip instead.
 */
export const BlockedCommandNoteSlot = createContext<{
  note: HTMLElement | null
  live: HTMLElement | null
} | null>(null)

/**
 * A record page's one primary button (spec §4: the legal next command). A
 * command this role may not run stays on the page with its reason (spec §1.3):
 * never hidden, and never only on hover. The blocked button stays focusable
 * (`aria-disabled`, not `disabled`) and is described by its reason:
 *
 * - inside a `NextActionCard` (it provides the note slot) the reason is
 *   visible text under the commands from the start, in the phone bar too; a
 *   tap, a click or Enter repeats it in the live line, so a screen reader
 *   hears it again;
 * - elsewhere, hover shows it in a tooltip and a tap opens the tooltip.
 *
 * A command that is only waiting for an input the user can give on this page
 * ("Preencha o diagnóstico") is not blocked: pass `missingInput`. The button
 * stays enabled, the note says what is missing, and a click runs
 * `missingInput.onPoint` (the page focuses the missing field) instead of the
 * command. Pass `render` to make it a link.
 */
export function PrimaryCommandButton({
  children,
  onClick,
  render,
  disabled = false,
  disabledReason,
  missingInput,
  pending = false,
  variant,
}: {
  children: ReactNode
  onClick?: () => void
  render?: ComponentProps<typeof Button>['render']
  disabled?: boolean
  disabledReason?: string
  /**
   * The command waits for an input on this page: `reason` is shown under the
   * commands, and a click calls `onPoint` (focus the missing field) instead of
   * `onClick`.
   */
  missingInput?: { reason: string; onPoint: () => void }
  pending?: boolean
  /** `outline` for the visible secondary command beside the primary. */
  variant?: 'outline'
}) {
  const reasonId = useId()
  const slot = useContext(BlockedCommandNoteSlot)
  // Bumped by every tap on a blocked command: the note remounts inside the
  // live line, so the reason is announced again.
  const [asked, setAsked] = useState(0)
  const [tooltipOpen, setTooltipOpen] = useState(false)

  if (disabledReason === undefined) {
    if (missingInput) {
      return (
        <>
          <Button
            variant={variant}
            aria-describedby={reasonId}
            data-missing-input=""
            disabled={disabled || pending}
            loading={pending}
            onClick={() => {
              setAsked((count) => count + 1)
              missingInput.onPoint()
            }}
          >
            {children}
          </Button>
          <span id={reasonId} hidden>
            {missingInput.reason}
          </span>
          <SlotNotes
            asked={asked}
            kind="missing"
            reason={missingInput.reason}
            slot={slot}
          />
        </>
      )
    }
    return (
      <Button
        variant={variant}
        onClick={onClick}
        render={render}
        disabled={disabled || pending}
        loading={pending}
      >
        {children}
      </Button>
    )
  }

  const button = (
    <Button
      variant={variant}
      aria-disabled
      aria-describedby={reasonId}
      className="cursor-not-allowed opacity-64"
      data-blocked-command=""
      onClick={() => {
        setAsked((count) => count + 1)
        if (!slot) setTooltipOpen(true)
      }}
    >
      {children}
    </Button>
  )

  return (
    <>
      <Tooltip open={tooltipOpen} onOpenChange={setTooltipOpen}>
        <TooltipTrigger render={button} />
        <TooltipContent side="bottom" align="end">
          <p className="max-w-72 text-sm">{disabledReason}</p>
        </TooltipContent>
      </Tooltip>
      <span id={reasonId} hidden>
        {disabledReason}
      </span>
      <SlotNotes
        asked={asked}
        kind="blocked"
        reason={disabledReason}
        slot={slot}
      />
    </>
  )
}

/** The visible note, and the live repeat once the command was tapped. */
function SlotNotes({
  asked,
  kind,
  reason,
  slot,
}: {
  asked: number
  kind: 'blocked' | 'missing'
  reason: string
  slot: { note: HTMLElement | null; live: HTMLElement | null } | null
}) {
  return (
    <>
      {slot?.note
        ? createPortal(<CommandNote kind={kind} reason={reason} />, slot.note)
        : null}
      {slot?.live && asked > 0
        ? createPortal(<span key={asked}>{reason}</span>, slot.live)
        : null}
    </>
  )
}

function CommandNote({
  kind,
  reason,
}: {
  kind: 'blocked' | 'missing'
  reason: string
}) {
  return (
    <span
      className="flex items-start gap-2 text-pretty"
      data-slot={
        kind === 'blocked' ? 'blocked-command-note' : 'missing-input-note'
      }
    >
      {kind === 'blocked' ? (
        <LockIcon aria-hidden className="mt-0.5 size-4 shrink-0" />
      ) : (
        <InfoIcon aria-hidden className="mt-0.5 size-4 shrink-0" />
      )}
      <span>{reason}</span>
    </span>
  )
}
