/**
 * Stage tabs: a workflow record's tabs that also show its progress (spec §4,
 * "the state machine draws the UI"). Each tab is a stage of the record's
 * machine with a muted caption of where it stands ("Concluída", "Atual",
 * "Bloqueada"); a stage that cannot be opened yet keeps its place, dimmed,
 * with what unlocks it. The page shows one status sentence under the list.
 *
 * The caller maps its own machine to `StageTab`s; this module knows no
 * machine. Used by every record page (service order, calibration, NC, CAPA,
 * method).
 *
 * - `StageTabsList`: the underline `TabsList`, scrolling sideways on a phone
 *   with a fade on the edge that has more tabs, and the current tab scrolled
 *   into view on mount and whenever `activeValue` changes.
 * - `StageTabTrigger`: one stage (label over caption, a check once done).
 * - `useBlockedStageNote` + `BlockedStageNote`: the reason a blocked stage did
 *   not open, shown under the list (a tap gets no tooltip).
 */

import { Trans } from "@lingui/react/macro";
import { t } from "@lingui/core/macro";
import { CheckIcon, ChevronRightIcon, LockIcon } from "lucide-react";
import { type ComponentProps, type CSSProperties, useState } from "react";

import { useMountEffect } from "../hooks/use-mount-effect";
import { cn } from "../lib/utils";
import { TabsList, TabsTrigger } from "./tabs";
import { Tooltip, TooltipContent, TooltipPrimitive } from "./tooltip";

/**
 * Where a workflow stage stands.
 *
 * - `done`: finished; a success check.
 * - `current`: the stage the work is in now.
 * - `waiting`: the current stage, but someone else has the ball (the customer).
 * - `next`: reachable, not started.
 * - `blocked`: not reachable yet; `reason` says what unlocks it.
 * - `skipped`: this record never needed it ("Não necessário").
 */
export type StageTabState =
  | "done"
  | "current"
  | "waiting"
  | "next"
  | "blocked"
  | "skipped";

export type StageTab<TValue extends string = string> = {
  /** The tab's value (the stage id). */
  value: TValue;
  label: string;
  state: StageTabState;
  /**
   * The muted line under the label: "Concluída", "Atual", "Após a aprovação".
   * Empty draws no line (the check already says "done").
   */
  caption: string;
  /** Where the record stands now (`aria-current="step"`). */
  current: boolean;
  /** Why a `blocked` tab cannot be opened ("Disponível após a aprovação do orçamento"). */
  reason?: string;
};

/**
 * The layout every stage tab shares (also for a plain tab in the same list,
 * e.g. "Linha do tempo"): compact, as wide as its label (`grow-0`), never
 * stretched across the record. On a phone the label keeps the 14 px of the
 * desktop and the padding tightens, so three stages fit a 390 px screen.
 */
export const STAGE_TAB_CLASS =
  "h-auto shrink-0 grow-0 flex-col items-start justify-start gap-0.5 px-3 py-2 text-start max-sm:px-2.5 max-sm:text-sm sm:h-auto";

/** Width of the fade on an edge that hides more tabs (the scroll cue). */
const FADE = "2.5rem";

type Edges = { start: boolean; end: boolean };

function readEdges(list: HTMLElement): Edges {
  const max = list.scrollWidth - list.clientWidth;
  return {
    start: list.scrollLeft > 1,
    end: list.scrollLeft < max - 1,
  };
}

function fadeMask({ start, end }: Edges): CSSProperties | undefined {
  if (!start && !end) return undefined;
  const mask = `linear-gradient(to right, ${start ? "transparent" : "#000"}, #000 ${FADE}, #000 calc(100% - ${FADE}), ${end ? "transparent" : "#000"})`;
  return { maskImage: mask, WebkitMaskImage: mask };
}

/**
 * Scrolls the list so its active tab is fully visible (centred when it had to
 * move). Only the list scrolls, never the page.
 */
function revealActiveTab(list: HTMLElement | null) {
  if (!list || list.scrollWidth <= list.clientWidth) return;
  const tab =
    // By role: the active tab of a plain `TabsList` child is found too.
    list.querySelector<HTMLElement>('[role="tab"][data-active]') ??
    list.querySelector<HTMLElement>('[aria-current="step"]');
  if (!tab) return;
  const left = tab.offsetLeft;
  const right = left + tab.offsetWidth;
  if (left >= list.scrollLeft && right <= list.scrollLeft + list.clientWidth) {
    return;
  }
  list.scrollLeft = Math.max(
    0,
    left - (list.clientWidth - tab.offsetWidth) / 2,
  );
}

/** Renders nothing; keyed by the active value, so it reveals the tab on each change. */
function RevealActive({ list }: { list: HTMLElement | null }) {
  useMountEffect(() => {
    // After the frame in which Base UI marks the new tab active.
    const frame = requestAnimationFrame(() => revealActiveTab(list));
    return () => cancelAnimationFrame(frame);
  });
  return null;
}

export type StageTabsListProps = ComponentProps<typeof TabsList> & {
  /** The open tab's value: when it changes, the list scrolls it into view. */
  activeValue?: string;
};

/**
 * The underline tab list of a record: its stages, or its plain sections on a
 * record without a workflow (one look on every record). Every tab is compact
 * (as wide as its label, left-aligned), never stretched to fill the row.
 * Wider than the screen (a phone), it scrolls sideways without a scrollbar;
 * the edge that hides more tabs fades out, and the open tab is kept in view.
 */
export function StageTabsList({
  activeValue,
  className,
  children,
  style,
  ...props
}: StageTabsListProps) {
  const [list, setList] = useState<HTMLElement | null>(null);
  const [edges, setEdges] = useState<Edges>({ start: false, end: false });
  const update = (element: HTMLElement) => {
    const next = readEdges(element);
    setEdges((previous) =>
      previous.start === next.start && previous.end === next.end
        ? previous
        : next,
    );
  };

  return (
    <div className="relative min-w-0" data-slot="stage-tabs">
      <TabsList
        className={cn(
          "w-full items-stretch justify-start gap-x-1 overflow-x-auto [&>[data-slot=tab-indicator]]:bg-select [&>[role=tab]]:shrink-0 [&>[role=tab]]:grow-0",
          className,
        )}
        data-fade-end={edges.end || undefined}
        data-fade-start={edges.start || undefined}
        data-slot="stage-tabs-list"
        onScroll={(event) => update(event.currentTarget)}
        ref={(element: HTMLDivElement | null) => {
          setList(element);
          if (!element) return;
          update(element);
          if (typeof ResizeObserver === "undefined") return;
          const observer = new ResizeObserver(() => update(element));
          observer.observe(element);
          return () => observer.disconnect();
        }}
        style={{ scrollbarWidth: "none", ...fadeMask(edges), ...style }}
        variant="underline"
        {...props}
      >
        {children}
      </TabsList>
      {/* The cue that more tabs wait on the end edge: a chevron over the fade
          (the faded text alone reads as a clipped label). */}
      {edges.end ? (
        <span
          aria-hidden
          className="pointer-events-none absolute inset-y-0 end-0 flex w-7 items-center justify-end text-muted-foreground"
          data-slot="stage-tabs-more"
        >
          <ChevronRightIcon className="size-4" />
        </span>
      ) : null}
      <RevealActive key={activeValue ?? ""} list={list} />
    </div>
  );
}

/**
 * One tab of a record's stage tabs: the label over a muted caption of its
 * state, a success check once done. A `blocked` tab stays focusable (so its
 * reason is reachable by keyboard and a screen reader) but is `aria-disabled`;
 * the owner of the `Tabs` must ignore a value change to a blocked stage
 * (`useBlockedStageNote().intercept`). The tooltip shows the reason on hover;
 * a tap (touch has no hover) or a click shows it in `BlockedStageNote` under
 * the tab list.
 */
export function StageTabTrigger({ stage }: { stage: StageTab }) {
  const blocked = stage.state === "blocked";
  const trigger = (
    <TabsTrigger
      aria-current={stage.current ? "step" : undefined}
      aria-disabled={blocked ? true : undefined}
      className={cn(
        STAGE_TAB_CLASS,
        blocked &&
          "cursor-not-allowed opacity-64 data-active:text-muted-foreground",
      )}
      data-stage-state={stage.state}
      value={stage.value}
    >
      <span className="flex items-center gap-1.5">
        {stage.state === "done" ? (
          <CheckIcon aria-hidden className="size-3.5 text-success-foreground" />
        ) : blocked ? (
          <LockIcon aria-hidden className="size-3.5" />
        ) : null}
        {stage.label}
      </span>
      {/* The caption stays muted in every state: the check, the lock and the
          selection underline carry the state, so the tabs add no colour. On
          a phone it wraps to a second line instead of widening the tab, so
          the whole caption stays readable and more stages fit on screen. */}
      {/* An empty caption draws nothing: a record whose stages are all done
          (a closed CAPA) lets the check speak and captions only the last. */}
      {stage.caption ? (
        <span
          className="font-normal text-muted-foreground text-xs max-sm:max-w-20 max-sm:whitespace-normal max-sm:text-pretty"
          data-slot="stage-tab-caption"
        >
          <span className="sr-only">, </span>
          {stage.caption}
          {blocked && stage.reason ? (
            <span className="sr-only">{`: ${stage.reason}`}</span>
          ) : null}
        </span>
      ) : null}
    </TabsTrigger>
  );

  if (!blocked || !stage.reason) return trigger;
  return (
    <Tooltip>
      {/* The primitive trigger: the tab keeps data-slot="tabs-tab". */}
      <TooltipPrimitive.Trigger render={trigger} />
      <TooltipContent side="bottom">{stage.reason}</TooltipContent>
    </Tooltip>
  );
}

/**
 * The reason of the blocked stage the user just tried to open: a tap on a
 * touch screen gets no tooltip, so the reason must show on the page. Call
 * `intercept(value)` first in the `Tabs`' `onValueChange`: it returns true
 * (and remembers the stage) for a blocked one, so the caller keeps its tab,
 * and clears the note when an open stage is chosen.
 */
export function useBlockedStageNote(stages: ReadonlyArray<StageTab>): {
  intercept: (value: string) => boolean;
  note: StageTab | null;
} {
  const [tried, setTried] = useState<string | null>(null);
  const note =
    stages.find(
      (stage) => stage.value === tried && stage.state === "blocked",
    ) ?? null;
  return {
    intercept: (value) => {
      const blocked = stages.some(
        (stage) => stage.value === value && stage.state === "blocked",
      );
      setTried(blocked ? value : null);
      return blocked;
    },
    note,
  };
}

/**
 * The reason a blocked stage did not open, under the tab list. Always in the
 * page (empty and visually hidden when there is none) so a screen reader
 * hears it when it appears.
 */
export function BlockedStageNote({ stage }: { stage: StageTab | null }) {
  const label = stage?.label;
  return (
    <p
      aria-live="polite"
      className={
        stage
          ? "flex items-start gap-2 text-pretty text-muted-foreground text-sm"
          : "sr-only"
      }
      data-slot="blocked-stage-note"
      role="status"
    >
      {stage ? (
        <>
          <LockIcon aria-hidden className="mt-0.5 size-4 shrink-0" />
          <span>
            <Trans>
              <span className="font-medium text-foreground">{label}</span> ainda
              não está disponível.
            </Trans>{" "}
            {stage.reason ?? t`Conclua as etapas anteriores.`}
          </span>
        </>
      ) : null}
    </p>
  );
}
