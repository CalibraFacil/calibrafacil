import type { ReactNode } from "react";

import { cn } from "@calibra-facil/ui/utils";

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
        "mx-auto w-full max-w-[1264px] px-4 sm:px-6 lg:px-8",
        className,
      )}
    >
      {children}
    </div>
  );
}

export function Band({
  id,
  labelledBy,
  className,
  children,
}: {
  id: string;
  labelledBy: string;
  className?: string;
  children: ReactNode;
}) {
  return (
    <section
      id={id}
      aria-labelledby={labelledBy}
      className={cn("py-20 sm:py-28 lg:py-36", className)}
    >
      <Container>{children}</Container>
    </section>
  );
}

function SectionTitle({
  id,
  className,
  children,
}: {
  id: string;
  className?: string;
  children: ReactNode;
}) {
  return (
    <h2
      id={id}
      className={cn(
        "max-w-[17ch] text-[clamp(2.125rem,1.35rem+2.9vw,3.75rem)] leading-[1.02] font-medium tracking-[-0.042em] text-tx",
        className,
      )}
    >
      {children}
    </h2>
  );
}

export function SectionHead({
  id,
  title,
  children,
}: {
  id: string;
  title: ReactNode;
  children?: ReactNode;
}) {
  return (
    <div className={cn(SPLIT, "gap-y-5 lg:items-end")}>
      <SectionTitle id={id}>{title}</SectionTitle>
      {children ? (
        <p className={cn(LEAD, "max-w-[30rem] lg:pb-2")}>{children}</p>
      ) : null}
    </div>
  );
}

export const SPLIT =
  "grid lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)] lg:gap-x-16";

export const DISPLAY =
  "text-[clamp(2.75rem,1.5rem+4.9vw,5.75rem)] leading-[0.95] font-medium tracking-[-0.05em] text-tx";

export const LEAD =
  "text-[1.0625rem] leading-[1.55] text-tx-2 sm:text-[1.25rem] sm:tracking-[-0.012em]";

export const BODY = "text-[0.9375rem] leading-[1.6] text-tx-2 sm:text-base";

const BUTTON =
  "inline-flex h-11 items-center justify-center gap-2 rounded-[10px] px-5 text-[0.9375rem] font-medium whitespace-nowrap transition-[background-color,transform] duration-150 ease-out active:scale-[0.97]";

export const BUTTON_PRIMARY = cn(
  BUTTON,
  "bg-tx text-bg hover:bg-[color-mix(in_srgb,var(--c-tx)_84%,var(--c-bg))]",
);

export const BUTTON_QUIET = cn(BUTTON, "bg-ghost text-tx hover:bg-ghost-hover");

export const TEXT_LINK =
  "font-medium text-tx underline decoration-line-2 underline-offset-[5px] transition-colors duration-150 ease-out hover:decoration-tx pointer-coarse:inline-flex pointer-coarse:min-h-11 pointer-coarse:items-center";

export const EXTERNAL = {
  target: "_blank",
  rel: "noopener noreferrer",
} as const;
