import { plural, t } from "@lingui/core/macro";
import { Checkbox } from "@calibra-facil/ui/checkbox";
import { Label } from "@calibra-facil/ui/label";
import { formatMoney } from "@calibra-facil/shared/format";
import {
  approvedQuoteCents,
  quoteItemDecision,
} from "@calibra-facil/shared/quote-optionals";

type OptionalLine = {
  id: number;
  description: string;
  totalPriceCents: number;
  optional?: boolean;
};

type DecidedQuote = {
  status: string;
  totalCents: number;
  approvedOptionalItemIds?: number[];
};

function optionalsCountLabel(count: number): string {
  return plural(count, {
    0: "sem opcionais",
    one: "com # opcional",
    other: "com # opcionais",
  });
}

export function approvalQuestion(
  total: string,
  chosen: ReadonlyArray<{ description: string }>,
): string {
  const [only] = chosen;
  if (chosen.length === 1 && only) {
    const optional = only.description;
    return t`Aprovar o orçamento de ${total}, com o opcional ${optional}?`;
  }
  const optionals = optionalsCountLabel(chosen.length);
  return t`Aprovar o orçamento de ${total}, ${optionals}?`;
}

export function optionalTag(
  item: OptionalLine,
  quote: DecidedQuote,
): string | null {
  switch (quoteItemDecision(item, quote)) {
    case "offered":
      return t`opcional`;
    case "accepted":
      return t`Opcional aceito`;
    case "left_out":
      return t`Opcional deixado de fora`;
    case "required":
      return null;
  }
}

export function approvedCentsOf(
  quote: DecidedQuote,
  items: ReadonlyArray<OptionalLine>,
  chosen: ReadonlyArray<number>,
): number {
  return approvedQuoteCents(quote, items, chosen);
}

export function hasOptionals(items: ReadonlyArray<OptionalLine>): boolean {
  return items.some((item) => item.optional === true);
}

export function QuoteOptionalsChoice({
  items,
  quote,
  chosen,
  onChosenChange,
  currency,
  disabled,
}: {
  items: ReadonlyArray<OptionalLine>;
  quote: DecidedQuote;
  chosen: ReadonlyArray<number>;
  onChosenChange: (chosen: number[]) => void;
  currency: string | undefined;
  disabled?: boolean;
}) {
  const optionals = items.filter((item) => item.optional === true);
  if (optionals.length === 0) return null;
  const total = formatMoney(approvedQuoteCents(quote, items, chosen), currency);
  const count = optionalsCountLabel(
    optionals.filter((item) => chosen.includes(item.id)).length,
  );

  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="mb-1 text-sm font-medium">{t`Opcionais`}</legend>
      <p className="text-sm text-muted-foreground text-pretty">
        {t`Marque os opcionais que você quer incluir. Eles não entram no total até você marcar.`}
      </p>
      {optionals.map((item) => (
        <Label
          key={item.id}
          className="flex min-h-10 items-center justify-between gap-3 text-sm font-normal"
        >
          <span className="flex items-center gap-2.5">
            <Checkbox
              checked={chosen.includes(item.id)}
              onCheckedChange={(checked) =>
                onChosenChange(
                  checked
                    ? [...chosen.filter((id) => id !== item.id), item.id]
                    : chosen.filter((id) => id !== item.id),
                )
              }
              disabled={disabled}
            />
            <span className="text-pretty">{item.description}</span>
          </span>
          <span className="shrink-0 text-muted-foreground tabular-nums">
            {formatMoney(item.totalPriceCents, currency)}
          </span>
        </Label>
      ))}
      <p
        role="status"
        className="border-t pt-2 text-sm font-medium tabular-nums"
      >
        {t`Total aprovado: ${total} (${count})`}
      </p>
    </fieldset>
  );
}
