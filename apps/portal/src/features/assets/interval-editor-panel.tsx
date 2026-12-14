import { plural, t } from "@lingui/core/macro";
import { Trans } from "@lingui/react/macro";
import { useState } from "react";
import { toast } from "@calibra-facil/ui/toast-facade";
import { CalendarDaysIcon, CircleCheckIcon } from "lucide-react";

import { Button } from "@calibra-facil/ui/button";
import { Input } from "@calibra-facil/ui/input";
import { Label } from "@calibra-facil/ui/label";
import { Textarea } from "@calibra-facil/ui/textarea";
import {
  ACTION_BUTTON_CLASS,
  Panel,
  PanelHeader,
} from "@calibra-facil/ui/instrument-panel";
import { useSetAssetInterval } from "./queries";
import type { AssetDetail } from "./types";

export function IntervalEditorPanel({ asset }: { asset: AssetDetail }) {
  const [months, setMonths] = useState(
    asset.calibrationIntervalMonths != null
      ? String(asset.calibrationIntervalMonths)
      : "",
  );
  const [rationale, setRationale] = useState("");

  const mutation = useSetAssetInterval(asset.id, {
    onSuccess: () => {
      toast.success(t`Periodicidade atualizada.`);
      setRationale("");
    },
    onError: (error) => toast.error(error.message),
  });

  const monthsValue = Number(months);
  const monthsValid =
    Number.isInteger(monthsValue) && monthsValue >= 1 && monthsValue <= 120;
  const canSubmit =
    monthsValid && rationale.trim().length > 0 && !mutation.isPending;

  const currentMonths = asset.calibrationIntervalMonths;
  const currentLabel =
    currentMonths != null
      ? plural(currentMonths, {
          0: "0 meses · definida por você",
          one: "# mês · definida por você",
          other: "# meses · definida por você",
        })
      : t`aguardando definição do cliente`;

  return (
    <Panel className="p-5">
      <PanelHeader
        title={t`Periodicidade de calibração`}
        description={t`Você define com que frequência este instrumento deve ser recalibrado — o laboratório não atribui periodicidade.`}
      />
      <div className="mt-4 space-y-4">
        <div className="flex items-center gap-2">
          <CalendarDaysIcon className="text-muted-foreground size-4 shrink-0" />
          <span className="text-sm">
            <Trans>
              Atual:{" "}
              <span className="font-mono tabular-nums">{currentLabel}</span>
            </Trans>
          </span>
        </div>

        <form
          className="space-y-3"
          onSubmit={(event) => {
            event.preventDefault();
            if (!canSubmit) return;
            mutation.mutate({
              intervalMonths: monthsValue,
              rationale: rationale.trim(),
            });
          }}
        >
          <div className="space-y-1.5">
            <Label htmlFor="interval-months">{t`Intervalo (meses)`}</Label>
            <Input
              id="interval-months"
              type="number"
              inputMode="numeric"
              min={1}
              max={120}
              value={months}
              onChange={(event) => setMonths(event.target.value)}
              placeholder={t`Ex.: 12`}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="interval-rationale">{t`Justificativa`}</Label>
            <Textarea
              id="interval-rationale"
              value={rationale}
              onChange={(event) => setRationale(event.target.value)}
              placeholder={t`Motivo (histórico de estabilidade, recomendação do fabricante, intensidade de uso…).`}
              rows={3}
            />
            <p className="text-muted-foreground text-xs text-pretty">{t`A justificativa fica registrada no histórico do instrumento.`}</p>
          </div>
          <Button
            type="submit"
            disabled={!canSubmit}
            className={ACTION_BUTTON_CLASS}
          >
            <CircleCheckIcon />
            {mutation.isPending ? t`Salvando…` : t`Salvar periodicidade`}
          </Button>
        </form>
      </div>
    </Panel>
  );
}
