import type { ReactNode } from "react";

import { cn } from "@calibra-facil/ui/utils";

/** The page column: 16px gutters on a phone, 1200px wide at most. */
export function Container({
  className,
  children,
}: {
  className?: string;
  children: ReactNode;
}) {
  return (
    <div
      className={cn(
        "mx-auto w-full max-w-[1200px] px-4 sm:px-6 lg:px-8",
        className,
      )}
    >
      {children}
    </div>
  );
}

/**
 * A short mono label above a heading, with a ruler's tick marks running out
 * from it: the page's way of saying "this is a measured, numbered thing".
 */
function Eyebrow({
  index,
  children,
  className,
}: {
  index?: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <p
      className={cn(
        "flex items-center gap-3 font-mono text-xs font-medium tracking-[0.08em] text-muted-foreground uppercase",
        className,
      )}
    >
      {index ? (
        <span className="text-primary tabular-nums">{index}</span>
      ) : null}
      <span>{children}</span>
      <span
        aria-hidden
        className="site-ruler hidden max-w-24 flex-1 sm:block"
      />
    </p>
  );
}

export function SectionHeading({
  id,
  eyebrow,
  index,
  title,
  lede,
  className,
}: {
  /** The id of the h2, for the section's aria-labelledby. */
  id: string;
  eyebrow: string;
  index?: string;
  title: string;
  lede?: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("max-w-[44rem]", className)}>
      <Eyebrow index={index}>{eyebrow}</Eyebrow>
      <h2
        id={id}
        className="mt-4 text-[clamp(1.875rem,1.4rem+1.9vw,2.75rem)] leading-[1.08] font-semibold tracking-[-0.025em] text-foreground"
      >
        {title}
      </h2>
      {lede ? (
        <p className="mt-4 max-w-[60ch] text-base leading-relaxed text-muted-foreground sm:text-[1.0625rem]">
          {lede}
        </p>
      ) : null}
    </div>
  );
}

/** Attributes for a link that leaves the site. */
export const EXTERNAL = {
  target: "_blank",
  rel: "noopener noreferrer",
} as const;
