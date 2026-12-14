import type { ReactNode } from "react";
import { t } from "@lingui/core/macro";

import { cn } from "@calibra-facil/ui/utils";

export const NUMERIC = "font-sans tabular-nums";

export function percent(value: string): string {
  return t`${value} %`;
}

export function Drawing({
  label,
  className,
  children,
}: {
  label: string;
  className?: string;
  children: ReactNode;
}) {
  return (
    <div role="img" aria-label={label} className={cn("select-none", className)}>
      {children}
    </div>
  );
}

export function GumSymbol({ symbol }: { symbol: readonly [string, string] }) {
  const [base, subscript] = symbol;
  return (
    <span className="whitespace-nowrap">
      <i>u</i>(<i>{base}</i>
      <sub className="text-[0.75em]">{subscript}</sub>)
    </span>
  );
}
