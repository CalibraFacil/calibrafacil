import { plural, t } from '@lingui/core/macro'
import { DownloadIcon, HistoryIcon } from 'lucide-react'
import type { ReactNode } from 'react'

import type { RecordComment } from '@calibra-facil/contracts'
import type { RecordCommentType } from '@calibra-facil/shared/record-comments'
import { Button } from '@calibra-facil/ui/button'
import { RecordCommentComposer } from '@calibra-facil/ui/record-comment-composer'
import {
  RecordTimeline,
  type TimelineComment,
  type TimelineEntry,
  type TimelineEvent,
} from '@calibra-facil/ui/record-timeline'

import { useRecordComments } from './use-record-comments'

function textOf(node: ReactNode): string {
  if (typeof node === 'string') return node
  if (typeof node === 'number') return String(node)
  return ''
}

function csvCell(value: string): string {
  return /[",\n;]/.test(value) ? `"${value.replaceAll('"', '""')}"` : value
}

function isoOf(value: Date | string): string {
  const date = value instanceof Date ? value : new Date(value)
  return Number.isNaN(date.getTime()) ? '' : date.toISOString()
}

function commentEntries(
  comments: ReadonlyArray<RecordComment>,
): TimelineComment[] {
  return comments.map((comment) => ({
    kind: 'comment',
    id: `comment-${comment.id}`,
    author: comment.author.name ?? t`Usuário removido`,
    at: comment.createdAt,
    body: comment.body,
  }))
}

function recordHistoryCsv(
  code: string,
  entries: ReadonlyArray<TimelineEntry>,
): string {
  const header = [
    t`Registro`,
    t`Data e hora (UTC)`,
    t`Quem`,
    t`O quê`,
    t`Detalhes`,
  ]
  const rows = entries.map((entry) =>
    entry.kind === 'comment'
      ? [code, isoOf(entry.at), entry.author, t`comentou`, entry.body]
      : [
          code,
          isoOf(entry.at),
          textOf(entry.actor),
          textOf(entry.title),
          [textOf(entry.quote), textOf(entry.meta)].filter(Boolean).join(' · '),
        ],
  )
  return [header, ...rows].map((row) => row.map(csvCell).join(',')).join('\n')
}

function download(name: string, text: string) {
  const blob = new Blob([`﻿${text}`], { type: 'text/csv;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = name
  link.click()
  URL.revokeObjectURL(url)
}

export function RecordHistory({
  recordType,
  recordId,
  code,
  label,
  events,
  empty,
  footnote,
  toolbar,
  allEvents,
  showComments = true,
}: {
  recordType: RecordCommentType
  recordId: number
  code: string
  label: string
  events: ReadonlyArray<TimelineEvent>
  empty?: ReactNode
  footnote?: ReactNode
  toolbar?: ReactNode
  allEvents?: ReadonlyArray<TimelineEvent>
  showComments?: boolean
}) {
  const comments = useRecordComments(recordType, recordId)
  const commentRows = commentEntries(comments.comments)
  const entries: TimelineEntry[] = [
    ...events,
    ...(showComments ? commentRows : []),
  ]
  const all: TimelineEntry[] = [...(allEvents ?? events), ...commentRows]
  const count = all.length
  const summary = plural(count, {
    0: 'Histórico completo · nenhum evento',
    one: 'Histórico completo · # evento',
    other: 'Histórico completo · # eventos',
  })
  return (
    <RecordTimeline
      label={label}
      status={
        <span
          className="inline-flex items-center gap-1.5"
          data-slot="record-history-status"
        >
          <HistoryIcon aria-hidden className="size-3.5" />
          {summary}
        </span>
      }
      action={
        count > 0 ? (
          <Button
            variant="ghost"
            size="xs"
            onClick={() =>
              download(`${code}-historico.csv`, recordHistoryCsv(code, all))
            }
          >
            <DownloadIcon />
            {t`Exportar`}
          </Button>
        ) : null
      }
      toolbar={toolbar}
      entries={entries}
      empty={empty}
      className="border-t pt-6"
    >
      {footnote}
      {comments.available ? (
        <RecordCommentComposer
          pending={comments.pending}
          onSubmit={comments.publish}
        />
      ) : comments.unavailableMessage ? (
        <p className="text-muted-foreground text-xs">
          {t`Os comentários ficam disponíveis online.`}
        </p>
      ) : null}
    </RecordTimeline>
  )
}
