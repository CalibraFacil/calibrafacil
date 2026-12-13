/**
 * Timeline: the readable audit trail of a record (spec §4), drawn as a calm
 * activity feed: one list of typed events (`Criado`, `Status`, `Editado`,
 * `Assinado`, `Comentário`, `Documento`), each with a small icon dot, the
 * title, the actor in medium weight and a muted time. Edits show their diff in
 * a soft muted block when there is one change and collapse behind "ver
 * alterações" otherwise; events can be grouped by the laboratory's calendar
 * day.
 *
 * Published as `@calibra-facil/ui/record-timeline` (not `timeline`): the lab
 * app keeps its own generic `components/ui/timeline` primitive, and the
 * `calibra/no-app-ui-primitive-recreation` rule would flag it if the package
 * owned that name.
 *
 * Densities: `rows` (the default on a record) is one 32 px line per event
 * ("16:35 · Calibração CAL-2026-0123 enviada para revisão · Tina") with a
 * 6 px tone dot on a 1 px rail; a row with more to say (meta, the diff, a
 * reason) expands inline. `default` is the two-line detailed feed with icon
 * dots. A record timeline that does not fix its density offers a
 * "Compacto / Detalhado" switch, remembered per viewer. `compact` is the
 * one-line form of the peek and the decision panel (no switch, no expand).
 *
 * Weight (T2): events that move responsibility (`status`, `signed`; or any
 * event with `handoffTo`) set their actor in medium weight before the title,
 * "Tina → Rui · enviada para revisão"; routine events (edits, comments) keep
 * a muted title. The map is `TYPE_WEIGHT`, next to `TYPE_SPOKEN`.
 *
 * Semantics: an `ol` per group (a heading names each day), one `li` per event,
 * a `time` element with the machine-readable instant. The caller orders the
 * events (newest first is the record default) and filters them by type.
 */

import { Trans } from "@lingui/react/macro";
import { msg, t } from "@lingui/core/macro";
import { i18n, type MessageDescriptor } from "@lingui/core";
import {
  ChevronRightIcon,
  CircleIcon,
  FileIcon,
  MessageSquareIcon,
  PencilLineIcon,
  PlusIcon,
  SignatureIcon,
  TriangleAlertIcon,
} from "lucide-react";
import { labCalendarDayKey } from "@calibra-facil/shared/calendar-date";
import { formatInstant } from "@calibra-facil/shared/format";
import type { SignalTone } from "@calibra-facil/shared/status-vocabulary";
import { useId, useState, type ComponentProps, type ReactNode } from "react";

import { STATUS_TONE } from "../lib/status-tone";
import { cn } from "../lib/utils";
import {
  type CssVarStyle,
  SECTION_TITLE_CLASS,
  SOFT_BLOCK_CLASS,
} from "./record-styles";
import { SegmentedControl } from "./segmented-control";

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
  /** Field name as the user knows it ("Local"). */
  field: string;
  /** Previous value; omit when the field was empty. */
  from?: ReactNode;
  /** New value; omit when the field was cleared. */
  to?: ReactNode;
};

export type TimelineEvent = {
  id: string;
  type: TimelineEventType;
  /** One line: what happened ("Certificado nº 0412/2025 emitido"). */
  title: ReactNode;
  /** Who did it ("Ana Administradora", "Sistema"). */
  actor?: ReactNode;
  /**
   * Who (or which step) the record went to, when the event hands it over
   * ("Rui Revisor", "revisão"): drawn as "actor → handoffTo" in medium weight.
   * Only when the data says so.
   */
  handoffTo?: ReactNode;
  /** When: an instant (Date or ISO string). Drives grouping and `<time>`. */
  at: Date | string;
  /** Replaces the formatted time ("hoje 14:02"). */
  timeLabel?: string;
  /** Tone of the node: ok (conforme, assinado), critical (fora de tolerância), info (em execução). */
  tone?: SignalTone;
  /** Replaces the type's glyph (e.g. a metrology icon). */
  icon?: ReactNode;
  /** Rest of the secondary line, after the actor ("ponto 3/11 · PT-014 rev.3"). */
  meta?: ReactNode;
  /** Field changes of an `edited` event. */
  changes?: ReadonlyArray<TimelineChange>;
  /** Longer detail, collapsed behind a "ver detalhes" toggle. */
  detail?: ReactNode;
};

export type TimelineDensity = "rows" | "default" | "compact";

export type TimelineProps = Omit<ComponentProps<"div">, "children"> & {
  /** Accessible name of the list ("Linha do tempo"). */
  label: string;
  events: ReadonlyArray<TimelineEvent>;
  /** Group events under a heading per laboratory calendar day. */
  groupByDay?: boolean;
  /** Level of the day headings. Default 3 (under a record's h1 + tab h2). */
  headingLevel?: 2 | 3 | 4;
  /** Day heading text. Default "10 de dezembro de 2026" (lab time zone). */
  formatDay?: (at: Date) => string;
  /** Event time text. Default "14:02" when grouped, "10/12/2026, 14:02" otherwise. */
  formatTime?: (at: Date, grouped: boolean) => string;
  /**
   * `rows`: one line per event that expands for detail (the record default).
   * `default`: the detailed two-line feed. `compact`: one plain line per
   * event, time first (decision panel, peek "Últimos eventos").
   * Leave it unset on a record: the timeline starts in `rows` and offers the
   * "Compacto / Detalhado" switch (remembered per viewer).
   */
  density?: TimelineDensity;
  /** Rendered when there are no events. */
  empty?: ReactNode;
};

const TYPE_ICON = {
  created: PlusIcon,
  status: ChevronRightIcon,
  edited: PencilLineIcon,
  signed: SignatureIcon,
  comment: MessageSquareIcon,
  document: FileIcon,
  alert: TriangleAlertIcon,
  other: CircleIcon,
} satisfies Record<TimelineEventType, unknown>;

const HEADING_TAG: Record<2 | 3 | 4, "h2" | "h3" | "h4"> = {
  2: "h2",
  3: "h3",
  4: "h4",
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

/**
 * How an event type reads (T2): `handoff` moves responsibility (actor in
 * medium weight before the title), `routine` is housekeeping (muted title),
 * `plain` is everything else.
 */
const TYPE_WEIGHT: Record<TimelineEventType, "handoff" | "routine" | "plain"> =
  {
    created: "plain",
    status: "handoff",
    edited: "routine",
    signed: "handoff",
    comment: "routine",
    document: "plain",
    alert: "plain",
    other: "routine",
  };

/** The icon dot: a soft tint of the event's tone (neutral: the muted fill). */
const NODE_TONE: Record<SignalTone, string> = {
  ok: `bg-success/10 dark:bg-success/16 ${STATUS_TONE.ok.icon}`,
  critical: `bg-destructive/8 dark:bg-destructive/16 ${STATUS_TONE.critical.icon}`,
  warning: `bg-warning/10 dark:bg-warning/16 ${STATUS_TONE.warning.icon}`,
  info: `bg-info/8 dark:bg-info/16 ${STATUS_TONE.info.icon}`,
  neutral: "bg-muted text-muted-foreground",
};

function toDate(value: Date | string): Date {
  return value instanceof Date ? value : new Date(value);
}

function defaultFormatTime(at: Date, grouped: boolean): string {
  return formatInstant(at, grouped ? "time" : "date-time");
}

// pt-BR writes "2 de dezembro de 2026", not "02 de dezembro" (the shared
// `date-long` style zero-pads the day, which suits a form, not a heading).
function defaultFormatDay(at: Date): string {
  return formatInstant(at, "date-long").replace(/^0(?=\d)/, "");
}

function ChangeValue({
  kind,
  children,
}: {
  kind: "from" | "to";
  children: ReactNode;
}) {
  const Tag = kind === "from" ? "del" : "ins";
  return (
    <Tag
      className={cn(
        "no-underline",
        kind === "from"
          ? "text-muted-foreground line-through decoration-muted-foreground/48"
          : "font-medium text-foreground",
      )}
    >
      <span className="sr-only">{kind === "from" ? t`de` : t`para`} </span>
      {children}
    </Tag>
  );
}

function ChangeLine({ change }: { change: TimelineChange }) {
  return (
    <span className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
      <span className="text-muted-foreground">{change.field}:</span>
      {change.from === undefined ? null : (
        <ChangeValue kind="from">{change.from}</ChangeValue>
      )}
      <ChevronRightIcon
        aria-hidden="true"
        className="size-3 text-muted-foreground/72"
      />
      {change.to === undefined ? (
        <span className="text-muted-foreground">{t`(vazio)`}</span>
      ) : (
        <ChangeValue kind="to">{change.to}</ChangeValue>
      )}
    </span>
  );
}

function Collapsible({
  summary,
  children,
}: {
  summary: string;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const panelId = useId();
  return (
    <div className="mt-1.5">
      <button
        aria-controls={panelId}
        aria-expanded={open}
        className="rounded-sm font-medium text-link text-xs leading-4 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring"
        onClick={() => setOpen((value) => !value)}
        type="button"
      >
        {open ? t`ocultar` : summary}
      </button>
      <div
        className={cn(
          SOFT_BLOCK_CLASS,
          "mt-2 flex flex-col gap-1.5 text-xs leading-4",
        )}
        hidden={!open}
        id={panelId}
      >
        {children}
      </div>
    </div>
  );
}

/** "Tina → Rui": the handoff in medium weight, or the bare actor. */
function Handoff({ event }: { event: TimelineEvent }) {
  return (
    <span className="font-medium text-foreground" data-slot="timeline-handoff">
      {event.actor}
      {event.handoffTo === undefined ? null : (
        <>
          <span aria-hidden="true"> → </span>
          <span className="sr-only"> {t`para`} </span>
          {event.handoffTo}
        </>
      )}
    </span>
  );
}

/** Whether an event says more than its line (meta, changes or detail). */
function eventHasDetail(event: TimelineEvent): boolean {
  return (
    event.meta !== undefined ||
    (event.changes ?? []).length > 0 ||
    event.detail !== undefined
  );
}

/**
 * Whether "Compacto / Detalhado" would change anything: only when more than
 * one event has something past its line. One event (a peek's single entry)
 * or none with detail shows no switch.
 */
export function timelineNeedsDensitySwitch(
  events: ReadonlyArray<TimelineEvent>,
): boolean {
  let withDetail = 0;
  for (const event of events) {
    if (eventHasDetail(event)) withDetail += 1;
    if (withDetail > 1) return true;
  }
  return false;
}

/** The `rows` density: one line, a tone dot on the rail, inline expand. */
function RowItem({ event, time }: { event: TimelineEvent; time: ReactNode }) {
  const [open, setOpen] = useState(false);
  const detailId = useId();
  const changes = event.changes ?? [];
  const weight =
    event.handoffTo !== undefined ? "handoff" : TYPE_WEIGHT[event.type];
  const showHandoff = weight === "handoff" && event.actor !== undefined;
  const expandable = eventHasDetail(event);
  const tone = event.tone ?? "neutral";

  return (
    <li
      className="relative"
      data-expanded={open || undefined}
      data-slot="timeline-row"
      data-type={event.type}
    >
      {/* A click on the line opens it too; links and buttons keep theirs. */}
      {/* oxlint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-static-element-interactions -- the chevron button is the keyboard path */}
      <div
        className={cn(
          "flex min-h-8 items-start gap-3 py-1.5 text-sm leading-5",
          expandable && "cursor-pointer",
        )}
        onClick={(clickEvent) => {
          if (!expandable) return;
          if (
            clickEvent.target instanceof Element &&
            clickEvent.target.closest("a,button") !== null
          ) {
            return;
          }
          setOpen((value) => !value);
        }}
      >
        <span className="w-(--timeline-time) shrink-0">{time}</span>
        <span
          aria-hidden="true"
          className={cn(
            "relative z-10 mt-[7px] size-1.5 shrink-0 rounded-full",
            STATUS_TONE[tone].dot,
          )}
          data-slot="timeline-dot"
        />
        <span
          // One line from 28 rem up; a narrow rail (a side card) wraps.
          className={cn(
            "min-w-0 flex-1 break-words",
            !open && "@md/timeline:truncate",
          )}
          data-slot="timeline-line"
        >
          <span className="sr-only">{i18n._(TYPE_SPOKEN[event.type])}: </span>
          {showHandoff ? (
            <>
              <Handoff event={event} />
              <span aria-hidden="true" className="text-muted-foreground">
                {" · "}
              </span>
            </>
          ) : null}
          <span
            className={
              weight === "routine" ? "text-muted-foreground" : "text-foreground"
            }
          >
            {event.title}
          </span>
          {!showHandoff && event.actor !== undefined ? (
            <span className="text-muted-foreground">
              <span aria-hidden="true">{" · "}</span>
              <span className="sr-only">{t`, por`} </span>
              {event.actor}
            </span>
          ) : null}
        </span>
        {expandable ? (
          <button
            aria-controls={detailId}
            aria-expanded={open}
            aria-label={open ? t`Ocultar detalhes` : t`Mostrar detalhes`}
            className="-my-0.5 grid size-6 shrink-0 place-items-center rounded-md text-muted-foreground outline-none transition-colors hover:bg-accent hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
            onClick={() => setOpen((value) => !value)}
            type="button"
          >
            <ChevronRightIcon
              aria-hidden="true"
              className={cn(
                "size-3.5 transition-transform",
                open && "rotate-90",
              )}
            />
          </button>
        ) : null}
      </div>
      {expandable ? (
        <div
          className="flex flex-col gap-1.5 ps-[calc(var(--timeline-time)+1.5rem+6px)] pb-2 text-muted-foreground text-xs leading-4"
          data-slot="timeline-row-detail"
          hidden={!open}
          id={detailId}
        >
          {event.meta === undefined ? null : <div>{event.meta}</div>}
          {changes.length === 0 ? null : (
            <div
              className={cn(
                SOFT_BLOCK_CLASS,
                "flex w-fit max-w-full flex-col gap-1.5",
              )}
            >
              {changes.map((change) => (
                <ChangeLine change={change} key={change.field} />
              ))}
            </div>
          )}
          {event.detail === undefined ? null : <div>{event.detail}</div>}
        </div>
      ) : null}
    </li>
  );
}

function EventItem({
  event,
  grouped,
  formatTime,
  density,
}: {
  event: TimelineEvent;
  grouped: boolean;
  formatTime: (at: Date, grouped: boolean) => string;
  density: TimelineDensity;
}) {
  const at = toDate(event.at);
  const valid = !Number.isNaN(at.getTime());
  const timeText = event.timeLabel ?? (valid ? formatTime(at, grouped) : "—");
  const time = (
    <time
      className="whitespace-nowrap text-muted-foreground text-xs leading-5 tabular-nums"
      dateTime={valid ? at.toISOString() : undefined}
    >
      {timeText}
    </time>
  );

  if (density === "rows") return <RowItem event={event} time={time} />;

  if (density === "compact") {
    const actor = event.actor;
    return (
      <li
        className="flex items-baseline gap-3 py-1 text-[0.8125rem] text-foreground leading-5"
        data-type={event.type}
      >
        <span className="w-20 shrink-0">{time}</span>
        <span className="min-w-0">
          <span className="sr-only">{i18n._(TYPE_SPOKEN[event.type])}: </span>
          {event.title}
          {actor === undefined ? null : (
            <span className="sr-only">
              <Trans>, por {actor}</Trans>
            </span>
          )}
        </span>
      </li>
    );
  }

  const changes = event.changes ?? [];
  const inlineChange = changes.length === 1 ? changes[0] : undefined;
  const changeCount = changes.length;
  const tone = event.tone ?? "neutral";

  const weight =
    event.handoffTo !== undefined ? "handoff" : TYPE_WEIGHT[event.type];
  const metaParts = [
    event.actor === undefined ? null : weight === "handoff" ? (
      <Handoff event={event} key="actor" />
    ) : (
      <span
        className={
          weight === "routine" ? "text-muted-foreground" : "text-foreground"
        }
        key="actor"
      >
        {event.actor}
      </span>
    ),
    event.meta === undefined ? null : <span key="meta">{event.meta}</span>,
  ].filter((part) => part !== null);
  const TypeIcon = TYPE_ICON[event.type];

  return (
    <li
      className="relative grid grid-cols-[28px_minmax(0,1fr)] gap-x-3 pb-5 @md/timeline:grid-cols-[28px_minmax(0,1fr)_auto] before:absolute before:start-[13.5px] before:top-9 before:bottom-1 before:w-px before:rounded-full before:bg-border last:pb-0 last:before:hidden"
      data-type={event.type}
    >
      <span
        aria-hidden="true"
        className={cn(
          "relative grid size-7 place-items-center rounded-full [&_svg]:size-3.5",
          NODE_TONE[tone],
        )}
      >
        {event.icon ?? <TypeIcon />}
      </span>
      <div className="min-w-0 pt-1">
        <div className="text-foreground text-sm leading-5">
          <span className="sr-only">{i18n._(TYPE_SPOKEN[event.type])}: </span>
          {event.title}
        </div>
        {metaParts.length === 0 ? null : (
          // Each part carries a leading "·" in a 1 rem slot, and the row is
          // shifted left under a clip: the dot that would start a wrapped
          // line is cut away, so no line starts or ends with "·" (PageMeta).
          <div className="mt-0.5 overflow-hidden text-muted-foreground text-xs leading-5">
            <div className="-ms-4 flex flex-wrap items-center">
              {metaParts.map((part) => (
                <span
                  className="inline-flex min-w-0 items-center"
                  key={part.key}
                >
                  <span
                    aria-hidden="true"
                    className="w-4 shrink-0 text-center opacity-60"
                  >
                    ·
                  </span>
                  {part}
                </span>
              ))}
            </div>
          </div>
        )}
        {inlineChange === undefined ? null : (
          <div
            className={cn(SOFT_BLOCK_CLASS, "mt-2 w-fit max-w-full text-xs")}
          >
            <ChangeLine change={inlineChange} />
          </div>
        )}
        {changes.length > 1 ? (
          <Collapsible summary={t`ver alterações (${changeCount})`}>
            {changes.map((change) => (
              <ChangeLine change={change} key={change.field} />
            ))}
          </Collapsible>
        ) : null}
        {event.detail === undefined ? null : (
          <Collapsible summary={t`ver detalhes`}>{event.detail}</Collapsible>
        )}
      </div>
      {/* Right of the event from 28 rem up; under it on a phone. */}
      <div className="col-start-2 @md/timeline:col-start-3 @md/timeline:row-start-1 @md/timeline:pt-1">
        {time}
      </div>
    </li>
  );
}

const DENSITY_STORAGE_KEY = "calibra.timeline.density";

function readStoredDensity(): "rows" | "default" {
  try {
    return globalThis.localStorage?.getItem(DENSITY_STORAGE_KEY) === "default"
      ? "default"
      : "rows";
  } catch {
    return "rows";
  }
}

function storeDensity(value: "rows" | "default") {
  try {
    globalThis.localStorage?.setItem(DENSITY_STORAGE_KEY, value);
  } catch {
    // Private mode or blocked storage: the choice lasts for this view.
  }
}

const DENSITY_OPTIONS = [
  { value: "rows", label: msg`Compacto` },
  { value: "default", label: msg`Detalhado` },
] as const;

/**
 * The viewer's remembered density, for a page that places the switch itself
 * (next to its own filter, so two controls share one row) and passes
 * `density` to the `Timeline`.
 */
export function useTimelineDensity(): [
  "rows" | "default",
  (value: "rows" | "default") => void,
] {
  const [chosen, setChosen] = useState<"rows" | "default">(readStoredDensity);
  const choose = (value: "rows" | "default") => {
    setChosen(value);
    storeDensity(value);
  };
  return [chosen, choose];
}

/** "Compacto / Detalhado": how much each event says (T1). */
export function TimelineDensitySwitch({
  value,
  onValueChange,
}: {
  value: "rows" | "default";
  onValueChange: (value: "rows" | "default") => void;
}) {
  const name = useId();
  const labelId = useId();
  return (
    <div className="flex items-center gap-2" data-slot="timeline-density">
      <span className="sr-only" id={labelId}>
        {t`Densidade da linha do tempo`}
      </span>
      <SegmentedControl
        aria-labelledby={labelId}
        name={name}
        onValueChange={onValueChange}
        options={DENSITY_OPTIONS.map((option) => ({
          value: option.value,
          label: i18n._(option.label),
        }))}
        size="sm"
        value={value}
      />
    </div>
  );
}

export function Timeline({
  label,
  events,
  groupByDay = false,
  headingLevel = 3,
  formatDay = defaultFormatDay,
  formatTime = defaultFormatTime,
  density: densityProp,
  empty,
  className,
  style,
  ...props
}: TimelineProps) {
  const [chosen, choose] = useTimelineDensity();
  const density = densityProp ?? chosen;
  const showSwitch =
    densityProp === undefined && timelineNeedsDensitySwitch(events);
  // The time column of the `rows` density: "16:35" under a day heading,
  // "10/12/2026, 14:02" otherwise. The rail runs through the dots.
  const timeWidth = groupByDay ? "2.75rem" : "7.5rem";
  const rowsStyle: CssVarStyle = { "--timeline-time": timeWidth };
  const listClass =
    density === "rows"
      ? "relative flex flex-col before:absolute before:start-[calc(var(--timeline-time)+0.75rem+2.5px)] before:top-3.5 before:bottom-3.5 before:w-px before:bg-border"
      : "flex flex-col";
  const rootStyle = density === "rows" ? { ...rowsStyle, ...style } : style;
  const densitySwitch = showSwitch ? (
    <TimelineDensitySwitch onValueChange={choose} value={chosen} />
  ) : null;
  if (events.length === 0) {
    return (
      <div className={className} data-slot="timeline" style={style} {...props}>
        {empty ?? (
          <p className="py-3 text-muted-foreground text-sm">
            {t`Nenhum evento registrado.`}
          </p>
        )}
      </div>
    );
  }

  const renderItems = (items: ReadonlyArray<TimelineEvent>) =>
    items.map((event) => (
      <EventItem
        density={density}
        event={event}
        formatTime={formatTime}
        grouped={groupByDay}
        key={event.id}
      />
    ));

  if (!groupByDay) {
    return (
      <div
        className={cn("@container/timeline flex flex-col gap-3", className)}
        data-density={density}
        data-slot="timeline"
        style={rootStyle}
        {...props}
      >
        {densitySwitch ? (
          <div className="flex justify-end">{densitySwitch}</div>
        ) : null}
        <ol aria-label={label} className={listClass}>
          {renderItems(events)}
        </ol>
      </div>
    );
  }

  const groups: Array<{ key: string; at: Date; items: TimelineEvent[] }> = [];
  for (const event of events) {
    const at = toDate(event.at);
    const key = Number.isNaN(at.getTime()) ? "invalid" : labCalendarDayKey(at);
    const last = groups.at(-1);
    if (last !== undefined && last.key === key) last.items.push(event);
    else groups.push({ key, at, items: [event] });
  }
  const Heading = HEADING_TAG[headingLevel];

  return (
    <section
      aria-label={label}
      className={cn(
        "@container/timeline relative flex flex-col",
        density === "rows" ? "gap-4" : "gap-6",
        className,
      )}
      data-density={density}
      data-slot="timeline"
      style={rootStyle}
      {...props}
    >
      {/* Top right, on the first day heading's line. */}
      {densitySwitch ? (
        <div className="flex justify-end @md/timeline:absolute @md/timeline:end-0 @md/timeline:top-0">
          {densitySwitch}
        </div>
      ) : null}
      {groups.map((group, index) => {
        const headingText =
          group.key === "invalid" ? "Data desconhecida" : formatDay(group.at);
        return (
          <div key={`${group.key}-${group.items[0]?.id ?? ""}`}>
            <Heading
              className={cn(
                SECTION_TITLE_CLASS,
                density === "rows" ? "pb-1" : "pb-3",
                // Room for the switch on the first heading's line.
                showSwitch &&
                  index === 0 &&
                  "@md/timeline:flex @md/timeline:min-h-7 @md/timeline:items-center @md/timeline:pe-48",
              )}
            >
              {headingText}
            </Heading>
            <ol aria-label={headingText} className={listClass}>
              {renderItems(group.items)}
            </ol>
          </div>
        );
      })}
    </section>
  );
}
