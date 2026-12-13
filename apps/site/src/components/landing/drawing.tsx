import type { ReactNode } from "react";
import { t } from "@lingui/core/macro";

import { cn } from "@calibra-facil/ui/utils";

/*
 * The product drawings: HTML/CSS built with the app's vocabulary (status
 * pills, stage tabs, "Sua decisão") and the one example calibration whose
 * numbers come from the math engine (calibration-example.ts). They are
 * pictures, not interfaces: each exposes one `role="img"` with a text
 * alternative, and its inner markup is presentational.
 */

/**
 * Numbers and identifiers: the page's one face with tabular figures, so a
 * column of numbers lines up and the big ±U reads in the same voice as the
 * tables. The mono face is kept for commands.
 */
export const NUMERIC = "font-sans tabular-nums";

/**
 * A number already written in the page's format, as a percentage: "17,0 %"
 * in pt-BR (a space before the sign, as the ABNT writes it), "17.0%" in
 * English.
 */
export function percent(value: string): string {
  return t`${value} %`;
}

export function Drawing({
  label,
  className,
  children,
}: {
  /** What the drawing shows, read in place of its markup. */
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

/** u(δI_rep), typeset as the GUM writes it: italic symbols, real subscripts. */
export function GumSymbol({ symbol }: { symbol: readonly [string, string] }) {
  const [base, subscript] = symbol;
  return (
    <span className="whitespace-nowrap">
      <i>u</i>(<i>{base}</i>
      <sub className="text-[0.75em]">{subscript}</sub>)
    </span>
  );
}
