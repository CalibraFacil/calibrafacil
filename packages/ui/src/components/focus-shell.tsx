import { t } from "@lingui/core/macro";
import { CheckIcon, ChevronLeftIcon, TriangleAlertIcon } from "lucide-react";
import type { ComponentProps, ReactNode } from "react";

import { cn } from "../lib/utils";
import { Button } from "./button";
import { isEditableTarget, useWindowKeydown } from "./keyboard";
import { Kbd } from "./kbd";
import { LABEL_CLASS } from "./record-styles";

export type FocusShellProps = Omit<
  ComponentProps<"div">,
  "children" | "title"
> & {
  onExit: () => void;
  exitLabel?: string;
  title: ReactNode;
  status?: ReactNode;
  actions?: ReactNode;
  rail?: ReactNode;
  railLabel?: string;
  railMobile?: ReactNode;
  aside?: ReactNode;
  asideLabel?: string;
  bottomBar?: ReactNode;
  bottomBarLabel?: string;
  landmark?: "main" | "region";
  workLabel?: string;
  disableEscape?: boolean;
  children: ReactNode;
};

function escapeBelongsElsewhere(event: KeyboardEvent): boolean {
  if (event.defaultPrevented || isEditableTarget(event.target)) return true;
  if (typeof document === "undefined") return false;
  return (
    document.querySelector(
      "[role=dialog][data-open],[role=alertdialog][data-open],[role=menu][data-open],[role=listbox][data-open],[data-slot=popover-popup][data-open]",
    ) !== null
  );
}

function WorkArea({
  landmark,
  label,
  className,
  children,
}: {
  landmark: "main" | "region";
  label: string;
  className: string;
  children: ReactNode;
}) {
  if (landmark === "region") {
    return (
      <section
        aria-label={label}
        className={className}
        data-slot="focus-shell-main"
        id="focus-main"
      >
        {children}
      </section>
    );
  }
  return (
    <main className={className} data-slot="focus-shell-main" id="focus-main">
      {children}
    </main>
  );
}

export function FocusShell({
  onExit,
  exitLabel = "Sair",
  title,
  status,
  actions,
  rail,
  railLabel = "Etapas",
  railMobile,
  aside,
  asideLabel = "Resultado",
  bottomBar,
  bottomBarLabel = "Envio",
  landmark = "main",
  workLabel = "Trabalho",
  disableEscape = false,
  className,
  children,
  ...props
}: FocusShellProps) {
  useWindowKeydown((event) => {
    if (
      disableEscape ||
      event.key !== "Escape" ||
      escapeBelongsElsewhere(event)
    )
      return;
    event.preventDefault();
    onExit();
  });

  return (
    <div
      className={cn(
        "grid h-dvh min-h-0 grid-rows-[auto_minmax(0,1fr)_auto] bg-background text-foreground",
        className,
      )}
      data-slot="focus-shell"
      {...props}
    >
      <header
        className="flex min-h-13 flex-wrap items-center gap-x-3 gap-y-1 border-b bg-background px-3 py-2 sm:px-4"
        data-slot="focus-shell-top"
      >
        <Button className="shrink-0" onClick={onExit} size="sm" variant="ghost">
          <ChevronLeftIcon aria-hidden="true" />
          {exitLabel}
          <Kbd aria-hidden="true" className="max-sm:hidden">
            {/* oxlint-disable-next-line calibra/no-unlocalized-strings */}
            Esc
          </Kbd>
        </Button>
        <span aria-hidden="true" className="h-5 w-px shrink-0 bg-border" />
        <div className="min-w-0 flex-1">{title}</div>
        {status === undefined ? null : (
          <div
            aria-live="polite"
            className="flex shrink-0 items-center gap-1.5 text-muted-foreground text-xs max-sm:order-last max-sm:basis-full max-sm:shrink"
          >
            {status}
          </div>
        )}
        {actions === undefined ? null : (
          <div className="shrink-0">{actions}</div>
        )}
      </header>

      <div
        className={cn(
          "grid min-h-0 grid-cols-1 overflow-y-auto lg:overflow-hidden",
          rail !== undefined &&
            aside !== undefined &&
            "lg:grid-cols-[232px_minmax(0,1fr)_308px]",
          rail !== undefined &&
            aside === undefined &&
            "lg:grid-cols-[232px_minmax(0,1fr)]",
          rail === undefined &&
            aside !== undefined &&
            "lg:grid-cols-[minmax(0,1fr)_308px]",
        )}
        data-slot="focus-shell-body"
      >
        {rail === undefined ? null : (
          <nav
            aria-label={railLabel}
            className="hidden min-h-0 overflow-y-auto border-e bg-sidebar px-3 py-4 lg:block"
            data-slot="focus-shell-rail"
          >
            {rail}
          </nav>
        )}
        <WorkArea
          className="flex min-w-0 flex-col lg:min-h-0 lg:overflow-y-auto"
          label={workLabel}
          landmark={landmark}
        >
          {railMobile === undefined ? null : (
            <nav
              aria-label={railLabel}
              className="border-b px-4 py-3 lg:hidden"
              data-slot="focus-shell-rail-mobile"
            >
              {railMobile}
            </nav>
          )}
          <div className="flex-1 px-4 py-5 sm:px-6">{children}</div>
        </WorkArea>
        {aside === undefined ? null : (
          <aside
            aria-label={asideLabel}
            className="min-w-0 border-t bg-sidebar px-4 py-5 lg:min-h-0 lg:overflow-y-auto lg:border-s lg:border-t-0 lg:px-5"
            data-slot="focus-shell-aside"
          >
            {aside}
          </aside>
        )}
      </div>

      {bottomBar === undefined ? null : (
        <section
          aria-label={bottomBarLabel}
          className="flex min-h-15 flex-wrap items-center gap-x-4 gap-y-2 border-t bg-background px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:px-6"
          data-slot="focus-shell-bottom"
        >
          {bottomBar}
        </section>
      )}
    </div>
  );
}

export type FocusStepState = "done" | "current" | "blocked" | "todo";

export type FocusStep = {
  id: string;
  label: string;
  hint?: string;
  state: FocusStepState;
};

export function FocusStepRail({
  steps,
  onSelect,
  heading = "Etapas",
  footer,
}: {
  steps: ReadonlyArray<FocusStep>;
  onSelect?: (id: string) => void;
  heading?: string;
  footer?: ReactNode;
}) {
  return (
    <div className="flex h-full flex-col">
      <h2 className={cn(LABEL_CLASS, "px-2 pb-2")}>{heading}</h2>
      <ol className="flex flex-col gap-0.5">
        {steps.map((step, index) => (
          <li key={step.id}>
            <button
              aria-current={step.state === "current" ? "step" : undefined}
              className={cn(
                "grid w-full grid-cols-[22px_1fr] gap-2.5 rounded-lg p-2 text-start outline-none transition-colors duration-100 hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring",
                step.state === "current" &&
                  "bg-select-bg shadow-[inset_2px_0_0_var(--select)] hover:bg-select-bg",
              )}
              data-state={step.state}
              onClick={
                onSelect === undefined ? undefined : () => onSelect(step.id)
              }
              type="button"
            >
              <span
                aria-hidden="true"
                className={cn(
                  "mt-px grid size-5.5 place-items-center rounded-full font-medium text-[11px] tabular-nums",
                  step.state === "done" && "bg-primary text-primary-foreground",
                  step.state === "current" &&
                    "bg-background text-select ring-[1.5px] ring-select ring-inset",
                  step.state === "blocked" &&
                    "bg-destructive/8 text-destructive-foreground ring-1 ring-destructive/32 ring-inset dark:bg-destructive/16",
                  step.state === "todo" &&
                    "text-muted-foreground ring-1 ring-foreground/16 ring-inset",
                )}
              >
                {step.state === "done" ? (
                  <CheckIcon className="size-3" strokeWidth={2.5} />
                ) : step.state === "blocked" ? (
                  <TriangleAlertIcon className="size-3" />
                ) : (
                  index + 1
                )}
              </span>
              <span className="min-w-0">
                <span
                  className={cn(
                    "block text-[0.8125rem] leading-5",
                    step.state === "todo"
                      ? "text-muted-foreground"
                      : "font-medium text-foreground",
                  )}
                >
                  {step.label}
                </span>
                <span className="sr-only">
                  {step.state === "done"
                    ? t`, concluída`
                    : step.state === "current"
                      ? t`, etapa atual`
                      : step.state === "blocked"
                        ? t`, bloqueada`
                        : ""}
                </span>
                {step.hint === undefined ? null : (
                  <span
                    className={cn(
                      "block text-xs leading-4",
                      step.state === "blocked"
                        ? "text-destructive-foreground"
                        : "text-muted-foreground",
                    )}
                  >
                    {step.hint}
                  </span>
                )}
              </span>
            </button>
          </li>
        ))}
      </ol>
      {footer === undefined ? null : (
        <div className="mt-auto px-2 pt-6 text-muted-foreground text-xs leading-5">
          {footer}
        </div>
      )}
    </div>
  );
}
