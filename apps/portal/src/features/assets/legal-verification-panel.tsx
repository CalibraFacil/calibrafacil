import { t } from "@lingui/core/macro";
import { CalendarDaysIcon } from "lucide-react";

import { portalRegulatedIntervalSchema } from "@calibra-facil/contracts/portal-client";
import { Panel, PanelHeader } from "@calibra-facil/ui/instrument-panel";
import type { AssetDetail } from "./types";
import { formatCalendarDate } from "@calibra-facil/shared/format";

/**
 * Track 2 — the regulation-fixed legal-metrology VERIFICATION periodicity (read-only),
 * shown only for LEGAL instruments and INDEPENDENT of the customer-owned calibration
 * interval. The date is INDICATIVE when the Ipem runs the cadence
 * (operationalizedByDelegate) and absent for `not_nationally_fixed` (REQ-MLR-060/061/062).
 */
export function LegalVerificationPanel({ asset }: { asset: AssetDetail }) {
  if (asset.metrologyRegime !== "LEGAL") return null;
  const regulated =
    portalRegulatedIntervalSchema.safeParse(asset.regulatedInterval).data ??
    null;
  const noNationalPeriod =
    !regulated ||
    regulated.kind === "not_nationally_fixed" ||
    !asset.nextLegalVerificationDate;
  const indicative = regulated?.operationalizedByDelegate ?? false;

  return (
    <Panel className="p-5">
      <PanelHeader
        title={t`Verificação — metrologia legal`}
        description={t`Periodicidade fixada por regulamento (Inmetro / RBMLQ-I) — definida pela regulamentação, não editável.`}
      />
      <div className="mt-4 space-y-3">
        <div className="flex items-center gap-2">
          <CalendarDaysIcon className="text-muted-foreground size-4 shrink-0" />
          <span className="text-sm">
            {t`Próxima verificação:`}{" "}
            <span className="font-mono tabular-nums">
              {noNationalPeriod
                ? t`sem periodicidade nacional fixada`
                : formatCalendarDate(
                    asset.nextLegalVerificationDate,
                    "date-medium",
                  )}
            </span>
          </span>
        </div>
        {indicative && !noNationalPeriod ? (
          <p className="text-muted-foreground text-xs text-pretty">{t`Cadência operacionalizada pelo Ipem — data indicativa, não é prazo nacional fixo.`}</p>
        ) : null}
        {regulated ? (
          <p className="text-muted-foreground text-xs text-pretty">
            {regulated.regulationReference}
          </p>
        ) : null}
      </div>
    </Panel>
  );
}
