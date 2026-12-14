import { t } from '@lingui/core/macro'
import { Link } from '@tanstack/react-router'
import { ArrowRightIcon, TriangleAlertIcon } from 'lucide-react'
import { useRef, type ReactNode } from 'react'
import type { NfseDocument } from '@calibra-facil/contracts'
import {
  NFSE_ENVIRONMENT_LABELS,
  type NfseEnvironment,
} from '@calibra-facil/schemas'
import { Badge } from '@calibra-facil/ui/badge'
import { Spinner } from '@calibra-facil/ui/spinner'
import { StageTracker } from '@calibra-facil/ui/stage-tracker'
import { STATUS_TONE } from '@calibra-facil/ui/status-tone'
import { cn } from '@calibra-facil/ui/utils'

import { CopyButton } from '@/shared/copy-button'

import {
  blockerFix,
  blockerFixLabel,
  formatAccessKey,
  sendStages,
  textLength,
  type BlockerFix,
} from './forms'

export function EnvironmentBadge({
  environment,
}: {
  environment: NfseEnvironment
}) {
  return (
    <Badge variant={environment === 'production' ? 'outline' : 'warning'}>
      {NFSE_ENVIRONMENT_LABELS[environment]}
    </Badge>
  )
}

export function EnvironmentLine({
  environment,
  className,
}: {
  environment: NfseEnvironment
  className?: string
}) {
  const production = environment === 'production'
  return (
    <p
      data-slot="nfse-environment"
      data-environment={environment}
      className={cn(
        'flex flex-wrap items-center gap-x-2 gap-y-1 text-sm',
        production ? STATUS_TONE.warning.text : 'text-muted-foreground',
        className,
      )}
    >
      <Badge variant={production ? 'warning' : 'info'}>
        {NFSE_ENVIRONMENT_LABELS[environment]}
      </Badge>
      <span>
        {production
          ? t`Esta nota tem valor fiscal.`
          : t`Ambiente de testes do sistema nacional: a nota não tem valor fiscal.`}
      </span>
    </p>
  )
}

export type FlowStep = 'prepare' | 'review' | 'send'

const FLOW_ORDER: FlowStep[] = ['prepare', 'review', 'send']

export function FlowSteps({
  current,
  done = false,
}: {
  current: FlowStep
  done?: boolean
}) {
  const at = FLOW_ORDER.indexOf(current)
  const labels: Record<FlowStep, string> = {
    prepare: t`Preparar`,
    review: t`Conferir`,
    send: t`Enviar`,
  }
  return (
    <StageTracker
      label={t`Etapas da emissão`}
      stages={FLOW_ORDER.map((step, index) => ({
        id: step,
        label: labels[step],
        state:
          index < at || (done && index === at)
            ? 'done'
            : index === at
              ? 'current'
              : 'todo',
      }))}
    />
  )
}

function FixLink({
  fix,
  customerId,
}: {
  fix: BlockerFix
  customerId?: number
}) {
  const className =
    'inline-flex w-fit items-center gap-1 rounded-sm text-link text-sm outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring'
  const content = (
    <>
      {blockerFixLabel(fix)}
      <ArrowRightIcon aria-hidden className="size-3.5" />
    </>
  )
  if (fix.kind === 'settings') {
    return (
      <Link to="/dashboard/settings/nfse" hash={fix.hash} className={className}>
        {content}
      </Link>
    )
  }
  if (fix.kind === 'national_issuer') {
    return (
      <a
        href={fix.href}
        target="_blank"
        rel="noopener noreferrer"
        className={className}
      >
        {content}
      </a>
    )
  }
  if (fix.kind === 'erp') {
    return (
      <Link to="/dashboard/finance/erp" className={className}>
        {content}
      </Link>
    )
  }
  if (customerId === undefined) return null
  return (
    <Link
      to="/dashboard/clients/$id"
      params={{ id: String(customerId) }}
      className={className}
    >
      {content}
    </Link>
  )
}

export function BlockerList({
  blockers,
  customerId,
  label,
}: {
  blockers: ReadonlyArray<{ code: string; message: string }>
  customerId?: number
  label: string
}) {
  return (
    <ul
      aria-label={label}
      data-slot="nfse-blockers"
      className="flex flex-col divide-y"
    >
      {blockers.map((blocker) => {
        const fix = blockerFix(blocker.code)
        return (
          <li
            key={blocker.code}
            data-blocker={blocker.code}
            className="flex min-w-0 items-start gap-2.5 py-2.5 first:pt-0 last:pb-0"
          >
            <TriangleAlertIcon
              aria-hidden
              className={cn('mt-0.5 size-4 shrink-0', STATUS_TONE.warning.icon)}
            />
            <div className="flex min-w-0 flex-col gap-1">
              <p className="text-pretty text-sm">{blocker.message}</p>
              {fix ? <FixLink fix={fix} customerId={customerId} /> : null}
            </div>
          </li>
        )
      })}
    </ul>
  )
}

export function AccessKeyRow({
  accessKey,
  label,
  className,
}: {
  accessKey: string
  label?: string
  className?: string
}) {
  const keyRef = useRef<HTMLSpanElement | null>(null)
  const subject = label ?? t`a chave de acesso`
  return (
    <div
      data-slot="nfse-access-key"
      className={cn(
        'flex min-w-0 items-center gap-1 rounded-lg border bg-muted/40 py-1 ps-2.5 pe-1',
        className,
      )}
    >
      <span
        ref={keyRef}
        className="min-w-0 flex-1 font-mono text-foreground text-xs tabular-nums leading-5 [overflow-wrap:anywhere]"
      >
        {formatAccessKey(accessKey)}
      </span>
      <CopyButton
        value={accessKey}
        subject={subject}
        selectOnFailure={keyRef}
        text={{ idle: t`Copiar`, done: t`Copiada` }}
      />
    </div>
  )
}

export function SendProgress({
  note,
  className,
}: {
  note: NfseDocument
  className?: string
}) {
  const stages = sendStages(note)
  const waiting = note.status === 'SENT' && !note.lastError
  return (
    <div
      data-slot="nfse-send-progress"
      className={cn('flex flex-col gap-2', className)}
    >
      <StageTracker
        variant="list"
        label={t`Andamento do envio`}
        stages={stages.map((stage) => ({
          id: stage.id,
          label: stage.label,
          detail: stage.detail,
          state: stage.state,
        }))}
      />
      {waiting ? (
        <p
          role="status"
          className="flex items-start gap-2 text-muted-foreground text-sm"
        >
          <Spinner aria-hidden className="mt-0.5 size-3.5 shrink-0" />
          <span>
            {t`Esta página atualiza sozinha. Você pode sair: o envio continua.`}
          </span>
        </p>
      ) : null}
    </div>
  )
}

export function RejectionList({
  rejections,
}: {
  rejections: NfseDocument['rejections']
}) {
  return (
    <ul
      data-slot="nfse-rejections"
      aria-label={t`Respostas do sistema nacional`}
      className="flex flex-col gap-2"
    >
      {rejections.map((rejection) => (
        <li
          key={`${rejection.code}-${rejection.message}`}
          className="flex min-w-0 items-start gap-2 text-sm"
        >
          {rejection.code ? (
            <Badge variant="error" className="mt-px font-mono">
              {rejection.code}
            </Badge>
          ) : null}
          <span className="min-w-0 text-pretty">{rejection.message}</span>
        </li>
      ))}
    </ul>
  )
}

export function CharCount({
  text,
  min,
  max,
}: {
  text: string
  min: number
  max: number
}) {
  const length = textLength(text)
  const missing = Math.max(0, min - length)
  return (
    <span
      data-slot="char-count"
      className={cn(
        'tabular-nums',
        length > max
          ? STATUS_TONE.critical.text
          : missing > 0
            ? 'text-muted-foreground'
            : STATUS_TONE.ok.text,
      )}
    >
      {missing > 0 && length > 0
        ? t`${length} de ${max} · faltam ${missing}`
        : t`${length} de ${max}`}
    </span>
  )
}

export function FactList({
  rows,
  className,
}: {
  rows: ReadonlyArray<{ label: string; value: ReactNode }>
  className?: string
}) {
  return (
    <dl
      className={cn(
        'grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-1.5 text-sm',
        className,
      )}
    >
      {rows.map((row) => (
        <div key={row.label} className="contents">
          <dt className="text-muted-foreground">{row.label}</dt>
          <dd className="min-w-0 break-words text-end">{row.value}</dd>
        </div>
      ))}
    </dl>
  )
}
