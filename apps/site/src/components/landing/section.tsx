import type { CSSProperties, ReactNode } from "react";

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
        "mx-auto w-full max-w-[1200px] px-4 sm:px-6 lg:px-8",
        className,
      )}
    >
      {children}
    </div>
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

export const PROOF_LINK =
  "group inline-flex min-h-11 items-center gap-1 font-medium text-tx underline decoration-line-2 underline-offset-4 transition-colors duration-150 ease-out hover:decoration-tx sm:min-h-0";

export const LEDE = "text-base leading-[1.6] text-tx-2 sm:text-[1.0625rem]";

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
