import { msg, plural, t } from "@lingui/core/macro";
import { i18n, type MessageDescriptor } from "@lingui/core";
import {
  ArrowUpIcon,
  ChevronRightIcon,
  CircleDotIcon,
  CirclePlusIcon,
  FileTextIcon,
  InfoIcon,
  MessageSquareIcon,
  PencilLineIcon,
  RefreshCwIcon,
  SignatureIcon,
  TriangleAlertIcon,
} from "lucide-react";
import { formatInstant } from "@calibra-facil/shared/format";
import type { SignalTone } from "@calibra-facil/shared/status-vocabulary";
import { useId, useState, type ReactNode } from "react";

import { STATUS_TONE } from "../lib/status-tone";
import { cn } from "../lib/utils";
import { Avatar, AvatarFallback } from "./avatar";
import { Button } from "./button";
import { Spinner } from "./spinner";
import { Textarea } from "./textarea";

export type TimelineEventType =
  | "created"
  | "status"
  | "edited"
  | "signed"
  | "comment"
  | "document"
  | "alert"
  | "other";

export type TimelineChange = {
  field: string;
  from?: ReactNode;
  to?: ReactNode;
};

export type TimelineEvent = {
  kind?: "event";
  id: string;
  type?: TimelineEventType;
  title: ReactNode;
  actor?: ReactNode;
  handoffTo?: ReactNode;
  at: Date | string;
  timeLabel?: string;
  tone?: SignalTone;
  icon?: ReactNode;
  position?: string | null;
  quote?: ReactNode;
  meta?: ReactNode;
  computedNote?: ReactNode;
  changes?: ReadonlyArray<TimelineChange>;
  detail?: ReactNode;
};

export type TimelineComment = {
  kind: "comment";
  id: string;
  author: string;
  at: Date | string;
  body: string;
  position?: string | null;
};

export type TimelineEntry = TimelineEvent | TimelineComment;

const TYPE_ICON: Record<TimelineEventType, ReactNode> = {
  created: <CirclePlusIcon />,
  status: <RefreshCwIcon />,
  edited: <PencilLineIcon />,
  signed: <SignatureIcon />,
  comment: <MessageSquareIcon />,
  document: <FileTextIcon />,
  alert: <TriangleAlertIcon />,
  other: <CircleDotIcon />,
};

const TYPE_SPOKEN: Record<TimelineEventType, MessageDescriptor> = {
  created: msg`Criação`,
  status: msg`Mudança de status`,
  edited: msg`Alteração`,
  signed: msg`Assinatura`,
  comment: msg`Comentário`,
  document: msg`Documento`,
  alert: msg`Alerta`,
  other: msg`Evento`,
};

const DEFAULT_COLLAPSE_AFTER = 8;
const SHOWN_WHEN_COLLAPSED = 5;

function toDate(value: Date | string): Date {
  return value instanceof Date ? value : new Date(value);
}

function timeOf(value: Date | string): number {
  const time = toDate(value).getTime();
  return Number.isNaN(time) ? 0 : time;
}

function isoOf(value: Date | string): string | undefined {
  const date = toDate(value);
  return Number.isNaN(date.getTime()) ? undefined : date.toISOString();
}

function whenText(value: Date | string, label?: string): string {
  if (label) return label;
  const date = toDate(value);
  return Number.isNaN(date.getTime()) ? "—" : formatInstant(date, "date-time");
}

function initialsOf(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  const first = parts[0]?.[0] ?? "";
  const last = parts.length > 1 ? (parts.at(-1)?.[0] ?? "") : "";
  return `${first}${last}`.toUpperCase() || "?";
}

function hasText(node: ReactNode): boolean {
  return node !== undefined && node !== null && node !== false && node !== "";
}

function Position({ value }: { value?: string | null }) {
  if (!value) return null;
  return (
    <span
      className="shrink-0 font-mono text-muted-foreground text-xs tabular-nums"
      title={t`Posição na cadeia de auditoria`}
    >
      {value}
    </span>
  );
}

function ChangeLine({ change }: { change: TimelineChange }) {
  return (
    <span className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
      <span className="text-muted-foreground">{change.field}:</span>
      {change.from === undefined ? null : (
        <del className="text-muted-foreground line-through decoration-muted-foreground/48">
          <span className="sr-only">{t`de`} </span>
          {change.from}
        </del>
      )}
      <ChevronRightIcon
        aria-hidden="true"
        className="size-3 text-muted-foreground/72"
      />
      {change.to === undefined || change.to === null ? (
        <span className="text-muted-foreground">{t`(vazio)`}</span>
      ) : (
        <ins className="font-medium text-foreground no-underline">
          <span className="sr-only">{t`para`} </span>
          {change.to}
        </ins>
      )}
    </span>
  );
}

function Expandable({
  changes,
  detail,
}: {
  changes: ReadonlyArray<TimelineChange>;
  detail: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const panelId = useId();
  const label =
    changes.length > 0
      ? open
        ? t`Ocultar alterações`
        : t`Ver alterações`
      : open
        ? t`Ocultar detalhes`
        : t`Ver detalhes`;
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
          aria-hidden="true"
          className={cn("size-3 transition-transform", open && "rotate-90")}
        />
        {label}
      </button>
      <div
        id={panelId}
        hidden={!open}
        className="mt-1.5 flex w-fit max-w-full flex-col gap-1 rounded-md bg-muted/64 px-2.5 py-2 text-xs"
        data-slot="timeline-detail"
      >
        {changes.map((change) => (
          <ChangeLine change={change} key={change.field} />
        ))}
        {hasText(detail) ? (
          <div className="text-muted-foreground">{detail}</div>
        ) : null}
      </div>
    </div>
  );
}

function EventRow({ event }: { event: TimelineEvent }) {
  const tone = event.tone ?? "neutral";
  const type = event.type ?? "other";
  const changes = event.changes ?? [];
  const expandable = changes.length > 0 || hasText(event.detail);
  const hasActor = hasText(event.actor);
  return (
    <li
      className="relative grid grid-cols-[1.25rem_minmax(0,1fr)] gap-x-3 pb-4 last:pb-0"
      data-slot="timeline-row"
      data-type={type}
    >
      <span
        aria-hidden="true"
        className={cn(
          "relative z-10 mt-0.5 flex size-5 items-center justify-center bg-background [&_svg]:size-4",
          tone === "neutral" ? "text-muted-foreground" : STATUS_TONE[tone].icon,
        )}
      >
        {event.icon ?? TYPE_ICON[type]}
      </span>
      <div className="min-w-0">
        <div className="flex min-w-0 items-start gap-3">
          <p className="min-w-0 flex-1 text-pretty text-muted-foreground text-sm leading-5">
            <span className="sr-only">{i18n._(TYPE_SPOKEN[type])}: </span>
            {hasActor ? (
              <>
                <span
                  className="font-medium text-foreground"
                  data-slot="timeline-actor"
                >
                  {event.actor}
                  {hasText(event.handoffTo) ? (
                    <>
                      <span aria-hidden="true"> → </span>
                      <span className="sr-only"> {t`para`} </span>
                      {event.handoffTo}
                    </>
                  ) : null}
                </span>
                <span aria-hidden="true"> · </span>
              </>
            ) : null}
            <span data-slot="timeline-title">{event.title}</span>
            <span aria-hidden="true"> · </span>
            <time
              dateTime={isoOf(event.at)}
              className="whitespace-nowrap tabular-nums"
            >
              {whenText(event.at, event.timeLabel)}
            </time>
          </p>
          <Position value={event.position} />
        </div>
        {hasText(event.quote) ? (
          <blockquote className="mt-1.5 border-s-2 ps-3 text-foreground text-sm">
            {event.quote}
          </blockquote>
        ) : null}
        {hasText(event.meta) ? (
          <div className="mt-0.5 text-muted-foreground text-xs">
            {event.meta}
          </div>
        ) : null}
        {hasText(event.computedNote) ? (
          <div className="mt-0.5 text-muted-foreground text-xs">
            {event.computedNote}
          </div>
        ) : null}
        {expandable ? (
          <Expandable changes={changes} detail={event.detail} />
        ) : null}
      </div>
    </li>
  );
}

function CommentCard({ comment }: { comment: TimelineComment }) {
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
            dateTime={isoOf(comment.at)}
            className="text-muted-foreground text-xs tabular-nums"
          >
            {whenText(comment.at)}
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
  );
}

function chronological(entries: ReadonlyArray<TimelineEntry>): TimelineEntry[] {
  const indexed = entries.map((entry, index) => ({ entry, index }));
  // oxlint-disable-next-line unicorn/no-array-sort
  indexed.sort(
    (a, b) => timeOf(a.entry.at) - timeOf(b.entry.at) || a.index - b.index,
  );
  return indexed.map(({ entry }) => entry);
}

export type RecordTimelineProps = {
  label: string;
  title?: ReactNode | null;
  status?: ReactNode;
  action?: ReactNode;
  toolbar?: ReactNode;
  entries: ReadonlyArray<TimelineEntry>;
  collapseAfter?: number;
  empty?: ReactNode;
  className?: string;
  children?: ReactNode;
};

export function RecordTimeline({
  label,
  title,
  status,
  action,
  toolbar,
  entries,
  collapseAfter = DEFAULT_COLLAPSE_AFTER,
  empty,
  className,
  children,
}: RecordTimelineProps) {
  const titleId = useId();
  const [showAll, setShowAll] = useState(false);
  const ordered = chronological(entries);
  const collapsible = ordered.length > collapseAfter;
  const hidden =
    collapsible && !showAll ? ordered.length - SHOWN_WHEN_COLLAPSED : 0;
  const shown = hidden > 0 ? ordered.slice(hidden) : ordered;
  const heading = title === undefined ? t`Atividade` : title;
  const hasMeta = hasText(status) || hasText(action);

  return (
    <section
      aria-labelledby={heading === null ? undefined : titleId}
      aria-label={heading === null ? label : undefined}
      className={cn("flex min-w-0 flex-col gap-4", className)}
      data-slot="record-timeline"
    >
      {heading !== null || hasMeta ? (
        <div className="flex min-w-0 flex-wrap items-center justify-between gap-x-4 gap-y-1">
          {heading === null ? (
            <span />
          ) : (
            <h2
              id={titleId}
              className="font-semibold text-[0.9375rem] text-foreground leading-6"
            >
              {heading}
            </h2>
          )}
          {hasMeta ? (
            <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1 text-muted-foreground text-xs">
              {status}
              {action}
            </div>
          ) : null}
        </div>
      ) : null}
      {toolbar}
      {ordered.length === 0 ? (
        <div
          className="text-muted-foreground text-sm"
          data-slot="timeline-empty"
        >
          {empty ?? t`Nenhum evento registrado.`}
        </div>
      ) : (
        <div className="flex min-w-0 flex-col gap-2">
          {collapsible ? (
            <button
              type="button"
              aria-expanded={showAll}
              onClick={() => setShowAll((value) => !value)}
              className="w-fit rounded-sm text-link text-xs outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring"
              data-slot="timeline-show-all"
            >
              {showAll
                ? t`Mostrar só os mais recentes`
                : plural(hidden, {
                    0: "Mostrar 0 eventos anteriores",
                    one: "Mostrar # evento anterior",
                    other: "Mostrar # eventos anteriores",
                  })}
            </button>
          ) : null}
          <ol
            aria-label={label}
            className="relative flex flex-col before:absolute before:start-[0.625rem] before:top-2 before:bottom-2 before:w-px before:bg-border"
            data-slot="timeline"
          >
            {shown.map((entry) =>
              entry.kind === "comment" ? (
                <CommentCard key={entry.id} comment={entry} />
              ) : (
                <EventRow key={entry.id} event={entry} />
              ),
            )}
          </ol>
        </div>
      )}
      {children}
    </section>
  );
}

export function Timeline({
  label,
  events,
  empty,
  className,
}: {
  label: string;
  events: ReadonlyArray<TimelineEntry>;
  empty?: ReactNode;
  className?: string;
  density?: "rows" | "default" | "compact";
  groupByDay?: boolean;
  headingLevel?: 2 | 3 | 4;
}) {
  return (
    <RecordTimeline
      label={label}
      title={null}
      entries={events}
      empty={empty}
      className={className}
    />
  );
}

export function RecordCommentComposer({
  onSubmit,
  pending,
}: {
  onSubmit: (body: string) => Promise<boolean>;
  pending: boolean;
}) {
  const [body, setBody] = useState("");
  const noteId = useId();
  const trimmed = body.trim();
  const submit = async () => {
    if (trimmed === "" || pending) return;
    if (await onSubmit(trimmed)) setBody("");
  };
  const sendLabel = t`Publicar comentário`;
  return (
    <form
      className="flex min-w-0 flex-col rounded-xl border bg-card shadow-xs/5 focus-within:ring-2 focus-within:ring-ring/24"
      data-slot="record-comment-composer"
      onSubmit={(event) => {
        event.preventDefault();
        void submit();
      }}
    >
      <Textarea
        unstyled
        value={body}
        onChange={(event) => setBody(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === "Enter" && (event.metaKey || event.ctrlKey)) {
            event.preventDefault();
            void submit();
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
          <InfoIcon aria-hidden="true" className="size-3.5 shrink-0" />
          {t`Comentários entram na trilha e não alteram o registro.`}
        </p>
        <Button
          type="submit"
          size="icon-sm"
          variant="outline"
          aria-label={sendLabel}
          title={sendLabel}
          disabled={trimmed === "" || pending}
          className="shrink-0 rounded-full"
        >
          {pending ? <Spinner /> : <ArrowUpIcon />}
        </Button>
      </div>
    </form>
  );
}
