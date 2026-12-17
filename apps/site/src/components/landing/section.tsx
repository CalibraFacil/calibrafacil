import type { CSSProperties, ReactNode } from "react";
import { ArrowUpRightIcon } from "lucide-react";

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
        "mx-auto w-full max-w-[1280px] px-4 sm:px-6 lg:px-8",
        className,
      )}
    >
      {children}
    </div>
  );
}

export const INSET = "lg:px-8";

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
      className={cn("py-20 sm:py-28 lg:py-32", className)}
    >
      <Container>{children}</Container>
    </section>
  );
}

export function SectionHeading({
  id,
  title,
  continuation,
  className,
}: {
  id: string;
  title: ReactNode;
  continuation?: ReactNode;
  className?: string;
}) {
  return (
    <h2
      id={id}
      {...reveal()}
      className={cn(
        "max-w-[52rem] text-[clamp(1.5rem,1.05rem+1.55vw,2.125rem)] leading-[1.2] font-semibold tracking-[-0.024em] text-tx",
        INSET,
        className,
      )}
    >
      <span className="block [text-wrap:pretty]">{title}</span>
      {continuation ? (
        <span className="block text-tx-2 [text-wrap:pretty]">
          {continuation}
        </span>
      ) : null}
    </h2>
  );
}

export function SectionTitle({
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
        "max-w-[24ch] text-[clamp(1.75rem,1.25rem+1.9vw,2.5rem)] leading-[1.1] font-semibold tracking-[-0.028em] text-tx",
        className,
      )}
    >
      {children}
    </h2>
  );
}

const COLUMNS = {
  1: "",
  2: "lg:grid-cols-2",
  3: "lg:grid-cols-3",
} as const;

export function CellGroup({
  columns = 1,
  className,
  children,
}: {
  columns?: keyof typeof COLUMNS;
  className?: string;
  children: ReactNode;
}) {
  return (
    <div
      className={cn(
        "grid gap-px overflow-hidden rounded-2xl border border-line bg-line",
        COLUMNS[columns],
        className,
      )}
    >
      {children}
    </div>
  );
}

export function Cell({
  className,
  index = 0,
  children,
}: {
  className?: string;
  index?: number;
  children: ReactNode;
}) {
  return (
    <div
      {...reveal(index)}
      className={cn("flex min-w-0 flex-col bg-bg", className)}
    >
      {children}
    </div>
  );
}

export function CellMedia({
  className,
  children,
}: {
  className?: string;
  children: ReactNode;
}) {
  return (
    <div className={cn("relative min-w-0 overflow-hidden", className)}>
      {children}
    </div>
  );
}

export function CellCaption({
  lead,
  link,
  className,
  children,
}: {
  lead: ReactNode;
  link?: { href: string; label: string };
  className?: string;
  children?: ReactNode;
}) {
  return (
    <div
      className={cn(
        "mt-auto flex items-end justify-between gap-6 px-5 pt-5 pb-6 sm:px-8 sm:pb-8",
        className,
      )}
    >
      <div className="max-w-[34rem] text-[0.9375rem] leading-[1.6] text-tx-2 sm:text-base">
        <h3 className="inline font-medium text-tx">{lead}</h3>
        <span className="text-tx">.</span> {children}
      </div>
      {link ? <CircleLink href={link.href} label={link.label} /> : null}
    </div>
  );
}

export function CircleLink({ href, label }: { href: string; label: string }) {
  return (
    <a
      href={href}
      {...EXTERNAL}
      aria-label={label}
      title={label}
      className="group inline-flex size-9 shrink-0 items-center justify-center rounded-full border border-line-2 text-tx-2 transition-[color,border-color,background-color] duration-150 ease-out hover:border-tx-3 hover:bg-ghost hover:text-tx pointer-coarse:size-11"
    >
      <ArrowUpRightIcon
        aria-hidden
        className="size-4 transition-transform duration-150 ease-out group-hover:translate-x-px group-hover:-translate-y-px"
      />
    </a>
  );
}

export const PILL =
  "group inline-flex h-10 items-center justify-center gap-2 rounded-full px-4 text-[0.9375rem] font-medium whitespace-nowrap transition-[background-color,color,transform] duration-150 ease-out active:scale-[0.97] pointer-coarse:h-11";

export const PILL_PRIMARY = cn(
  PILL,
  "bg-tx text-bg hover:bg-[color-mix(in_srgb,var(--c-tx)_86%,var(--c-bg))]",
);

export const PILL_GHOST = cn(
  PILL,
  "bg-ghost text-tx ring-1 ring-line ring-inset hover:bg-ghost-hover",
);

export const PROOF_LINK =
  "group inline-flex min-h-11 items-center gap-1 font-medium text-tx underline decoration-line-2 underline-offset-4 transition-colors duration-150 ease-out hover:decoration-tx sm:min-h-0";

export function reveal(index = 0): {
  "data-reveal": string;
  style: CSSProperties;
} {
  const style: CSSProperties & { "--i": number } = { "--i": index };
  return { "data-reveal": "", style };
}

export const EXTERNAL = {
  target: "_blank",
  rel: "noopener noreferrer",
} as const;
