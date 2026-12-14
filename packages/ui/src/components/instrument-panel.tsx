import { t } from "@lingui/core/macro";
import { SignalTone } from "@calibra-facil/shared/status-vocabulary";
import { motion, type Variants } from "motion/react";
import type { ComponentProps, ReactNode } from "react";
import { InfoIcon } from "lucide-react";

import { Tooltip, TooltipContent, TooltipTrigger } from "./tooltip";
import { cn } from "../lib/utils";
import { ACTION_BUTTON_CLASS, PANEL_CLASS } from "../lib/panel-styles";

export { ACTION_BUTTON_CLASS };
export type { SignalTone };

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

export function InfoHint({
  children,
  label = t`Mais informações`,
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
        <InfoIcon className="size-3.5" />
      </TooltipTrigger>
      <TooltipContent side={side} className="max-w-xs leading-relaxed">
        {children}
      </TooltipContent>
    </Tooltip>
  );
}

export { SignalTile } from "./stat-strip";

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
