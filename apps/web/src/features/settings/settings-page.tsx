import { i18n } from '@lingui/core'
import { useState, type ComponentProps, type ReactNode } from 'react'

import { CheckIcon, CircleAlertIcon, LockIcon } from 'lucide-react'
import { msg, t } from '@lingui/core/macro'
import { Trans } from '@lingui/react/macro'

import { formatInstant } from '@calibra-facil/shared/format'
import { STATUS_TONE } from '@calibra-facil/ui/status-tone'

import {
  Alert,
  AlertAction,
  AlertDescription,
  AlertTitle,
} from '@calibra-facil/ui/alert'
import { Button } from '@calibra-facil/ui/button'
import { EmptyState } from '@calibra-facil/ui/empty'
import { FormActions } from '@calibra-facil/ui/form-actions'
import { FormSection } from '@calibra-facil/ui/form-section'
import { PageHeader, type PageHeaderProps } from '@calibra-facil/ui/page-header'
import { cn } from '@calibra-facil/ui/utils'

/**
 * The shared frame of every settings page: the page header (title, status
 * adornment, one primary action) over the page body. The settings layout owns
 * the sub-nav and the container the sections measure themselves against.
 */
export function SettingsPage({
  children,
  className,
  embedded = false,
  ...header
}: PageHeaderProps & {
  children?: ReactNode
  /**
   * The page is hosted by another one that owns the header (the finance
   * automation hub): the body renders without its own `PageHeader`, so there
   * is a single `h1` and a single primary action on screen.
   */
  embedded?: boolean
}) {
  return (
    <div className={cn('flex min-w-0 flex-col gap-6', className)}>
      {embedded ? (
        // The host owns the header, but the counts the header would show stay.
        header.meta && header.meta.length > 0 ? (
          <p className="text-muted-foreground text-sm tabular-nums">
            {header.meta.map((item) => item.label).join(' · ')}
          </p>
        ) : null
      ) : (
        <PageHeader {...header} />
      )}
      {children}
    </div>
  )
}

/**
 * `FormSection` sized to the settings column instead of the viewport: the
 * sub-nav (or its select) already takes part of the screen, so the
 * title/fields split only happens once the column itself (a container query on
 * the layout) is wide enough, and the title stacks above the fields otherwise.
 */
export function SettingsSection({
  className,
  ...props
}: ComponentProps<typeof FormSection>) {
  return (
    <FormSection
      {...props}
      className={cn(
        // `scroll-mt-*`: a settings-search result lands on the section's top
        // (below the phone's 48px sticky bar).
        'scroll-mt-16 md:scroll-mt-4 lg:grid-cols-1 @3xl:grid-cols-[minmax(0,13rem)_minmax(0,1fr)]',
        className,
      )}
    />
  )
}

/**
 * `FormRow` for the settings column: two (or three) fields side by side once
 * the column itself has room for them, whatever the viewport is. The ui
 * `FormRow` measures the viewport (`sm:`), which leaves a 14rem field column
 * on a tablet where the app sidebar takes its share.
 */
export function SettingsFormRow({
  columns = 2,
  className,
  ...props
}: ComponentProps<'div'> & { columns?: 2 | 3 }) {
  return (
    <div
      data-slot="form-row"
      {...props}
      className={cn(
        'grid min-w-0 gap-5',
        columns === 3 ? '@xl:grid-cols-3' : '@lg:grid-cols-2',
        className,
      )}
    />
  )
}

/** The "Alterações não salvas" marker of a sticky save bar. */
const UNSAVED_STATUS = msg`Alterações não salvas`

/**
 * When a settings form last saved, for the save bar's "Salvo às 17:18". Call
 * `markSaved` from the mutation's `onSuccess`, once the server accepted the
 * change (never optimistically: these are regulated settings).
 */
export function useSavedAt() {
  const [savedAt, setSavedAt] = useState<Date | null>(null)
  return [savedAt, () => setSavedAt(new Date())] as const
}

/**
 * The status line left of the save buttons: "Alterações não salvas" with a
 * warning dot while the form differs from what is saved, "Salvo às 17:18"
 * (muted, with a check) after a save, and nothing in between. Editing again
 * after a save drops the "Salvo" line, and discarding does not bring it back.
 * The live region stays mounted so a screen reader hears the change.
 */
export function SaveStatus({
  dirty,
  savedAt,
}: {
  dirty: boolean
  savedAt: Date | null
}) {
  const [shownSavedAt, setShownSavedAt] = useState(savedAt)
  const [seenSavedAt, setSeenSavedAt] = useState(savedAt)
  const [wasDirty, setWasDirty] = useState(dirty)
  // Adjusted while rendering (no effect): a new save shows its time, the next
  // edit after it hides it.
  if (savedAt !== seenSavedAt) {
    setSeenSavedAt(savedAt)
    setShownSavedAt(savedAt)
  }
  if (dirty !== wasDirty) {
    setWasDirty(dirty)
    if (dirty && shownSavedAt) setShownSavedAt(null)
  }
  const savedTime = shownSavedAt ? formatInstant(shownSavedAt, 'time') : ''

  return (
    <span role="status" aria-live="polite" className="flex items-center gap-2">
      {dirty ? (
        <>
          <span
            aria-hidden
            className={cn(
              'size-1.5 shrink-0 rounded-full',
              STATUS_TONE.warning.dot,
            )}
          />
          {i18n._(UNSAVED_STATUS)}
        </>
      ) : shownSavedAt ? (
        <>
          <CheckIcon
            aria-hidden
            className={cn('size-4 shrink-0', STATUS_TONE.ok.icon)}
          />
          <span className="tabular-nums">{t`Salvo às ${savedTime}`}</span>
        </>
      ) : null}
    </span>
  )
}

/**
 * Props for a button that looks and announces as disabled but keeps focus
 * (Base UI's `focusableWhenDisabled`). `ui/Button` styles `:disabled` only and
 * sets `aria-disabled` itself from `loading`, so neither the dimming nor the
 * announcement comes for free when the button is not natively disabled.
 */
export function keepFocusWhenDisabled(off: boolean, loading = false) {
  return {
    disabled: off,
    focusableWhenDisabled: true,
    'aria-disabled': off || loading || undefined,
    className: off ? 'pointer-events-none opacity-64' : undefined,
  } as const
}

/**
 * The sticky save bar of a settings form. "Descartar" stays mounted and only
 * disables when the form is clean (`FormActions` drops its cancel button when
 * `onCancel` is absent): discarding the last change must not unmount the
 * button that has focus.
 */
export function SettingsFormActions({
  dirty,
  pending,
  onDiscard,
  submitLabel,
  submitDisabled = false,
  savedAt = null,
}: {
  dirty: boolean
  pending: boolean
  onDiscard: () => void
  submitLabel: string
  /** Extra reasons not to save (an upload in flight). */
  submitDisabled?: boolean
  /** When the last save landed (`useSavedAt`), for "Salvo às 17:18". */
  savedAt?: Date | null
}) {
  return (
    <FormActions status={<SaveStatus dirty={dirty} savedAt={savedAt} />}>
      <Button
        type="button"
        variant="ghost"
        onClick={onDiscard}
        {...keepFocusWhenDisabled(!dirty || pending)}
        className={cn(
          'max-sm:flex-1',
          keepFocusWhenDisabled(!dirty || pending).className,
        )}
      >
        {t`Descartar`}
      </Button>
      <Button
        type="submit"
        loading={pending}
        {...keepFocusWhenDisabled(!dirty || submitDisabled, pending)}
        className={cn(
          'max-sm:flex-1',
          keepFocusWhenDisabled(!dirty || submitDisabled).className,
        )}
      >
        {submitLabel}
      </Button>
    </FormActions>
  )
}

/** A bordered list of rows (sessions, units, members, certificates…). */
export function RowList({ className, ...props }: ComponentProps<'ul'>) {
  return (
    <ul
      className={cn(
        'divide-y overflow-hidden rounded-xl border bg-card',
        className,
      )}
      {...props}
    />
  )
}

/**
 * One row of a `RowList`: optional leading media, a title line (with badges),
 * a muted subtitle and the row's actions on the right. Wraps on a phone.
 */
export function SettingsRow({
  media,
  title,
  badges,
  subtitle,
  actions,
  actionsClassName,
  className,
  children,
  'data-testid': testId,
}: {
  'data-testid'?: string
  media?: ReactNode
  title: ReactNode
  badges?: ReactNode
  subtitle?: ReactNode
  actions?: ReactNode
  /** Extra classes for the actions block (a select that should fill the row on a phone). */
  actionsClassName?: string
  className?: string
  /** Full-width content under the row (editors, details). */
  children?: ReactNode
}) {
  return (
    <li data-testid={testId} className={cn('px-4 py-3.5', className)}>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
        {media}
        <div className="min-w-44 flex-1">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <span className="min-w-0 break-words font-medium text-sm">
              {title}
            </span>
            {badges}
          </div>
          {subtitle ? (
            <div className="mt-0.5 text-muted-foreground text-xs tabular-nums">
              {subtitle}
            </div>
          ) : null}
        </div>
        {actions ? (
          <div
            className={cn(
              // `max-w-full`: a wide control (a select) wraps to its own line
              // on a phone instead of being clipped by the row.
              'flex min-w-0 max-w-full shrink-0 flex-wrap items-center gap-2',
              actionsClassName,
            )}
          >
            {actions}
          </div>
        ) : null}
      </div>
      {children}
    </li>
  )
}

/**
 * An empty state sitting on the card surface, as the list patterns ask. The
 * title is an `h2` (these sit directly under the page's `h1`).
 */
export function SettingsEmpty({
  titleAs = 'h2',
  ...props
}: ComponentProps<typeof EmptyState>) {
  return (
    <div className="rounded-xl border bg-card">
      <EmptyState size="sm" titleAs={titleAs} {...props} />
    </div>
  )
}

/** The HTTP status a failed request carried (`CalibraApiError.status`), if any. */
export function errorStatus(error: unknown): number | null {
  if (typeof error !== 'object' || error === null) return null
  const status: unknown = Reflect.get(error, 'status')
  return typeof status === 'number' ? status : null
}

/**
 * What a settings section shows when its data could not be loaded, instead of
 * an empty state that would claim something about the laboratory ("sem
 * limites", "nenhuma exceção") the page never actually read. A 403 is not a
 * fault to retry: the person may not see this setting, so it says so.
 */
export function SettingsLoadError({
  error,
  what,
  onRetry,
  retrying = false,
}: {
  error: unknown
  /** What failed to load, after "carregar" ("os limites ambientais"). */
  what: string
  onRetry: () => void
  retrying?: boolean
}) {
  if (errorStatus(error) === 403) {
    return (
      <Alert variant="info">
        <LockIcon aria-hidden />
        <AlertTitle>{t`Sem acesso`}</AlertTitle>
        <AlertDescription>
          <Trans>
            Sua função não permite consultar {what}. Peça a um administrador da
            organização.
          </Trans>
        </AlertDescription>
      </Alert>
    )
  }
  return (
    <Alert variant="error">
      <CircleAlertIcon aria-hidden />
      <AlertTitle>{t`Não foi possível carregar ${what}`}</AlertTitle>
      <AlertDescription>
        {(errorStatus(error) ?? 0) >= 500
          ? t`O servidor não respondeu como esperado. Tente de novo em instantes. Nada foi alterado.`
          : t`Verifique a conexão e tente de novo. Nada foi alterado.`}
      </AlertDescription>
      <AlertAction>
        <Button
          variant="outline"
          size="sm"
          loading={retrying}
          onClick={onRetry}
        >
          {t`Tentar novamente`}
        </Button>
      </AlertAction>
    </Alert>
  )
}
