/**
 * Instrument-panel primitives — the shared visual language for the metrology
 * console: certificate review/quality-record screens and the asset registry.
 *
 * Styled as coss/ui surfaces: a Panel is a coss Card (alpha hairline border,
 * `shadow-xs`, one-pixel inner highlight), a SignalTile is a KPI tile (label,
 * large tabular value, optional sub-line) tinted by its tone, and the
 * blueprint grid is a quiet hairline key/value grid. Enter animations are
 * split into semantic chunks and staggered.
 */
import { SignalTone } from "@calibra-facil/shared/status-vocabulary";
import { motion, type Variants } from "motion/react";
import type { ComponentProps, ReactNode } from "react";
import { HugeiconsIcon } from "@hugeicons/react";
import { InformationCircleIcon } from "@hugeicons/core-free-icons";

import { Tooltip, TooltipContent, TooltipTrigger } from "./tooltip";
import { cn } from "../lib/utils";
import { ACTION_BUTTON_CLASS, PANEL_CLASS } from "../lib/panel-styles";

export { ACTION_BUTTON_CLASS };
export type { SignalTone };

/**
 * Formerly a decorative blueprint grid behind a panel. The coss look keeps
 * data surfaces plain, so it renders nothing; the export stays so existing
 * call sites keep compiling.
 */
export function BlueprintOverlay(_props: { className?: string }) {
  return null;
}

export function Panel({
  className,
  children,
  ...props
}: ComponentProps<"section">) {
  return (
    <section
      data-slot="panel"
      className={cn(PANEL_CLASS, className)}
      {...props}
    >
      {children}
    </section>
  );
}

export function PanelHeader({
  title,
  description,
  action,
  className,
  level = 2,
}: {
  title: ReactNode;
  description?: ReactNode;
  action?: ReactNode;
  className?: string;
  /** 1 when the panel header is the page's title. */
  level?: 1 | 2;
}) {
  const Heading = level === 1 ? "h1" : "h2";
  return (
    <div
      data-slot="panel-header"
      className={cn(
        "flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between",
        className,
      )}
    >
      <div className="min-w-0">
        <Heading
          className={cn(
            "text-balance font-heading font-semibold tracking-tight",
            level === 1 ? "text-xl sm:text-2xl" : "text-base",
          )}
        >
          {title}
        </Heading>
        {description ? (
          <p className="mt-1 text-pretty text-sm text-muted-foreground">
            {description}
          </p>
        ) : null}
      </div>
      {action ? (
        <div className="flex flex-wrap items-center gap-2 sm:justify-end">
          {action}
        </div>
      ) : null}
    </div>
  );
}

/**
 * Small info affordance — an "ⓘ" that reveals a regulatory/explanatory note on
 * hover or focus. Use it to attach the exact ISO/IEC 17025 clause or GUM concept
 * to a label instead of crowding the UI with prose.
 */
export function InfoHint({
  children,
  label = "Mais informações",
  side = "top",
  className,
}: {
  children: ReactNode;
  label?: string;
  side?: "top" | "right" | "bottom" | "left";
  className?: string;
}) {
  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <button
            type="button"
            aria-label={label}
            className={cn(
              "relative inline-flex size-5 items-center justify-center rounded-full text-muted-foreground/72 outline-none transition-colors hover:text-foreground focus-visible:text-foreground focus-visible:ring-2 focus-visible:ring-ring before:absolute before:-inset-2.5 before:content-['']",
              className,
            )}
          />
        }
      >
        <HugeiconsIcon icon={InformationCircleIcon} className="size-3.5" />
      </TooltipTrigger>
      <TooltipContent side={side} className="max-w-xs leading-relaxed">
        {children}
      </TooltipContent>
    </Tooltip>
  );
}

// The KPI tile lives with its strip container (`stat-strip.tsx`); re-exported
// here so existing `instrument-panel` imports keep working.
export { SignalTile } from "./stat-strip";

/** A single key/value cell inside a hairline-separated info grid. */
export function BlueprintField({
  label,
  children,
  mono = false,
  className,
}: {
  label: ReactNode;
  children: ReactNode;
  mono?: boolean;
  className?: string;
}) {
  return (
    <div data-slot="blueprint-field" className={cn("bg-card p-3", className)}>
      <p className="text-xs font-medium text-muted-foreground">{label}</p>
      <div className={cn("mt-1 text-sm", mono && "font-mono tabular-nums")}>
        {children}
      </div>
    </div>
  );
}

/** A hairline key/value grid: cells separated by 1px border-coloured gaps. */
export function BlueprintGrid({
  className,
  children,
}: {
  className?: string;
  children: ReactNode;
}) {
  return (
    <div
      data-slot="blueprint-grid"
      className={cn(
        "grid gap-px overflow-hidden rounded-xl border bg-border",
        className,
      )}
    >
      {children}
    </div>
  );
}

// — Enter animation: split + stagger, subtle, spring with bounce 0 —

const GROUP_VARIANTS: Variants = {
  hidden: {},
  show: { transition: { staggerChildren: 0.06, delayChildren: 0.03 } },
};

const ITEM_VARIANTS: Variants = {
  hidden: { opacity: 0, y: 8 },
  show: {
    opacity: 1,
    y: 0,
    transition: { type: "spring", duration: 0.3, bounce: 0 },
  },
};

export function StaggerGroup({
  className,
  children,
}: {
  className?: string;
  children: ReactNode;
}) {
  return (
    <motion.div
      variants={GROUP_VARIANTS}
      initial="hidden"
      animate="show"
      className={className}
    >
      {children}
    </motion.div>
  );
}

export function StaggerItem({
  className,
  children,
}: {
  className?: string;
  children: ReactNode;
}) {
  return (
    <motion.div variants={ITEM_VARIANTS} className={cn("min-w-0", className)}>
      {children}
    </motion.div>
  );
}
