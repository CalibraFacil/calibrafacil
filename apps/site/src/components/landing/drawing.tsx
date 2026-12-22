import { t } from "@lingui/core/macro";

export const NUMERIC = "font-sans tabular-nums";

export function percent(value: string): string {
  return t`${value} %`;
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
