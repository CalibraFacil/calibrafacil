import { useId, useState, type ReactNode } from 'react'
import { t } from '@lingui/core/macro'
import { ArrowUpIcon, ChevronRightIcon, InfoIcon } from 'lucide-react'

import { formatInstant } from '@calibra-facil/shared/format'
import type { SignalTone } from '@calibra-facil/shared/status-vocabulary'
import { Avatar, AvatarFallback } from '@calibra-facil/ui/avatar'
import { Button } from '@calibra-facil/ui/button'
import { Spinner } from '@calibra-facil/ui/spinner'
import { STATUS_TONE } from '@calibra-facil/ui/status-tone'
import { Textarea } from '@calibra-facil/ui/textarea'
import { cn } from '@calibra-facil/ui/utils'

export type RecordTimelineChange = {
  field: string
  from: string | null
  to: string | null
}

export type RecordTimelineEvent = {
  kind: 'event'
  id: string
  icon: ReactNode
  tone?: SignalTone
  actor?: string | null
  text: ReactNode
  at: string
  atLabel?: string
  position?: string | null
  computedNote?: string
  quote?: string | null
  note?: ReactNode
  changes?: ReadonlyArray<RecordTimelineChange>
  changedFields?: ReadonlyArray<string>
}

export type RecordTimelineComment = {
  kind: 'comment'
  id: string
  author: string
  at: string
  body: string
  position?: string | null
}

export type RecordTimelineEntry = RecordTimelineEvent | RecordTimelineComment

function initialsOf(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean)
  const first = parts[0]?.[0] ?? ''
  const last = parts.length > 1 ? (parts.at(-1)?.[0] ?? '') : ''
  return `${first}${last}`.toUpperCase() || '?'
}

function when(at: string): string {
  return formatInstant(new Date(at), 'date-time')
}

function Position({ value }: { value?: string | null }) {
  if (!value) return null
  return (
    <span
      className="shrink-0 font-mono text-muted-foreground text-xs tabular-nums"
      title={t`Posição na cadeia de auditoria`}
    >
      {value}
    </span>
  )
}

function Changes({
  changes,
  changedFields,
}: {
  changes: ReadonlyArray<RecordTimelineChange>
  changedFields: ReadonlyArray<string>
}) {
  const [open, setOpen] = useState(false)
  const panelId = useId()
  return (
    <div className="mt-1">
      <button
        type="button"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => setOpen((value) => !value)}
        className="inline-flex items-center gap-1 rounded-sm text-link text-xs outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring"
      >
        <ChevronRightIcon
          aria-hidden
          className={cn('size-3 transition-transform', open && 'rotate-90')}
        />
        {open ? t`Ocultar alterações` : t`Ver alterações`}
      </button>
      <div
        id={panelId}
        hidden={!open}
        className="mt-1.5 flex w-fit max-w-full flex-col gap-1 rounded-md bg-muted/64 px-2.5 py-2 text-xs"
      >
        {changes.map((change) => (
          <span key={change.field} className="flex flex-wrap gap-x-1.5">
            <span className="text-muted-foreground">{change.field}:</span>
            <del className="text-muted-foreground line-through decoration-muted-foreground/48">
              {change.from ?? t`(vazio)`}
            </del>
            <ChevronRightIcon
              aria-hidden
              className="size-3 self-center text-muted-foreground/72"
            />
            <ins className="font-medium text-foreground no-underline">
              {change.to ?? t`(vazio)`}
            </ins>
          </span>
        ))}
        {changedFields.length > 0 ? (
          <span className="text-muted-foreground">
            {changedFields.join(', ')}
          </span>
        ) : null}
      </div>
    </div>
  )
}

function EventRow({ event }: { event: RecordTimelineEvent }) {
  const tone = event.tone ?? 'neutral'
  const changes = event.changes ?? []
  const changedFields = event.changedFields ?? []
  return (
    <li
      className="relative grid grid-cols-[1.25rem_minmax(0,1fr)] gap-x-3 pb-4 last:pb-0"
      data-slot="timeline-event"
    >
      <span
        aria-hidden
        className={cn(
          'relative z-10 mt-0.5 flex size-5 items-center justify-center bg-background [&_svg]:size-4',
          tone === 'neutral' ? 'text-muted-foreground' : STATUS_TONE[tone].icon,
        )}
      >
        {event.icon}
      </span>
      <div className="min-w-0">
        <div className="flex min-w-0 items-start gap-3">
          <p className="min-w-0 flex-1 text-pretty text-muted-foreground text-sm leading-5">
            {event.actor ? (
              <span className="font-medium text-foreground">
                {event.actor}{' '}
              </span>
            ) : null}
            {event.text}
            <span aria-hidden> · </span>
            <time
              dateTime={event.at}
              className="whitespace-nowrap tabular-nums"
            >
              {event.atLabel ?? when(event.at)}
            </time>
          </p>
          <Position value={event.position} />
        </div>
        {event.quote ? (
          <blockquote className="mt-1.5 border-s-2 ps-3 text-foreground text-sm">
            {event.quote}
          </blockquote>
        ) : null}
        {event.note ? (
          <p className="mt-1 text-muted-foreground text-xs">{event.note}</p>
        ) : null}
        {event.computedNote ? (
          <p className="mt-0.5 text-muted-foreground text-xs">
            {event.computedNote}
          </p>
        ) : null}
        {changes.length > 0 || changedFields.length > 0 ? (
          <Changes changes={changes} changedFields={changedFields} />
        ) : null}
      </div>
    </li>
  )
}

function CommentCard({ comment }: { comment: RecordTimelineComment }) {
  return (
    <li
      className="relative grid grid-cols-[1.25rem_minmax(0,1fr)] gap-x-3 pb-4 last:pb-0"
      data-slot="timeline-comment"
    >
      <Avatar className="relative z-10 size-5 text-[0.5625rem]">
        <AvatarFallback>{initialsOf(comment.author)}</AvatarFallback>
      </Avatar>
      <article className="min-w-0 rounded-xl border bg-card px-4 py-3 shadow-xs/5">
        <header className="flex min-w-0 items-baseline gap-2">
          <span className="font-medium text-foreground text-sm">
            {comment.author}
          </span>
          <time
            dateTime={comment.at}
            className="text-muted-foreground text-xs tabular-nums"
          >
            {when(comment.at)}
          </time>
          <span className="ms-auto">
            <Position value={comment.position} />
          </span>
        </header>
        <p className="mt-1.5 whitespace-pre-wrap text-pretty break-words text-foreground text-sm">
          {comment.body}
        </p>
      </article>
    </li>
  )
}

export function RecordTimeline({
  label,
  status,
  action,
  entries,
  children,
}: {
  label: string
  status?: ReactNode
  action?: ReactNode
  entries: ReadonlyArray<RecordTimelineEntry>
  children?: ReactNode
}) {
  const titleId = useId()
  return (
    <section
      aria-labelledby={titleId}
      className="flex min-w-0 flex-col gap-4 border-t pt-6"
      data-slot="record-timeline"
    >
      <div className="flex min-w-0 flex-wrap items-center justify-between gap-x-4 gap-y-1">
        <h2
          id={titleId}
          className="font-semibold text-[0.9375rem] text-foreground leading-6"
        >
          {t`Atividade`}
        </h2>
        {status || action ? (
          <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1 text-muted-foreground text-xs">
            {status}
            {action}
          </div>
        ) : null}
      </div>
      {entries.length > 0 ? (
        <ol
          aria-label={label}
          className="relative flex flex-col before:absolute before:start-[0.625rem] before:top-2 before:bottom-2 before:w-px before:bg-border"
        >
          {entries.map((entry) =>
            entry.kind === 'comment' ? (
              <CommentCard key={entry.id} comment={entry} />
            ) : (
              <EventRow key={entry.id} event={entry} />
            ),
          )}
        </ol>
      ) : (
        <p className="text-muted-foreground text-sm">
          {t`Nenhum evento registrado.`}
        </p>
      )}
      {children}
    </section>
  )
}

export function RecordCommentComposer({
  onSubmit,
  pending,
}: {
  onSubmit: (body: string) => Promise<boolean>
  pending: boolean
}) {
  const [body, setBody] = useState('')
  const noteId = useId()
  const trimmed = body.trim()
  const submit = async () => {
    if (trimmed === '' || pending) return
    if (await onSubmit(trimmed)) setBody('')
  }
  const sendLabel = t`Publicar comentário`
  return (
    <form
      className="flex min-w-0 flex-col rounded-xl border bg-card shadow-xs/5 focus-within:ring-2 focus-within:ring-ring/24"
      data-slot="record-comment-composer"
      onSubmit={(event) => {
        event.preventDefault()
        void submit()
      }}
    >
      <Textarea
        unstyled
        value={body}
        onChange={(event) => setBody(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === 'Enter' && (event.metaKey || event.ctrlKey)) {
            event.preventDefault()
            void submit()
          }
        }}
        aria-label={t`Comentário`}
        aria-describedby={noteId}
        placeholder={t`Escrever um comentário…`}
        maxLength={4000}
        className="min-h-16 w-full resize-none bg-transparent px-4 pt-3 text-sm outline-none placeholder:text-muted-foreground/72"
      />
      <div className="flex items-center justify-between gap-3 px-3 pt-1 pb-2.5">
        <p
          id={noteId}
          className="flex min-w-0 items-center gap-1.5 text-muted-foreground text-xs"
        >
          <InfoIcon aria-hidden className="size-3.5 shrink-0" />
          {t`Comentários entram na trilha e não alteram o registro.`}
        </p>
        <Button
          type="submit"
          size="icon-sm"
          variant="outline"
          aria-label={sendLabel}
          title={sendLabel}
          disabled={trimmed === '' || pending}
          className="shrink-0 rounded-full"
        >
          {pending ? <Spinner /> : <ArrowUpIcon />}
        </Button>
      </div>
    </form>
  )
}
