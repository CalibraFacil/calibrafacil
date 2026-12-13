import { useRef, type ReactNode } from 'react'
import { i18n, type MessageDescriptor } from '@lingui/core'
import { msg, plural, t } from '@lingui/core/macro'
import { Trans } from '@lingui/react/macro'
import {
  ChartLineIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  CircleCheckIcon,
  EllipsisIcon,
  SaveIcon,
  SendIcon,
  TriangleAlertIcon,
} from 'lucide-react'
import { Button } from '@calibra-facil/ui/button'
import { Menu, MenuItem, MenuPopup, MenuTrigger } from '@calibra-facil/ui/menu'
import {
  Dialog,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogPanel,
  DialogPopup,
  DialogTitle,
  DialogClose,
} from '@calibra-facil/ui/dialog'
import { STATUS_TONE } from '@calibra-facil/ui/status-tone'
import { cn } from '@calibra-facil/ui/utils'

import { CommandLabel } from '@/components/command-label'
import type { BenchWarning } from '@/features/jobs/board/board-submit-warnings'
import type {
  BenchCheck,
  BenchChecklistItem,
  BenchGateSummary,
} from './bench-model'

const CHECK_TEXT: Record<BenchCheck, string> = {
  ok: '✓',
  warning: '!',
  missing: '—',
}

const CHECK_WORD: Record<
  'environment' | 'standards',
  Record<BenchCheck, MessageDescriptor>
> = {
  environment: {
    ok: msg`registrado`,
    warning: msg`fora do limite`,
    missing: msg`não registrado`,
  },
  standards: {
    ok: msg`válidos`,
    warning: msg`com problema`,
    missing: msg`nenhum selecionado`,
  },
}

function CheckMark({ check }: { check: BenchCheck }) {
  return (
    <span
      aria-hidden
      className={cn(
        'ms-1 font-medium',
        check === 'ok' && STATUS_TONE.ok.text,
        check === 'warning' && STATUS_TONE.warning.text,
        check === 'missing' && 'text-muted-foreground',
      )}
    >
      {CHECK_TEXT[check]}
    </span>
  )
}

/**
 * "Pontos 9/11 · Ambiente ✓ · Padrões ✓ · 2 alertas": what the submit check
 * will look at. A button: it opens the checklist.
 */
function GateSummary({
  summary,
  onOpenChecklist,
}: {
  summary: BenchGateSummary
  onOpenChecklist: () => void
}) {
  const { progress, environment, standards, alertCount } = summary
  const progressLabel = progress.label === 'Pontos' ? t`Pontos` : t`Leituras`
  const { done, total } = progress
  const environmentWord = i18n._(CHECK_WORD.environment[environment])
  const standardsWord = i18n._(CHECK_WORD.standards[standards])
  const alerts = plural(alertCount, {
    0: '0 alertas',
    one: '# alerta',
    other: '# alertas',
  })
  return (
    <button
      type="button"
      onClick={onOpenChecklist}
      className="-mx-2 inline-flex min-h-9 shrink-0 flex-wrap items-center gap-x-4 gap-y-1 rounded-lg px-2 text-start text-sm outline-none transition-colors hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring max-sm:min-h-8 max-sm:flex-nowrap max-sm:gap-x-2 max-sm:text-xs"
      aria-label={t`Pendências do envio: ${progressLabel} ${done} de ${total}, ambiente ${environmentWord}, padrões ${standardsWord}, ${alerts}`}
    >
      <span className="whitespace-nowrap">
        {progressLabel}{' '}
        <span className="font-medium tabular-nums">
          {progress.done}/{progress.total}
        </span>
      </span>
      <span className="whitespace-nowrap">
        <Trans>Ambiente</Trans>
        <CheckMark check={environment} />
      </span>
      <span className="whitespace-nowrap">
        <Trans>Padrões</Trans>
        <CheckMark check={standards} />
      </span>
      {alertCount > 0 ? (
        <span
          className={cn(
            'whitespace-nowrap font-medium',
            STATUS_TONE.warning.text,
          )}
        >
          {alerts}
        </span>
      ) : null}
    </button>
  )
}

/** The "Falta: …" line the gated submit is described by. */
const SUBMIT_GAPS_ID = 'bench-submit-gaps'

/**
 * "Enviar para revisão". While the gate fails the real submit stays disabled
 * (and `inert`: out of the accessibility tree and of hit testing), and one
 * control takes its place over it: a link named by the button's own visible
 * text first ("Enviar para revisão: ver o que falta", WCAG 2.5.3), described
 * by the "Falta: …" line, that opens the checklist. Screen readers and voice
 * control meet one control with the visible name; pointer, keyboard and voice
 * all reach the checklist; nothing submits.
 *
 * It is a link, not a second button, because REQ-P112-2 finds the real
 * submit as the only button named "Enviar para revisão" and asserts its
 * `disabled` attribute; it points at the "Falta: …" line it explains.
 */
function SubmitControl({
  canSubmit,
  isSubmitting,
  onSubmit,
  onOpenChecklist,
  recordCode,
}: {
  /** The calibration's number, named after the verb (spec X4). */
  recordCode?: string | null
  canSubmit: boolean
  isSubmitting: boolean
  onSubmit: () => void
  onOpenChecklist: () => void
}) {
  const gated = !canSubmit && !isSubmitting
  return (
    <span className="relative inline-flex max-sm:min-w-0 max-sm:flex-1">
      <Button
        className="w-full"
        onClick={() => onSubmit()}
        disabled={isSubmitting || !canSubmit}
        loading={isSubmitting}
        inert={gated}
      >
        <SendIcon />
        <CommandLabel label={t`Enviar para revisão`} object={recordCode} />
      </Button>
      {gated ? (
        <a
          href={`#${SUBMIT_GAPS_ID}`}
          aria-haspopup="dialog"
          aria-describedby={SUBMIT_GAPS_ID}
          onClick={(event) => {
            event.preventDefault()
            onOpenChecklist()
          }}
          className="absolute inset-0 cursor-pointer rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1 focus-visible:ring-offset-background"
        >
          {/* Starts with the verb every width shows (the code drops on a
              phone), so voice control finds it by "Enviar para revisão". */}
          <span className="sr-only">
            <Trans>Enviar para revisão: ver o que falta</Trans>
          </span>
        </a>
      ) : null}
    </span>
  )
}

/**
 * The bench's bottom bar: the gating summary, the point-by-point thumb bar,
 * and the commands. "Enviar para revisão" runs the submit when the gate
 * passes; with gaps it stays closed and pressing it opens the checklist of
 * what blocks it (the summary opens the same list), never a silent disable.
 * On a phone it is two short rows: the summary with what is missing, then
 * the point arrows, the submit and a menu with the save and the result.
 */
export function BenchGateBar({
  summary,
  isEditable,
  canSubmit,
  blockedReason,
  saveDisabled,
  isSaving,
  isSubmitting,
  onSave,
  onSubmit,
  onOpenChecklist,
  pointNav,
  onOpenResult,
  recordCode,
}: {
  /** The calibration's number: the submit reads "Enviar para revisão CAL-…". */
  recordCode?: string | null
  summary: BenchGateSummary
  isEditable: boolean
  canSubmit: boolean
  blockedReason: string | null
  saveDisabled: boolean
  isSaving: boolean
  isSubmitting: boolean
  onSave: () => void
  onSubmit: () => void
  onOpenChecklist: () => void
  /** Present when the worksheet has points to step through. */
  pointNav: {
    onPrevious: (() => void) | null
    onNext: (() => void) | null
  } | null
  /** Under `lg`: opens the result rail as a bottom sheet. */
  onOpenResult: (() => void) | null
}) {
  const gated = isEditable && !canSubmit && !isSubmitting
  const hasMenu = isEditable || onOpenResult !== null
  const gaps = blockedReason ?? t`há itens pendentes`
  return (
    <div className="flex w-full flex-wrap items-center gap-x-4 gap-y-2">
      <div className="flex min-w-0 flex-1 flex-col gap-0.5 max-lg:basis-full max-sm:flex-row max-sm:items-center max-sm:gap-2">
        <GateSummary summary={summary} onOpenChecklist={onOpenChecklist} />
        {gated ? (
          <p
            id={SUBMIT_GAPS_ID}
            title={t`Falta: ${gaps}`}
            className="text-pretty text-muted-foreground text-xs max-sm:min-w-0 max-sm:truncate"
          >
            {t`Falta: ${gaps}`}
          </p>
        ) : null}
      </div>

      <div className="flex items-center gap-2 max-lg:basis-full pointer-coarse:*:min-h-11">
        {pointNav ? (
          <>
            <Button
              variant="outline"
              aria-label={t`Ponto anterior`}
              className="max-sm:w-11 max-sm:px-0"
              disabled={!pointNav.onPrevious}
              onClick={() => pointNav.onPrevious?.()}
            >
              <ChevronLeftIcon />
              <span className="max-sm:hidden">
                <Trans>Ponto anterior</Trans>
              </span>
            </Button>
            <Button
              variant="outline"
              aria-label={t`Próximo ponto`}
              className="max-sm:w-11 max-sm:px-0"
              disabled={!pointNav.onNext}
              onClick={() => pointNav.onNext?.()}
            >
              <span className="max-sm:hidden">
                <Trans>Próximo ponto</Trans>
              </span>
              <ChevronRightIcon />
            </Button>
          </>
        ) : null}
        {onOpenResult ? (
          <Button
            variant="outline"
            className="max-sm:hidden lg:hidden"
            onClick={() => onOpenResult()}
          >
            <ChartLineIcon />
            <Trans>Resultado</Trans>
          </Button>
        ) : null}
        {isEditable ? (
          <>
            <Button
              variant="outline"
              aria-label={t`Salvar rascunho`}
              className="max-sm:hidden sm:ms-auto lg:ms-0"
              loading={isSaving}
              disabled={saveDisabled || isSubmitting}
              onClick={() => onSave()}
            >
              <SaveIcon />
              <Trans>Salvar rascunho</Trans>
            </Button>
            <SubmitControl
              canSubmit={canSubmit}
              isSubmitting={isSubmitting}
              onSubmit={onSubmit}
              onOpenChecklist={onOpenChecklist}
              recordCode={recordCode}
            />
          </>
        ) : (
          <p className="text-muted-foreground text-sm max-sm:min-w-0 max-sm:flex-1">
            <Trans>Somente leitura neste status.</Trans>
          </p>
        )}
        {hasMenu ? (
          <Menu>
            <MenuTrigger
              render={
                <Button
                  variant="outline"
                  aria-label={t`Mais ações`}
                  className="w-11 px-0 sm:hidden"
                />
              }
            >
              <EllipsisIcon />
            </MenuTrigger>
            <MenuPopup align="end" side="top">
              {isEditable ? (
                <MenuItem
                  disabled={saveDisabled || isSubmitting || isSaving}
                  onClick={() => onSave()}
                >
                  <SaveIcon />
                  {isSaving ? t`Salvando…` : t`Salvar rascunho`}
                </MenuItem>
              ) : null}
              {onOpenResult ? (
                <MenuItem onClick={() => onOpenResult()}>
                  <ChartLineIcon />
                  <Trans>Resultado do ponto</Trans>
                </MenuItem>
              ) : null}
            </MenuPopup>
          </Menu>
        ) : null}
      </div>
    </div>
  )
}

function ChecklistRow({
  item,
  tone,
  onJump,
}: {
  item: BenchChecklistItem
  tone: 'critical' | 'warning' | 'neutral'
  onJump: (item: BenchChecklistItem) => void
}) {
  return (
    <li>
      <button
        type="button"
        onClick={() => onJump(item)}
        className="grid w-full grid-cols-[1rem_minmax(0,1fr)_auto] items-start gap-3 rounded-lg px-2 py-2 text-start outline-none transition-colors hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring"
      >
        <TriangleAlertIcon
          aria-hidden
          className={cn(
            'mt-0.5 size-4',
            tone === 'critical' && STATUS_TONE.critical.text,
            tone === 'warning' && STATUS_TONE.warning.text,
            tone === 'neutral' && 'text-muted-foreground',
          )}
        />
        <span className="min-w-0">
          <span className="block text-sm">{item.label}</span>
          {item.detail ? (
            <span className="block text-muted-foreground text-xs">
              {item.detail}
            </span>
          ) : null}
        </span>
        <span className="text-muted-foreground text-xs">
          <Trans>Ir</Trans>
        </span>
      </button>
    </li>
  )
}

/**
 * What blocks "Enviar para revisão", one line per gap; each line jumps to its
 * cell or step. Below them, the alerts the bench counts (they do not block)
 * and the points still incomplete.
 */
export function BenchSubmitChecklist({
  open,
  onOpenChange,
  blockers,
  refusals,
  incompletePoints,
  alerts,
  progress,
  onJump,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  blockers: BenchChecklistItem[]
  /** Items the server will refuse (a standard no longer valid). */
  refusals: BenchChecklistItem[]
  incompletePoints: BenchChecklistItem[]
  alerts: BenchWarning[]
  progress: { done: number; total: number }
  onJump: (item: BenchChecklistItem) => void
}) {
  const ready = blockers.length === 0 && refusals.length === 0
  const { done, total } = progress
  // A jump runs once the dialog has closed, and the dialog then leaves the
  // focus where the jump put it instead of on the button that opened it.
  const pendingJump = useRef<BenchChecklistItem | null>(null)
  const jump = (item: BenchChecklistItem) => {
    pendingJump.current = item
    onOpenChange(false)
  }
  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      onOpenChangeComplete={(isOpen) => {
        const item = pendingJump.current
        if (isOpen || !item) return
        pendingJump.current = null
        onJump(item)
      }}
    >
      <DialogPopup finalFocus={() => pendingJump.current === null}>
        <DialogHeader>
          <DialogTitle>
            {ready ? t`Pronto para enviar` : t`O que falta para enviar`}
          </DialogTitle>
          <DialogDescription>
            <Trans>
              <span className="tabular-nums">
                {done} de {total}
              </span>{' '}
              itens obrigatórios prontos (data, local e leituras obrigatórias).
            </Trans>
          </DialogDescription>
        </DialogHeader>
        <DialogPanel className="flex flex-col gap-5">
          {ready ? (
            <p className="flex items-center gap-2 text-sm">
              <CircleCheckIcon
                aria-hidden
                className={cn('size-4', STATUS_TONE.ok.text)}
              />
              <Trans>Nada impede o envio.</Trans>
            </p>
          ) : null}
          {blockers.length > 0 ? (
            <ChecklistGroup title={t`Impedem o envio`}>
              {blockers.map((item) => (
                <ChecklistRow
                  key={item.id}
                  item={item}
                  tone="critical"
                  onJump={jump}
                />
              ))}
            </ChecklistGroup>
          ) : null}
          {refusals.length > 0 ? (
            <ChecklistGroup title={t`O envio será recusado`}>
              {refusals.map((item) => (
                <ChecklistRow
                  key={item.id}
                  item={item}
                  tone="critical"
                  onJump={jump}
                />
              ))}
            </ChecklistGroup>
          ) : null}
          {incompletePoints.length > 0 ? (
            <ChecklistGroup title={t`Pontos incompletos`}>
              {incompletePoints.map((item) => (
                <ChecklistRow
                  key={item.id}
                  item={item}
                  tone="neutral"
                  onJump={jump}
                />
              ))}
            </ChecklistGroup>
          ) : null}
          {alerts.length > 0 ? (
            <ChecklistGroup title={t`Alertas (não impedem o envio)`}>
              {alerts.map((alert) => (
                <li
                  key={alert.id}
                  className="grid grid-cols-[1rem_minmax(0,1fr)] gap-3 px-2 py-1.5 text-sm"
                >
                  <TriangleAlertIcon
                    aria-hidden
                    className={cn('mt-0.5 size-4', STATUS_TONE.warning.text)}
                  />
                  <span className="text-pretty">{alert.message}</span>
                </li>
              ))}
            </ChecklistGroup>
          ) : null}
        </DialogPanel>
        <DialogFooter>
          <DialogClose render={<Button variant="outline" />}>
            <Trans>Fechar</Trans>
          </DialogClose>
        </DialogFooter>
      </DialogPopup>
    </Dialog>
  )
}

function ChecklistGroup({
  title,
  children,
}: {
  title: string
  children: ReactNode
}) {
  return (
    <section aria-label={title} className="flex flex-col gap-1">
      <h3 className="px-2 text-label text-muted-foreground">{title}</h3>
      <ul className="flex flex-col">{children}</ul>
    </section>
  )
}
