import { t } from "@lingui/core/macro";
import { Suspense, lazy } from "react";

import {
  ACTION_BUTTON_CLASS,
  Panel,
  PanelHeader,
} from "@calibra-facil/ui/instrument-panel";
import { Button } from "@calibra-facil/ui/button";
import { Skeleton } from "@calibra-facil/ui/skeleton";
import { useDriftSeries } from "./queries";

// recharts/d3 weigh ~350 kB: only fetch them once a chart is drawn.
const DriftChart = lazy(() =>
  import("./drift-chart").then((module) => ({ default: module.DriftChart })),
);

/**
 * Per-point as-found margin over time toward the tolerance limit (margin 0),
 * with the OLS drift regression drawn when available (ILAC-G24 Method 2).
 * Degrades honestly: fewer than 3 cycles with margins → note, no chart.
 */
export function DriftChartPanel({ assetId }: { assetId: number }) {
  const query = useDriftSeries(assetId);
  const data = query.data;
  const showsChart =
    !query.isError && !!data && data.coverage.cyclesWithMargins >= 3;

  return (
    <Panel className="p-5">
      <PanelHeader
        title={t`Deriva do instrumento`}
        description={
          showsChart
            ? t`Quanto cada ponto medido estava dentro da tolerância quando o instrumento chegou ao laboratório, calibração após calibração. Abaixo de 0, fora de tolerância.`
            : t`Quanto cada ponto medido estava dentro da tolerância quando o instrumento chegou ao laboratório, calibração após calibração.`
        }
      />
      <div className="mt-4 space-y-3">
        {query.isPending ? (
          <Skeleton className="h-56 w-full rounded-xl" />
        ) : query.isError || !data ? (
          <div className="space-y-3">
            <p className="text-muted-foreground text-sm text-pretty">{t`Não foi possível carregar a análise de deriva.`}</p>
            <Button
              variant="outline"
              size="sm"
              onClick={() => query.refetch()}
              className={ACTION_BUTTON_CLASS}
            >{t`Tentar novamente`}</Button>
          </div>
        ) : data.coverage.cyclesWithMargins < 3 ? (
          <p className="text-muted-foreground text-sm text-pretty">
            {t`Ainda não há calibrações suficientes para mostrar a deriva: são precisas 3 com medições na chegada, e este instrumento tem ${{ withMargins: data.coverage.cyclesWithMargins }} de ${{ total: data.coverage.totalCycles }}.`}
          </p>
        ) : (
          <Suspense fallback={<Skeleton className="h-56 w-full rounded-xl" />}>
            <DriftChart data={data} />
          </Suspense>
        )}
        {data ? (
          <p className="text-muted-foreground text-xs text-pretty">
            {data.attribution}
          </p>
        ) : null}
      </div>
    </Panel>
  );
}
