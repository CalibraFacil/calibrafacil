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

export const BlockedCommandNoteSlot = createContext<{
  note: HTMLElement | null
  live: HTMLElement | null
} | null>(null)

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
  missingInput?: { reason: string; onPoint: () => void }
  pending?: boolean
  variant?: 'outline'
}) {
  const reasonId = useId()
  const slot = useContext(BlockedCommandNoteSlot)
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
  const pointedAtField = kind === 'missing' && asked > 0
  return (
    <>
      {slot?.note && !pointedAtField
        ? createPortal(<CommandNote kind={kind} reason={reason} />, slot.note)
        : null}
      {slot?.live && kind === 'blocked' && asked > 0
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
