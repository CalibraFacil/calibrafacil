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
import type { EmptyState } from '@calibra-facil/ui/empty'
import { FormActions } from '@calibra-facil/ui/form-actions'
import type { FormSection } from '@calibra-facil/ui/form-section'
import { Fieldset, FieldsetLegend } from '@calibra-facil/ui/fieldset'
import { PageHeader, type PageHeaderProps } from '@calibra-facil/ui/page-header'
import { cn } from '@calibra-facil/ui/utils'

export function SettingsPage({
  children,
  className,
  embedded = false,
  ...header
}: PageHeaderProps & {
  children?: ReactNode
  embedded?: boolean
}) {
  return (
    <div className={cn('flex min-w-0 flex-col gap-6', className)}>
      {embedded ? (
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

export function SettingsSection({
  title,
  description,
  disabled,
  className,
  children,
  ...props
}: ComponentProps<typeof FormSection>) {
  return (
    <Fieldset
      data-slot="settings-section"
      {...props}
      render={<fieldset disabled={disabled} />}
      disabled={disabled}
      className={cn(
        'flex min-w-0 scroll-mt-16 flex-col gap-3 py-4 md:scroll-mt-4',
        className,
      )}
    >
      <div className="flex min-w-0 flex-col gap-0.5">
        <FieldsetLegend className="font-semibold text-sm">
          {title}
        </FieldsetLegend>
        {description ? (
          <p className="text-pretty text-muted-foreground text-sm">
            {description}
          </p>
        ) : null}
      </div>
      <div className="flex min-w-0 flex-col gap-5">{children}</div>
    </Fieldset>
  )
}

export function SettingsFormCard({
  className,
  ...props
}: ComponentProps<'div'>) {
  return (
    <div
      className={cn(
        'flex min-w-0 flex-col gap-5 rounded-xl border bg-card p-4 @lg:p-5',
        className,
      )}
      {...props}
    />
  )
}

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

const UNSAVED_STATUS = msg`Alterações não salvas`

export function useSavedAt() {
  const [savedAt, setSavedAt] = useState<Date | null>(null)
  return [savedAt, () => setSavedAt(new Date())] as const
}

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

export function keepFocusWhenDisabled(off: boolean, loading = false) {
  return {
    disabled: off,
    focusableWhenDisabled: true,
    'aria-disabled': off || loading || undefined,
    className: off ? 'pointer-events-none opacity-64' : undefined,
  } as const
}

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
  submitDisabled?: boolean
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
  actionsClassName?: string
  className?: string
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

export function SettingsEmpty({
  titleAs: Heading = 'h2',
  title,
  description,
  actions,
  className,
}: Pick<
  ComponentProps<typeof EmptyState>,
  'title' | 'description' | 'actions' | 'className'
> & { titleAs?: 'h2' | 'h3' | 'h4' }) {
  return (
    <div
      data-slot="settings-empty"
      className={cn(
        '@container/settings flex flex-wrap items-center justify-between gap-x-6 gap-y-3 rounded-xl border bg-card px-4 py-3.5',
        className,
      )}
    >
      <div className="min-w-0 flex-1 basis-64 space-y-0.5">
        <Heading className="font-medium text-sm">{title}</Heading>
        {description ? (
          <p className="text-pretty text-muted-foreground text-sm">
            {description}
          </p>
        ) : null}
      </div>
      {actions ? (
        <div className="flex shrink-0 flex-wrap items-center gap-2">
          {actions}
        </div>
      ) : null}
    </div>
  )
}

export function errorStatus(error: unknown): number | null {
  if (typeof error !== 'object' || error === null) return null
  const status: unknown = Reflect.get(error, 'status')
  return typeof status === 'number' ? status : null
}

export function SettingsLoadError({
  error,
  what,
  onRetry,
  retrying = false,
}: {
  error: unknown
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
