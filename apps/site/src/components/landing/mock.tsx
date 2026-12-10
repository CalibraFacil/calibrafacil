import type { ReactNode } from "react";

import { cn } from "@calibra-facil/ui/utils";

/*
 * The frame every product illustration on the page sits in. The illustrations
 * are drawn with the product's own tokens and components (StatusBadge, the
 * metrology icons, Geist Mono for identifiers and numbers), so they change
 * with the theme the way the app does. They are pictures, not interfaces: the
 * Bench exposes one `role="img"` with a text alternative and hides the inner
 * markup from assistive technology.
 */

/** The tinted, gridded surface an illustration rests on. */
export function Bench({
  label,
  className,
  children,
}: {
  /** What the illustration shows, read in place of its markup. */
  label: string;
  className?: string;
  children: ReactNode;
}) {
  return (
    <div
      role="img"
      aria-label={label}
      className={cn(
        "site-bench flex items-center justify-center p-4 select-none sm:p-8",
        className,
      )}
    >
      {children}
    </div>
  );
}

/** A product window: a title bar with the screen's location, then the body. */
export function MockWindow({
  title,
  trailing,
  className,
  children,
}: {
  title: ReactNode;
  trailing?: ReactNode;
  className?: string;
  children: ReactNode;
}) {
  return (
    <div className={cn("site-window w-full", className)}>
      <div className="flex h-10 items-center justify-between gap-3 border-b px-3.5">
        <span className="flex min-w-0 items-center gap-2.5">
          <span aria-hidden className="flex shrink-0 gap-1.5">
            <span className="size-2.5 rounded-full bg-foreground/10" />
            <span className="size-2.5 rounded-full bg-foreground/10" />
            <span className="size-2.5 rounded-full bg-foreground/10" />
          </span>
          <span className="truncate font-mono text-[0.6875rem] text-muted-foreground">
            {title}
          </span>
        </span>
        {trailing}
      </div>
      {children}
    </div>
  );
}

/** A small uppercase mono label, as the app uses over grouped values. */
export function MockLabel({
  className,
  children,
}: {
  className?: string;
  children: ReactNode;
}) {
  return (
    <span
      className={cn(
        "font-mono text-[0.625rem] font-medium tracking-[0.08em] text-muted-foreground uppercase",
        className,
      )}
    >
      {children}
    </span>
  );
}
