import type { ReactNode } from 'react'
import { CircleCheckIcon, type LucideIcon } from 'lucide-react'
import { t } from '@lingui/core/macro'

import { cn } from '@calibra-facil/ui/utils'

/**
 * Compact read-only metric. Numbers use tabular-nums so live counters and
 * dates never cause horizontal jitter when they update.
 */
export function MetricTile({
  hint,
  label,
  tone = 'default',
  value,
}: {
  hint?: string
  label: string
  tone?: 'default' | 'positive' | 'warning'
  value: ReactNode
}) {
  return (
    <div className="rounded-lg bg-muted/40 p-3 ring-1 ring-inset ring-border/60">
      <p className="text-[0.65rem] font-medium uppercase tracking-wide text-muted-foreground">
        {label}
      </p>
      <p
        className={cn(
          'mt-1.5 text-sm font-semibold tabular-nums text-foreground',
          tone === 'positive' && 'text-success-foreground',
          tone === 'warning' && 'text-warning-foreground',
        )}
      >
        {value}
      </p>
      {hint ? (
        <p
          className="mt-0.5 truncate text-xs text-muted-foreground"
          title={hint}
        >
          {hint}
        </p>
      ) : null}
    </div>
  )
}

export function SectionTitle({
  description,
  icon: Icon,
  title,
}: {
  description?: string
  icon?: LucideIcon
  title: string
}) {
  return (
    <div className="flex items-start gap-2.5">
      {Icon ? (
        <span className="mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-md bg-muted text-muted-foreground ring-1 ring-inset ring-border/60">
          <Icon className="size-4" />
        </span>
      ) : null}
      <div className="space-y-0.5">
        <p className="text-sm font-semibold leading-none text-foreground">
          {title}
        </p>
        {description ? (
          <p className="text-xs text-pretty text-muted-foreground">
            {description}
          </p>
        ) : null}
      </div>
    </div>
  )
}

export function ChecklistRow({
  done,
  help,
  label,
}: {
  done: boolean
  help: string
  label: string
}) {
  return (
    <div className="flex items-start gap-2.5 py-2">
      <span
        className={cn(
          'mt-0.5 flex size-4 shrink-0 items-center justify-center rounded-full',
          done
            ? 'text-success'
            : 'border border-dashed border-muted-foreground/40 text-transparent',
        )}
      >
        {done ? <CircleCheckIcon className="size-4" /> : null}
      </span>
      <div className="min-w-0 space-y-0.5">
        <p
          className={cn(
            'text-sm leading-none',
            done ? 'text-foreground' : 'font-medium text-foreground',
          )}
        >
          {label}
        </p>
        <p className="text-xs text-pretty text-muted-foreground">{help}</p>
      </div>
    </div>
  )
}

/** Pulsing presence indicator for connection state. */
export function LiveDot({ active }: { active: boolean }) {
  return (
    <span className="relative flex size-2">
      {active ? (
        <span className="absolute inline-flex size-full animate-ping rounded-full bg-success opacity-60 motion-reduce:animate-none" />
      ) : null}
      <span
        className={cn(
          'relative inline-flex size-2 rounded-full',
          active ? 'bg-success' : 'bg-muted-foreground/50',
        )}
      />
    </span>
  )
}

/**
 * Omie's logo: its own symbol (the "o" with the play triangle, from Omie's
 * favicon.svg) with "mie" traced from the logo on its sign-in page, the only
 * public file of the wordmark. Shown to identify the integration, like Conta
 * Azul's.
 */
export function OmieLogo({ className }: { className?: string }) {
  return (
    <span
      className={cn(
        'inline-flex h-11 shrink-0 items-center justify-center rounded-xl bg-white px-4 shadow-xs ring-1 ring-black/5',
        className,
      )}
    >
      <img
        src="/integrations/omie.svg"
        alt={t`Omie`}
        className="h-5 w-auto select-none"
        draggable={false}
      />
    </span>
  )
}

export function ContaAzulLogo({ className }: { className?: string }) {
  return (
    <span
      className={cn(
        'inline-flex h-11 shrink-0 items-center justify-center rounded-xl bg-white px-4 shadow-xs ring-1 ring-black/5',
        className,
      )}
    >
      <img
        src="/integrations/conta-azul.svg"
        alt={t`Conta Azul`}
        className="h-5 w-auto select-none"
        draggable={false}
      />
    </span>
  )
}
