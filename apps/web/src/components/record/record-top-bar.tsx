import { useRef, type ReactElement, type ReactNode } from 'react'
import { t } from '@lingui/core/macro'
import {
  ChevronDownIcon,
  ChevronRightIcon,
  ChevronUpIcon,
  CopyIcon,
  EllipsisIcon,
  LinkIcon,
} from 'lucide-react'

import type {
  SignalTone,
  StatusGlyph as StatusGlyphKind,
} from '@calibra-facil/shared/status-vocabulary'
import {
  ActionPanel,
  type ActionPanelAction,
} from '@calibra-facil/ui/action-panel'
import { Button } from '@calibra-facil/ui/button'
import {
  KeyboardShortcuts,
  TooltipLabel,
  type ShortcutDefinition,
} from '@calibra-facil/ui/shortcuts'
import { StatusGlyph } from '@calibra-facil/ui/status-glyph'
import { toast } from '@calibra-facil/ui/toast-facade'
import {
  Tooltip,
  TooltipPopup,
  TooltipTrigger,
} from '@calibra-facil/ui/tooltip'

import type { RecordQueuePosition } from '@/lib/record-queue'

export const RECORD_SHORTCUT = {
  next: 'record.queue.next',
  previous: 'record.queue.previous',
} as const

function IconTip({
  label,
  shortcutId,
  render,
}: {
  label: string
  shortcutId?: string
  render: ReactElement
}) {
  return (
    <Tooltip>
      <TooltipTrigger render={render} />
      <TooltipPopup side="bottom" sideOffset={4}>
        <TooltipLabel label={label} shortcutId={shortcutId} />
      </TooltipPopup>
    </Tooltip>
  )
}

async function copyText(text: string, done: string) {
  try {
    await navigator.clipboard.writeText(text)
    toast.success(done)
  } catch {
    toast.error(t`Não foi possível copiar.`)
  }
}

function QueueNavigation({
  queue,
  onNavigate,
}: {
  queue: RecordQueuePosition
  onNavigate: (id: string) => void
}) {
  const position = queue.index + 1
  const total = queue.total
  const label = queue.label
  const previousId = queue.previousId
  const nextId = queue.nextId
  const group = t`Registro`
  const shortcuts: ShortcutDefinition[] = [
    {
      id: RECORD_SHORTCUT.next,
      binding: { keys: ['j'] },
      label: t`Próximo registro da fila`,
      group,
      order: 0,
      run: () => {
        if (!nextId) return false
        onNavigate(nextId)
        return true
      },
    },
    {
      id: RECORD_SHORTCUT.previous,
      binding: { keys: ['k'] },
      label: t`Registro anterior da fila`,
      group,
      order: 1,
      run: () => {
        if (!previousId) return false
        onNavigate(previousId)
        return true
      },
    },
  ]
  return (
    <div className="flex shrink-0 items-center gap-1" data-slot="record-queue">
      <KeyboardShortcuts shortcuts={shortcuts} />
      <span className="whitespace-nowrap text-muted-foreground text-sm tabular-nums max-sm:hidden">
        {t`${position} / ${total} em ${label}`}
      </span>
      <IconTip
        label={t`Registro anterior`}
        shortcutId={RECORD_SHORTCUT.previous}
        render={
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label={t`Registro anterior`}
            disabled={!previousId}
            onClick={() => previousId && onNavigate(previousId)}
          >
            <ChevronUpIcon />
          </Button>
        }
      />
      <IconTip
        label={t`Próximo registro`}
        shortcutId={RECORD_SHORTCUT.next}
        render={
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label={t`Próximo registro`}
            disabled={!nextId}
            onClick={() => nextId && onNavigate(nextId)}
          >
            <ChevronDownIcon />
          </Button>
        }
      />
    </div>
  )
}

export function RecordTopBar({
  section,
  code,
  status,
  queue,
  onQueueNavigate,
  actions,
  actionsLabel,
  primaryId,
  trailing,
}: {
  section: { label: string; render: ReactElement }
  code: string
  status?: { glyph: StatusGlyphKind; tone: SignalTone; label: string }
  queue?: RecordQueuePosition | null
  onQueueNavigate?: (id: string) => void
  actions: ReadonlyArray<ActionPanelAction>
  actionsLabel: string
  primaryId?: string
  trailing?: ReactNode
}) {
  const triggerRef = useRef<HTMLButtonElement>(null)
  const focused = actions.map((action) => ({
    ...action,
    onSelect: () => {
      triggerRef.current?.focus()
      action.onSelect()
    },
  }))
  const copyLinkLabel = t`Copiar link`
  const copyCodeLabel = t`Copiar código`

  return (
    <div
      className="sticky top-0 z-20 -mx-(--page-gutter) -mt-6 flex min-h-12 items-center justify-between gap-3 border-b bg-background px-(--page-gutter) lg:-mt-8"
      data-slot="record-top-bar"
    >
      <nav aria-label={t`Trilha`} className="min-w-0">
        <ol className="flex min-w-0 items-center gap-1.5 text-sm">
          <li className="shrink-0">
            <Button
              variant="link"
              size="sm"
              render={section.render}
              className="h-auto p-0 text-muted-foreground hover:text-foreground sm:h-auto"
            >
              {section.label}
            </Button>
          </li>
          <li aria-hidden className="shrink-0 text-muted-foreground/64">
            <ChevronRightIcon className="size-3.5" />
          </li>
          <li className="flex min-w-0 items-center gap-1.5" aria-current="page">
            {status ? (
              <StatusGlyph
                glyph={status.glyph}
                tone={status.tone}
                label={status.label}
              />
            ) : null}
            <span
              className="truncate whitespace-nowrap font-medium font-mono text-[0.8125rem] text-foreground tabular-nums"
              data-slot="record-top-bar-code"
            >
              {code}
            </span>
          </li>
        </ol>
      </nav>
      <div className="flex shrink-0 items-center gap-1">
        {trailing}
        {queue && onQueueNavigate ? (
          <>
            <QueueNavigation queue={queue} onNavigate={onQueueNavigate} />
            <span
              aria-hidden
              className="mx-1 h-5 w-px bg-border max-sm:hidden"
            />
          </>
        ) : null}
        <IconTip
          label={copyLinkLabel}
          render={
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label={copyLinkLabel}
              className="max-sm:hidden"
              onClick={() =>
                void copyText(window.location.href, t`Link copiado`)
              }
            >
              <LinkIcon />
            </Button>
          }
        />
        <IconTip
          label={copyCodeLabel}
          render={
            <Button
              variant="ghost"
              size="icon-sm"
              aria-label={copyCodeLabel}
              className="max-sm:hidden"
              onClick={() => void copyText(code, t`Código copiado`)}
            >
              <CopyIcon />
            </Button>
          }
        />
        {focused.length > 0 ? (
          <ActionPanel
            actions={focused}
            primaryId={primaryId}
            label={actionsLabel}
            trigger={
              <Button
                ref={triggerRef}
                aria-label={actionsLabel}
                size="icon-sm"
                variant="ghost"
              >
                <EllipsisIcon />
              </Button>
            }
          />
        ) : null}
      </div>
    </div>
  )
}
