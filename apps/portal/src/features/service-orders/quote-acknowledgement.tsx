import { Trans } from "@lingui/react/macro";
import { Checkbox } from "@calibra-facil/ui/checkbox";
import { Label } from "@calibra-facil/ui/label";

/**
 * The explicit acknowledgement that unlocks "Aprovar orçamento": the customer
 * read the items and authorizes the service at the stated total. Shared by
 * the in-portal quote page and the public (e-mail link) quote page, so both
 * approval paths ask the same thing before an approval goes out.
 */
export function QuoteAcknowledgement({
  checked,
  onCheckedChange,
  disabled,
  total,
}: {
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
  disabled?: boolean;
  /** The quote's total, formatted ("R$ 1.234,00"). */
  total: string;
}) {
  return (
    <Label className="flex items-start gap-2.5 text-sm font-normal">
      <Checkbox
        checked={checked}
        onCheckedChange={(next) => onCheckedChange(next)}
        disabled={disabled}
        className="mt-0.5"
      />
      <span className="text-pretty">
        <Trans>
          Li os itens e autorizo o serviço no valor de{" "}
          <span className="font-medium tabular-nums">{total}</span>.
        </Trans>
      </span>
    </Label>
  );
}
