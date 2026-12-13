/**
 * StageTracker: the stages of a record's state machine, in flow order, with
 * the current one marked (spec §4 "stage tracker", principle 3 "the state
 * machine draws the UI").
 *
 * The caller maps its machine to stages (this component knows no machine):
 * `done`, `current`, `blocked` (with the reason, shown in a tooltip and always
 * read by screen readers) and `todo`. One optional sentence says what comes
 * next ("Próximo: revisão técnica por um aprovador").
 *
 * - `horizontal`: the record header row (dots, labels, connectors; wraps).
 * - `compact`: a thin segmented bar plus "Em revisão · 3/5", for rows, board
 *   cards and the peek.
 * - `vertical`: a stepper with the detail and reason inline (portal Pedidos).
 * - `list`: one labelled 28 px row per stage with a small marker and a
 *   connector, the `next` sentence directly under the current row (the
 *   peek). Done rows keep their label as is: a regulated record is never
 *   struck through.
 */

import { msg, t } from "@lingui/core/macro";
import { i18n, type MessageDescriptor } from "@lingui/core";
import { CheckIcon, TriangleAlertIcon } from "lucide-react";
import type { ComponentProps, ReactNode } from "react";

import { cn } from "../lib/utils";
import { Tooltip, TooltipPopup, TooltipTrigger } from "./tooltip";

export type StageState = "done" | "current" | "blocked" | "todo";

export type Stage = {
  /** Stable key (the machine state or stage id). */
  id: string;
  /** Stage name ("Em revisão"). */
  label: string;
  state: StageState;
  /** Why the stage is blocked ("Padrão MP-2231 vencido"). Required in spirit for `blocked`. */
  reason?: string;
  /** Sub-state text for a collapsed stage ("Aguardando aprovação do orçamento"). */
  detail?: string;
};

export type StageTrackerProps = Omit<ComponentProps<"div">, "children"> & {
  /** Accessible name ("Etapas da calibração"). */
  label: string;
  stages: ReadonlyArray<Stage>;
  /** One sentence after the tracker: the next command and who can run it. */
  next?: ReactNode;
  variant?: "horizontal" | "compact" | "vertical" | "list";
};

const STATE_SPOKEN: Record<StageState, MessageDescriptor> = {
  done: msg`concluída`,
  current: msg`etapa atual`,
  blocked: msg`bloqueada`,
  todo: msg`pendente`,
};

function spokenState(stage: Stage): string {
  const reason = stage.reason;
  if (stage.state === "blocked" && reason) return t`bloqueada: ${reason}`;
  return i18n._(STATE_SPOKEN[stage.state]);
}

/**
 * The step marker: an ink disc with a check when done, a brand-blue ring
 * around a dot when current (selection colour), a red alert when blocked, an
 * empty hairline circle when still to do.
 */
function Marker({ state, size }: { state: StageState; size: "sm" | "md" }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "relative grid shrink-0 place-items-center rounded-full",
        size === "sm" ? "size-5 [&_svg]:size-3" : "size-6 [&_svg]:size-3.5",
        state === "done" && "bg-primary text-primary-foreground",
        state === "current" &&
          "bg-select-bg text-select ring-[1.5px] ring-select ring-inset",
        state === "blocked" &&
          "bg-destructive/8 text-destructive ring-1 ring-destructive/32 ring-inset dark:bg-destructive/16",
        state === "todo" && "ring-1 ring-foreground/16 ring-inset",
      )}
      data-state={state}
    >
      {state === "done" ? <CheckIcon strokeWidth={2.5} /> : null}
      {state === "current" ? (
        <span
          className={cn(
            "rounded-full bg-select",
            size === "sm" ? "size-1.5" : "size-2",
          )}
        />
      ) : null}
      {state === "blocked" ? <TriangleAlertIcon /> : null}
    </span>
  );
}

/**
 * The 16 px marker of the `list` variant: a filled check in the ok tone when
 * done, a ring in the selection colour when current, an alert when blocked,
 * an empty circle when still to do.
 */
function ListMarker({ state }: { state: StageState }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "relative grid size-4 shrink-0 place-items-center rounded-full [&_svg]:size-2.5",
        state === "done" && "bg-success text-white dark:text-background",
        state === "current" && "ring-[1.5px] ring-select ring-inset",
        state === "blocked" &&
          "bg-destructive/8 text-destructive ring-1 ring-destructive/32 ring-inset dark:bg-destructive/16",
        state === "todo" && "ring-1 ring-foreground/20 ring-inset",
      )}
      data-state={state}
    >
      {state === "done" ? <CheckIcon strokeWidth={3} /> : null}
      {state === "current" ? (
        <span className="size-1.5 rounded-full bg-select" />
      ) : null}
      {state === "blocked" ? <TriangleAlertIcon /> : null}
    </span>
  );
}

function stageLabelClass(state: StageState): string {
  return cn(
    "whitespace-nowrap text-[0.8125rem] leading-5",
    state === "done" && "text-foreground",
    state === "current" && "font-medium text-foreground",
    state === "blocked" && "font-medium text-destructive-foreground",
    state === "todo" && "text-muted-foreground",
  );
}

function NextLine({ children }: { children: ReactNode }) {
  return <p className="text-muted-foreground text-xs leading-4">{children}</p>;
}

function HorizontalStage({ stage }: { stage: Stage }) {
  const content = (
    <>
      <Marker size="sm" state={stage.state} />
      <span className={stageLabelClass(stage.state)}>{stage.label}</span>
      <span className="sr-only">, {spokenState(stage)}</span>
    </>
  );

  if (stage.state === "blocked" && stage.reason) {
    return (
      <Tooltip>
        <TooltipTrigger
          className="-mx-1 flex cursor-help items-center gap-2 rounded-md px-1 outline-none hover:bg-destructive/4 focus-visible:ring-2 focus-visible:ring-ring"
          data-slot="stage-blocked-trigger"
          render={<button type="button" />}
        >
          {content}
        </TooltipTrigger>
        <TooltipPopup>{stage.reason}</TooltipPopup>
      </Tooltip>
    );
  }

  return <span className="flex items-center gap-2">{content}</span>;
}

export function StageTracker({
  label,
  stages,
  next,
  variant = "horizontal",
  className,
  ...props
}: StageTrackerProps) {
  const currentIndex = stages.findIndex(
    (stage) => stage.state === "current" || stage.state === "blocked",
  );
  const focus = currentIndex === -1 ? undefined : stages[currentIndex];

  if (variant === "compact") {
    const focusState = focus === undefined ? "" : spokenState(focus);
    const position = currentIndex + 1;
    const stageCount = stages.length;
    return (
      <div
        aria-label={label}
        className={cn("flex min-w-0 flex-col gap-1.5", className)}
        data-slot="stage-tracker"
        data-variant="compact"
        role="group"
        {...props}
      >
        <ol aria-hidden="true" className="flex gap-1">
          {stages.map((stage) => (
            <li
              className={cn(
                "h-1.5 flex-1 rounded-full",
                stage.state === "done" && "bg-primary/40",
                stage.state === "current" && "bg-select",
                stage.state === "blocked" && "bg-destructive",
                stage.state === "todo" && "bg-input",
              )}
              data-state={stage.state}
              key={stage.id}
            />
          ))}
        </ol>
        <p className="flex min-w-0 items-baseline gap-1.5 text-xs leading-4">
          {focus === undefined ? (
            <span className="text-muted-foreground">
              {stages.every((stage) => stage.state === "done")
                ? t`Concluído`
                : t`Não iniciado`}
            </span>
          ) : (
            <>
              <span
                className={cn(
                  "truncate",
                  stageLabelClass(focus.state),
                  "text-xs leading-4",
                )}
                title={focus.reason}
              >
                {focus.label}
              </span>
              <span className="shrink-0 text-muted-foreground tabular-nums">
                {currentIndex + 1}/{stages.length}
              </span>
              <span className="sr-only">
                {t`, ${focusState}, etapa ${position} de ${stageCount}`}
              </span>
            </>
          )}
        </p>
        {next === undefined ? null : <NextLine>{next}</NextLine>}
      </div>
    );
  }

  if (variant === "list") {
    return (
      <div
        aria-label={label}
        className={cn("flex flex-col", className)}
        data-slot="stage-tracker"
        data-variant="list"
        role="group"
        {...props}
      >
        <ol className="flex flex-col">
          {stages.map((stage, index) => (
            <li
              aria-current={stage.state === "current" ? "step" : undefined}
              className="relative grid grid-cols-[16px_1fr] gap-x-2"
              data-state={stage.state}
              key={stage.id}
            >
              {index < stages.length - 1 ? (
                <span
                  aria-hidden="true"
                  className={cn(
                    // From under this marker to the top of the next one.
                    "absolute start-[7.5px] top-5.5 -bottom-1.5 w-px",
                    stage.state === "done" ? "bg-success/40" : "bg-border",
                  )}
                />
              ) : null}
              <span className="flex h-7 items-center">
                <ListMarker state={stage.state} />
              </span>
              <span
                className={cn(
                  "flex h-7 min-w-0 items-center text-[0.8125rem] leading-5",
                  stage.state === "current" && "font-medium text-foreground",
                  stage.state === "blocked" &&
                    "font-medium text-destructive-foreground",
                  (stage.state === "done" || stage.state === "todo") &&
                    "text-muted-foreground",
                )}
              >
                <span className="truncate">{stage.label}</span>
                <span className="sr-only">, {spokenState(stage)}</span>
              </span>
              {stage === focus && (next !== undefined || focus.detail) ? (
                <div
                  className="col-start-2 flex flex-col gap-0.5 pb-1.5"
                  data-slot="stage-list-next"
                >
                  {focus.detail ? (
                    <p className="text-muted-foreground text-xs leading-4">
                      {focus.detail}
                    </p>
                  ) : null}
                  {focus.state === "blocked" && focus.reason ? (
                    <p className="text-destructive-foreground text-xs leading-4">
                      {focus.reason}
                    </p>
                  ) : null}
                  {next === undefined ? null : <NextLine>{next}</NextLine>}
                </div>
              ) : null}
            </li>
          ))}
        </ol>
        {focus === undefined && next !== undefined ? (
          <div className="ps-6 pt-1">
            <NextLine>{next}</NextLine>
          </div>
        ) : null}
      </div>
    );
  }

  if (variant === "vertical") {
    return (
      <div
        aria-label={label}
        className={cn("flex flex-col gap-3", className)}
        data-slot="stage-tracker"
        data-variant="vertical"
        role="group"
        {...props}
      >
        <ol className="flex flex-col">
          {stages.map((stage, index) => (
            <li
              aria-current={stage.state === "current" ? "step" : undefined}
              className="relative grid grid-cols-[24px_1fr] gap-x-3 pb-5 last:pb-0"
              data-state={stage.state}
              key={stage.id}
            >
              {index < stages.length - 1 ? (
                <span
                  aria-hidden="true"
                  className={cn(
                    "absolute start-[11.5px] top-7 bottom-1 w-px rounded-full",
                    stage.state === "done" ? "bg-primary/32" : "bg-border",
                  )}
                />
              ) : null}
              <Marker size="md" state={stage.state} />
              <div className="flex min-w-0 flex-col gap-0.5 pt-0.5">
                <div
                  className={cn(
                    stageLabelClass(stage.state),
                    "whitespace-normal text-sm leading-5",
                  )}
                >
                  {stage.label}
                  <span className="sr-only">
                    , {i18n._(STATE_SPOKEN[stage.state])}
                  </span>
                </div>
                {stage.detail ? (
                  <div className="text-muted-foreground text-xs leading-4 tabular-nums">
                    {stage.detail}
                  </div>
                ) : null}
                {stage.state === "blocked" && stage.reason ? (
                  <div className="text-destructive-foreground text-xs leading-4">
                    {stage.reason}
                  </div>
                ) : null}
              </div>
            </li>
          ))}
        </ol>
        {next === undefined ? null : <NextLine>{next}</NextLine>}
      </div>
    );
  }

  return (
    <div
      aria-label={label}
      className={cn("flex min-w-0 flex-col gap-2.5", className)}
      data-slot="stage-tracker"
      data-variant="horizontal"
      role="group"
      {...props}
    >
      {/* Each stage carries its connector in a 3.5 rem slot before it, and the
          list is shifted left by that slot under a clip (with a 4 px margin
          for the focus ring), so a wrapped line never starts with a
          connector. */}
      <div className="-m-1 overflow-hidden p-1">
        <ol className="-ms-14 flex flex-wrap items-center gap-y-2.5">
          {stages.map((stage) => (
            <li
              aria-current={stage.state === "current" ? "step" : undefined}
              className="flex items-center"
              data-state={stage.state}
              key={stage.id}
            >
              <span
                aria-hidden="true"
                className={cn(
                  "mx-3 h-px w-8 rounded-full",
                  stage.state === "todo" ? "bg-border" : "bg-primary/32",
                )}
              />
              <HorizontalStage stage={stage} />
            </li>
          ))}
        </ol>
      </div>
      {focus?.detail ? (
        <p className="text-muted-foreground text-xs leading-4">
          {focus.detail}
        </p>
      ) : null}
      {next === undefined ? null : <NextLine>{next}</NextLine>}
    </div>
  );
}
