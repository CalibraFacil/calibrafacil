import type { ReactNode } from "react";
import { HugeiconsIcon, type IconSvgElement } from "@hugeicons/react";
import { ArrowRight01Icon } from "@hugeicons/core-free-icons";

import { Skeleton } from "@calibra-facil/ui/skeleton";
import { cn } from "@calibra-facil/ui/utils";

/**
 * The phone layout of a list: a card of stacked rows, one whole-row link each.
 * A list renders it instead of its `DataTable` below `md` (`useIsMobile` from
 * `@calibra-facil/ui/use-mobile`; one layout at a time, never both mounted and
 * one hidden by CSS), so a phone reads a title, a subtitle and two or three
 * facts per row instead of scrolling a wide table sideways. Same shape as the
 * lab app's `StackedRows` (the portal cannot import apps/web).
 */
export function StackedRows({
  label,
  className,
  children,
}: {
  /** Accessible name of the list ("Equipamentos"). */
  label: string;
  className?: string;
  children: ReactNode;
}) {
  return (
    <ul
      aria-label={label}
      data-slot="stacked-rows"
      className={cn(
        "divide-y overflow-hidden rounded-xl border bg-card shadow-xs/5",
        className,
      )}
    >
      {children}
    </ul>
  );
}

type RowLinkProps = { className: string; children: ReactNode };

export function StackedRow({
  link,
  icon,
  title,
  subtitle,
  badge,
  facts,
}: {
  /**
   * Renders the row's link: `link={(p) => <Link to="…" params={…} {...p} />}`.
   * It receives the row's className and content.
   */
  link: (props: RowLinkProps) => ReactNode;
  icon?: IconSvgElement;
  title: ReactNode;
  subtitle?: ReactNode;
  /** Right of the title: a status badge. */
  badge?: ReactNode;
  /** Small muted facts under the subtitle. Empty ones are skipped. */
  facts?: ReadonlyArray<ReactNode>;
}) {
  const shownFacts = facts?.filter(Boolean) ?? [];
  return (
    <li data-slot="stacked-row">
      {link({
        className:
          "flex items-start gap-3 px-3.5 py-3 outline-none hover:bg-accent/48 focus-visible:bg-accent focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset",
        children: (
          <>
            {icon ? (
              <span className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-lg bg-muted text-muted-foreground">
                <HugeiconsIcon icon={icon} aria-hidden className="size-4.5" />
              </span>
            ) : null}
            <span className="flex min-w-0 flex-1 flex-col gap-0.5">
              {/* The badge wraps onto its own line when the title (an
                  identifier that never breaks mid-token) leaves it no room. */}
              <span className="flex min-w-0 flex-wrap items-start justify-between gap-x-2 gap-y-1">
                <span className="min-w-0 text-sm font-medium">{title}</span>
                {badge ? <span className="shrink-0">{badge}</span> : null}
              </span>
              {subtitle ? (
                <span className="truncate text-sm text-muted-foreground">
                  {subtitle}
                </span>
              ) : null}
              {shownFacts.length > 0 ? (
                <span className="mt-0.5 flex flex-wrap gap-x-3 gap-y-0.5 text-xs text-muted-foreground tabular-nums">
                  {shownFacts.map((fact, index) => (
                    <span key={index}>{fact}</span>
                  ))}
                </span>
              ) : null}
            </span>
            <HugeiconsIcon
              icon={ArrowRight01Icon}
              aria-hidden
              className="mt-2 size-4 shrink-0 text-muted-foreground/60"
            />
          </>
        ),
      })}
    </li>
  );
}

/** Placeholder rows while a phone list loads. */
export function StackedRowsSkeleton({
  rows = 4,
  label = "Carregando",
}: {
  rows?: number;
  /** Accessible name of the loading list ("Carregando equipamentos"). */
  label?: string;
}) {
  return (
    <div
      role="status"
      aria-busy="true"
      aria-label={label}
      className="divide-y overflow-hidden rounded-xl border bg-card"
    >
      {Array.from({ length: rows }).map((_row, index) => (
        <div key={index} className="flex items-start gap-3 px-3.5 py-3">
          <Skeleton className="size-8 rounded-lg" />
          <div className="flex flex-1 flex-col gap-2">
            <Skeleton className="h-4 w-2/3" />
            <Skeleton className="h-3.5 w-1/2" />
          </div>
        </div>
      ))}
    </div>
  );
}
