import { t } from '@lingui/core/macro'
import type { ReactElement, ReactNode } from 'react'
import { ChevronRightIcon } from 'lucide-react'

import { Alert, AlertDescription, AlertTitle } from '@calibra-facil/ui/alert'
import { Button } from '@calibra-facil/ui/button'
import { Peek, PeekSection } from '@calibra-facil/ui/peek'
import { Skeleton } from '@calibra-facil/ui/skeleton'
import { StageTracker, type Stage } from '@calibra-facil/ui/stage-tracker'
import { Timeline, type TimelineEvent } from '@calibra-facil/ui/record-timeline'
import { STATUS_TONE } from '@calibra-facil/ui/status-tone'
import { cn } from '@calibra-facil/ui/utils'
import type { SignalTone } from '@calibra-facil/shared/status-vocabulary'

import { CommandLabel } from '@/components/command-label'

import type { ListPeek } from './use-list-peek'

/** Events the peek lists, newest first (spec §2.1: "last 5 timeline events"). */
const PEEK_EVENTS = 5

/**
 * One field of the peek (spec P2). Long values ("Instrumento", "Método") get a
 * full-width row with the label at a fixed width and the value wrapping, so
 * nothing is cut; `short` ones (tag, serial, dates) gather in a two-column
 * block after them.
 */
export type PeekField = {
  id: string
  label: string
  /** `null`/`undefined`/`""` shows "—" (read "não informado"). */
  value: ReactNode
  /** An identifier that gets typed or compared (tag, serial, CNPJ): Geist Mono. */
  mono?: boolean
  tone?: SignalTone
  /** A short value for the two-column block at the end. */
  short?: boolean
  /** Free text (a reported defect, notes): wraps in full instead of two lines. */
  multiline?: boolean
}

/** A linked record in the peek ("Cliente", "Instrumento"). */
export type PeekRelation = {
  id: string
  label: string
  value: ReactNode
  /** A router `<Link />` to the related record. */
  render?: ReactElement
}

/**
 * The record's legal next command, as a link to the page where it is run:
 * the peek never runs a regulated action itself (spec §7.2).
 */
export type PeekNextStep = {
  /** One sentence: "Próximo: revisão técnica por um aprovador". */
  sentence?: ReactNode
  /**
   * The command's button, a navigation link ("Revisar", "Continuar execução"),
   * with the record it acts on as its object ("Revisar CAL-2026-0130").
   */
  action?: { label: string; object?: string | null; render: ReactElement }
  /**
   * Why this role has no button for the step ("Seu papel não permite executar
   * calibrações."): said after the sentence instead of a dead button.
   */
  blockedReason?: ReactNode
}

/** The step's sentence, followed by why this role cannot take it. */
function nextSentence(next: PeekNextStep | undefined): ReactNode {
  if (!next?.blockedReason) return next?.sentence
  return (
    <>
      {next.sentence ? <>{next.sentence} </> : null}
      <span className="text-muted-foreground">{next.blockedReason}</span>
    </>
  )
}

/**
 * The peek of a list row (spec §2.1, §4 "Peek drawer"): a compact version of
 * the record page. Header with the title, status and the next command; then
 * the stage tracker of a workflow object, the record's fields in a plain
 * `DataPlate`, its key relations and its last events. "Abrir ↵" goes to the
 * page. Full height on a phone.
 */
export function RecordPeek({
  peek,
  title,
  icon,
  status,
  subtitle,
  openLabel,
  isLoading = false,
  error,
  stages,
  stagesLabel: stagesLabelProp,
  next,
  fields = [],
  fieldsLabel: fieldsLabelProp,
  plate,
  relations = [],
  events = [],
}: {
  peek: ListPeek['peekProps']
  title: ReactNode
  icon?: ReactNode
  /** A `StatusBadge`, next to the subtitle. */
  status?: ReactNode
  subtitle?: ReactNode
  openLabel?: string
  /** The detail is loading: the header shows what the row knew. */
  isLoading?: boolean
  error?: Error | null
  stages?: ReadonlyArray<Stage>
  stagesLabel?: string
  next?: PeekNextStep
  /** The record's fields, one per row (spec P2). */
  fields?: ReadonlyArray<PeekField>
  /** Accessible name of the fields list ("Dados da calibração"). */
  fieldsLabel?: string
  /** Anything the record adds after its fields (the certificate release). */
  plate?: ReactNode
  relations?: ReadonlyArray<PeekRelation>
  /** Newest first; the peek shows the last five (spec §2.1). */
  events?: ReadonlyArray<TimelineEvent>
}) {
  const stagesLabel = stagesLabelProp ?? t`Etapas`
  const fieldsLabel = fieldsLabelProp ?? t`Dados`
  return (
    <Peek
      {...peek}
      title={title}
      icon={icon}
      openLabel={openLabel}
      description={
        status || subtitle ? (
          <>
            {status}
            {subtitle ? (
              <span className="min-w-0 truncate">{subtitle}</span>
            ) : null}
          </>
        ) : undefined
      }
      actions={
        next?.action ? (
          <Button size="sm" render={next.action.render}>
            <CommandLabel
              label={next.action.label}
              object={next.action.object}
            />
            <ChevronRightIcon />
          </Button>
        ) : undefined
      }
    >
      {error ? (
        <Alert variant="error">
          <AlertTitle>{t`Não foi possível carregar a prévia`}</AlertTitle>
          <AlertDescription>{error.message}</AlertDescription>
        </Alert>
      ) : isLoading ? (
        <PeekSkeleton />
      ) : (
        <>
          {stages && stages.length > 0 ? (
            <PeekSection title={stagesLabel}>
              <StageTracker
                label={stagesLabel}
                stages={stages}
                variant="list"
                next={nextSentence(next)}
              />
            </PeekSection>
          ) : next?.sentence || next?.blockedReason ? (
            <p className="text-muted-foreground text-sm">
              {nextSentence(next)}
            </p>
          ) : null}
          {fields.length > 0 ? (
            <PeekFields label={fieldsLabel} fields={fields} />
          ) : null}
          {plate ? (
            <div className="not-first:mt-6" data-slot="peek-plate">
              {plate}
            </div>
          ) : null}
          {relations.length > 0 ? (
            <PeekSection title={t`Relacionados`}>
              <dl className="flex flex-col gap-2.5">
                {relations.map((relation) => (
                  <div
                    key={relation.id}
                    className="flex min-w-0 items-baseline justify-between gap-4"
                  >
                    <dt className="shrink-0 text-label text-muted-foreground">
                      {relation.label}
                    </dt>
                    <dd className="min-w-0 truncate text-end text-sm">
                      {relation.render ? (
                        <Button
                          variant="link"
                          size="sm"
                          className="h-auto max-w-full p-0 font-normal text-sm sm:h-auto"
                          render={relation.render}
                        >
                          <span className="truncate">{relation.value}</span>
                        </Button>
                      ) : (
                        relation.value
                      )}
                    </dd>
                  </div>
                ))}
              </dl>
            </PeekSection>
          ) : null}
          {events.length > 0 ? (
            <PeekSection title={t`Últimos eventos`}>
              <Timeline
                label={t`Últimos eventos`}
                events={events.slice(0, PEEK_EVENTS)}
              />
            </PeekSection>
          ) : null}
        </>
      )}
    </Peek>
  )
}

function FieldValue({ field }: { field: PeekField }) {
  const empty =
    field.value === undefined || field.value === null || field.value === ''
  if (empty) {
    return (
      <span className="text-muted-foreground">
        <span aria-hidden="true">—</span>
        <span className="sr-only">{t`não informado`}</span>
      </span>
    )
  }
  return field.value
}

function valueClass(field: PeekField) {
  return cn(
    'min-w-0 break-words text-sm tabular-nums',
    field.mono && 'font-mono',
    field.tone && STATUS_TONE[field.tone].text,
  )
}

/**
 * The record's fields in the peek: long values one per row (label at a fixed
 * 7 rem, value wrapping to two lines, free text in full), then the short ones
 * as a two-column block.
 */
function PeekFields({
  label,
  fields,
}: {
  label: string
  fields: ReadonlyArray<PeekField>
}) {
  const rows = fields.filter((field) => !field.short)
  const short = fields.filter((field) => field.short)
  return (
    <section
      aria-label={label}
      className="flex flex-col gap-3 not-first:mt-6"
      data-slot="peek-fields"
    >
      {rows.length > 0 ? (
        <dl className="flex flex-col">
          {rows.map((field) => (
            <div
              key={field.id}
              className="flex min-h-8 items-baseline gap-3 py-1.5"
              data-slot="peek-field"
            >
              <dt className="w-28 shrink-0 text-[0.8125rem] text-muted-foreground leading-5">
                {field.label}
              </dt>
              <dd
                className={cn(
                  valueClass(field),
                  'flex-1 leading-5',
                  !field.multiline && 'line-clamp-2',
                )}
              >
                <FieldValue field={field} />
              </dd>
            </div>
          ))}
        </dl>
      ) : null}
      {short.length > 0 ? (
        <dl className="grid grid-cols-2 gap-x-6 gap-y-3">
          {short.map((field) => (
            <div
              key={field.id}
              className="flex min-w-0 flex-col gap-0.5"
              data-slot="peek-field"
            >
              <dt className="text-[0.8125rem] text-muted-foreground leading-5">
                {field.label}
              </dt>
              <dd className={cn(valueClass(field), 'leading-5')}>
                <FieldValue field={field} />
              </dd>
            </div>
          ))}
        </dl>
      ) : null}
    </section>
  )
}

function PeekSkeleton() {
  return (
    <div aria-busy="true" className="flex flex-col gap-5">
      <Skeleton className="h-10 w-full" />
      <div className="grid grid-cols-2 gap-4">
        {Array.from({ length: 6 }).map((_, index) => (
          <div key={index} className="flex flex-col gap-1.5">
            <Skeleton className="h-3 w-16" />
            <Skeleton className="h-4 w-28" />
          </div>
        ))}
      </div>
    </div>
  )
}
