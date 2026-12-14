import { Trans } from "@lingui/react/macro";
import { Checkbox } from "@calibra-facil/ui/checkbox";
import { Label } from "@calibra-facil/ui/label";

export function QuoteAcknowledgement({
  checked,
  onCheckedChange,
  disabled,
  total,
}: {
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
  disabled?: boolean;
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
