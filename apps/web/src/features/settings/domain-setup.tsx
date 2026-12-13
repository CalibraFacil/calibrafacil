import type { ReactNode } from 'react'
import { CircleCheckIcon } from 'lucide-react'
import { t } from '@lingui/core/macro'
import type { SignalTone } from '@calibra-facil/shared/status-vocabulary'
import { StatusBadge } from '@calibra-facil/ui/status-badge'
import { cn } from '@calibra-facil/ui/utils'

import { CopyButton } from '@/shared/copy-button'

export type DnsRecordView = {
  type: string
  name: string
  value: string
  priority?: string
  /** The provider's per-record state, when it reports one. */
  status?: string
}

const RECORD_STATUS = (): Record<
  string,
  { label: string; tone: SignalTone }
> => ({
  verified: { label: t`Verificado`, tone: 'ok' },
  pending: { label: t`Pendente`, tone: 'warning' },
  not_started: { label: t`Não verificado`, tone: 'neutral' },
  failed: { label: t`Falhou`, tone: 'critical' },
  temporary_failure: { label: t`Falha temporária`, tone: 'warning' },
})

function recordStatus(status: string | undefined) {
  if (!status) return null
  return RECORD_STATUS()[status] ?? { label: status, tone: 'neutral' as const }
}

function RecordField({
  label,
  value,
  copySubject,
  className,
}: {
  label: string
  value: string
  /** What the copy button copies, naming the record. */
  copySubject: string
  className?: string
}) {
  return (
    <div className={cn('min-w-0', className)}>
      <p className="text-muted-foreground text-xs">{label}</p>
      <div className="flex items-start gap-1">
        <p className="min-w-0 break-all font-mono text-xs leading-5 select-all">
          {value || '—'}
        </p>
        {value ? <CopyButton value={value} subject={copySubject} /> : null}
      </div>
    </div>
  )
}

/**
 * DNS records to publish, one block per record with a copy button on the host
 * and on the value (each named after its record). The values are shown exactly
 * as the provider returned them: never reformatted.
 */
export function DnsRecordList({
  records,
  'aria-label': ariaLabel = t`Registros DNS`,
}: {
  records: ReadonlyArray<DnsRecordView>
  'aria-label'?: string
}) {
  return (
    <ul
      aria-label={ariaLabel}
      className="divide-y overflow-hidden rounded-xl border bg-card"
    >
      {records.map((record) => {
        const status = recordStatus(record.status)
        const recordType = record.type
        const recordName = record.name
        const recordPriority = record.priority ?? ''
        return (
          <li
            key={`${record.type}-${record.name}-${record.value}`}
            className="grid gap-x-4 gap-y-2 px-4 py-3 @xl:grid-cols-[7.5rem_minmax(0,1fr)_minmax(0,1.4fr)]"
          >
            <div className="flex flex-wrap items-start gap-2 @xl:flex-col">
              <span className="rounded-md bg-muted px-1.5 py-0.5 font-mono font-semibold text-xs">
                {record.type}
              </span>
              {status ? (
                <StatusBadge tone={status.tone}>{status.label}</StatusBadge>
              ) : null}
            </div>
            <RecordField
              label={t`Nome (host)`}
              value={record.name}
              copySubject={t`o nome do registro ${recordType} (${recordName})`}
            />
            <RecordField
              label={
                record.priority
                  ? t`Valor · prioridade ${recordPriority}`
                  : t({ message: 'Valor', context: 'DNS record value' })
              }
              value={record.value}
              copySubject={t`o valor do registro ${recordType} (${recordName})`}
            />
          </li>
        )
      })}
    </ul>
  )
}

export type SetupStep = {
  id: string
  title: ReactNode
  description?: ReactNode
  state: 'done' | 'current' | 'todo'
}

/**
 * The steps of a multi-step setup, top to bottom: done steps carry a check,
 * the current one is filled with the brand colour, the rest are quiet.
 */
export function SetupSteps({
  steps,
  'aria-label': ariaLabel = t`Etapas da configuração`,
}: {
  steps: ReadonlyArray<SetupStep>
  'aria-label'?: string
}) {
  return (
    <ol aria-label={ariaLabel} className="flex flex-col">
      {steps.map((step, index) => (
        <li
          key={step.id}
          aria-current={step.state === 'current' ? 'step' : undefined}
          className="relative flex gap-3 pb-5 last:pb-0"
        >
          {index < steps.length - 1 ? (
            <span
              aria-hidden
              className={cn(
                'absolute start-[0.6875rem] top-6 bottom-0 w-px',
                step.state === 'done' ? 'bg-success/48' : 'bg-border',
              )}
            />
          ) : null}
          <span
            className={cn(
              'relative z-10 flex size-6 shrink-0 items-center justify-center rounded-full font-medium text-xs tabular-nums',
              step.state === 'done' && 'bg-success/12 text-success-foreground',
              step.state === 'current' && 'bg-primary text-primary-foreground',
              step.state === 'todo' && 'bg-muted text-muted-foreground',
            )}
          >
            {step.state === 'done' ? (
              <CircleCheckIcon aria-hidden className="size-4" />
            ) : (
              index + 1
            )}
          </span>
          <div className="min-w-0 pt-px">
            <p
              className={cn(
                'font-medium text-sm',
                step.state === 'todo' && 'text-muted-foreground',
              )}
            >
              {step.title}
              {step.state === 'done' ? (
                <span className="sr-only"> {t`(concluída)`}</span>
              ) : null}
            </p>
            {step.description ? (
              <p className="mt-0.5 text-pretty text-muted-foreground text-sm">
                {step.description}
              </p>
            ) : null}
          </div>
        </li>
      ))}
    </ol>
  )
}
