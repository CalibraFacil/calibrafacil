import { Trans } from "@lingui/react/macro";
import { t } from "@lingui/core/macro";
import { CheckIcon, ChevronRightIcon, LockIcon } from "lucide-react";
import { type ComponentProps, type CSSProperties, useState } from "react";

import { useMountEffect } from "../hooks/use-mount-effect";
import { cn } from "../lib/utils";
import { TabsList, TabsTrigger } from "./tabs";
import { Tooltip, TooltipContent, TooltipPrimitive } from "./tooltip";

export type StageTabState =
  | "done"
  | "current"
  | "waiting"
  | "next"
  | "blocked"
  | "skipped";

export type StageTab<TValue extends string = string> = {
  value: TValue;
  label: string;
  state: StageTabState;
  caption: string;
  current: boolean;
  reason?: string;
};

export const STAGE_TAB_CLASS =
  "h-auto shrink-0 grow-0 flex-col items-start justify-start gap-0.5 px-3 py-2 text-start max-sm:px-2.5 max-sm:text-sm sm:h-auto";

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

function revealActiveTab(list: HTMLElement | null) {
  if (!list || list.scrollWidth <= list.clientWidth) return;
  const tab =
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

function RevealActive({ list }: { list: HTMLElement | null }) {
  useMountEffect(() => {
    const frame = requestAnimationFrame(() => revealActiveTab(list));
    return () => cancelAnimationFrame(frame);
  });
  return null;
}

export type StageTabsListProps = ComponentProps<typeof TabsList> & {
  activeValue?: string;
};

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
      <TooltipPrimitive.Trigger render={trigger} />
      <TooltipContent side="bottom">{stage.reason}</TooltipContent>
    </Tooltip>
  );
}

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
