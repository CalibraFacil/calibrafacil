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
  field: string;
  from?: ReactNode;
  to?: ReactNode;
};

export type TimelineEvent = {
  id: string;
  type: TimelineEventType;
  title: ReactNode;
  actor?: ReactNode;
  handoffTo?: ReactNode;
  at: Date | string;
  timeLabel?: string;
  tone?: SignalTone;
  icon?: ReactNode;
  meta?: ReactNode;
  changes?: ReadonlyArray<TimelineChange>;
  detail?: ReactNode;
};

export type TimelineDensity = "rows" | "default" | "compact";

export type TimelineProps = Omit<ComponentProps<"div">, "children"> & {
  label: string;
  events: ReadonlyArray<TimelineEvent>;
  groupByDay?: boolean;
  headingLevel?: 2 | 3 | 4;
  formatDay?: (at: Date) => string;
  formatTime?: (at: Date, grouped: boolean) => string;
  density?: TimelineDensity;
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

function eventHasDetail(event: TimelineEvent): boolean {
  return (
    event.meta !== undefined ||
    (event.changes ?? []).length > 0 ||
    event.detail !== undefined
  );
}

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
      {/* oxlint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-static-element-interactions */}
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
  } catch {}
}

const DENSITY_OPTIONS = [
  { value: "rows", label: msg`Compacto` },
  { value: "default", label: msg`Detalhado` },
] as const;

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
