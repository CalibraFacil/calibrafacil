import type { CSSProperties, ReactNode } from "react";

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
 * A section's h2: one short line, 40 → 28 px. Only the hero's h1 runs in two
 * tones; a section heading says one thing and the paragraph under it says
 * the rest.
 */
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

/**
 * A subsection's h3: 20 → 24 px, one step under the h2, so a subsection
 * reads as one and not as a caption.
 */
export function SubTitle({
  id,
  className,
  children,
}: {
  id?: string;
  className?: string;
  children: ReactNode;
}) {
  return (
    <h3
      id={id}
      className={cn(
        "text-[1.25rem] leading-[1.2] font-semibold tracking-[-0.02em] text-tx sm:text-2xl",
        className,
      )}
    >
      {children}
    </h3>
  );
}

/**
 * A link under a claim: the text colour, an underline and an arrow. The
 * accent is kept for data, so a link never outshouts its heading.
 */
export const PROOF_LINK =
  "group inline-flex min-h-11 items-center gap-1 font-medium text-tx underline decoration-line-2 underline-offset-4 transition-colors duration-150 ease-out hover:decoration-tx sm:min-h-0";

/** Body text under a section heading. */
export const LEDE = "text-base leading-[1.6] text-tx-2 sm:text-[1.0625rem]";

/**
 * Marks a block for the entrance on scroll (src/lib/reveal.ts); `index`
 * staggers the blocks of one group by 55 ms each.
 */
export function reveal(index = 0): {
  "data-reveal": string;
  style: CSSProperties;
} {
  const style: CSSProperties & { "--i": number } = { "--i": index };
  return { "data-reveal": "", style };
}

/** Attributes for a link that leaves the site. */
export const EXTERNAL = {
  target: "_blank",
  rel: "noopener noreferrer",
} as const;
