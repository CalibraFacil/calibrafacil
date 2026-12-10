import { Suspense, lazy, useState } from "react";
import { Link } from "@tanstack/react-router";
import { Analytics01Icon } from "@hugeicons/core-free-icons";

import { cn } from "@calibra-facil/ui/utils";
import { Skeleton } from "@calibra-facil/ui/skeleton";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
} from "@calibra-facil/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@calibra-facil/ui/table";
import {
  Panel,
  PanelHeader,
  type SignalTone,
} from "@calibra-facil/ui/instrument-panel";
import { PageHeader } from "@calibra-facil/ui/page-header";
import { SignalTile, StatStrip } from "@calibra-facil/ui/stat-strip";
import { PortalPage } from "@/components/portal-page";
import {
  QueryErrorAlert,
  RefetchErrorAlert,
} from "@/components/query-error-alert";
import { RecordIconTile } from "@/components/record-icon-tile";
import { usePortalUnits } from "@/features/fleet/queries";
import { useFleetAnalytics } from "./queries";
import type {
  FleetAnalytics,
  FleetAnalyticsBucket,
  FleetTrendBucket,
} from "./types";
import {
  formatInstant,
  formatPercentPoints,
} from "@calibra-facil/shared/format";

/* -------------------------------------------------------------------------- */
/* Formatting + tone helpers                                                  */
/* -------------------------------------------------------------------------- */

function ootRateTone(rate: number | null): SignalTone {
  if (rate === null) return "neutral";
  if (rate >= 20) return "critical";
  if (rate > 0) return "warning";
  return "ok";
}

function coverageTone(pct: number | null): SignalTone {
  if (pct === null) return "neutral";
  return pct < 70 ? "warning" : "ok";
}

const PERIOD_OPTIONS = [
  { value: "12", label: "Últimos 12 meses" },
  { value: "24", label: "Últimos 24 meses" },
  { value: "36", label: "Últimos 36 meses" },
  { value: "60", label: "Últimos 60 meses" },
];

const BUCKET_OPTIONS: Array<{ value: FleetAnalyticsBucket; label: string }> = [
  { value: "quarter", label: "Por trimestre" },
  { value: "year", label: "Por ano" },
];

/* -------------------------------------------------------------------------- */
/* Page                                                                       */
/* -------------------------------------------------------------------------- */

export function ReliabilityPage() {
  const [periodMonths, setPeriodMonths] = useState("24");
  const [bucket, setBucket] = useState<FleetAnalyticsBucket>("quarter");
  const [unitId, setUnitId] = useState("all");

  const unitsQuery = usePortalUnits();
  const units = unitsQuery.data?.units ?? [];
  const isGroup = units.length > 1;

  const analytics = useFleetAnalytics({
    periodMonths: Number(periodMonths),
    bucket,
    unitId: unitId === "all" ? undefined : Number(unitId),
  });
  const data = analytics.data;

  const periodLabel =
    PERIOD_OPTIONS.find((option) => option.value === periodMonths)?.label ??
    "Período";
  const bucketLabel =
    BUCKET_OPTIONS.find((option) => option.value === bucket)?.label ??
    "Agrupamento";
  const unitLabel =
    unitId === "all"
      ? "Todas as unidades"
      : (units.find((unit) => String(unit.id) === unitId)?.name ?? "Unidade");

  return (
    <PortalPage>
      <PageHeader
        title="Confiabilidade"
        media={<RecordIconTile icon={Analytics01Icon} />}
        description="Como seus instrumentos chegam ao laboratório: quantos estavam fora de tolerância na condição “como recebido” e quais reincidem."
      />

      <div
        role="group"
        aria-label="Filtros dos indicadores"
        className="flex flex-wrap items-center gap-2"
      >
        <Select
          value={periodMonths}
          onValueChange={(value) => setPeriodMonths(String(value))}
        >
          <SelectTrigger aria-label="Período" className="w-full sm:w-48">
            <span>{periodLabel}</span>
          </SelectTrigger>
          <SelectContent>
            {PERIOD_OPTIONS.map((option) => (
              <SelectItem key={option.value} value={option.value}>
                {option.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select
          value={bucket}
          onValueChange={(value) =>
            setBucket(value === "year" ? "year" : "quarter")
          }
        >
          <SelectTrigger aria-label="Agrupamento" className="w-full sm:w-40">
            <span>{bucketLabel}</span>
          </SelectTrigger>
          <SelectContent>
            {BUCKET_OPTIONS.map((option) => (
              <SelectItem key={option.value} value={option.value}>
                {option.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        {isGroup ? (
          <Select
            value={unitId}
            onValueChange={(value) => setUnitId(String(value))}
          >
            <SelectTrigger aria-label="Unidade" className="w-full sm:w-52">
              <span className="truncate">{unitLabel}</span>
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Todas as unidades</SelectItem>
              {units.map((unit) => (
                <SelectItem key={unit.id} value={String(unit.id)}>
                  {unit.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        ) : null}
      </div>

      {analytics.isLoading ? (
        <ReliabilitySkeleton />
      ) : !data ? (
        <QueryErrorAlert
          title="Não foi possível carregar os indicadores"
          onRetry={() => void analytics.refetch()}
          retrying={analytics.isFetching}
        />
      ) : (
        <>
          {analytics.isError ? (
            <RefetchErrorAlert
              onRetry={() => void analytics.refetch()}
              retrying={analytics.isFetching}
            />
          ) : null}
          <ReliabilityContent data={data} />
        </>
      )}
    </PortalPage>
  );
}

const NO_VERDICT_HINT = "sem dados com parecer “como recebido”";

function ReliabilityContent({ data }: { data: FleetAnalytics }) {
  const { totals } = data;
  // With no "como recebido" verdict in the period there is nothing to rate:
  // a 0% rate and "Nenhuma reprovação" would claim a clean record.
  const noVerdicts = totals.known === 0;

  return (
    <>
      {/* Vitals */}
      <div className="flex flex-col gap-2">
        <StatStrip columns={4} aria-label="Indicadores do período">
          <SignalTile
            label="Fora de tolerância"
            value={
              noVerdicts
                ? "—"
                : formatPercentPoints(totals.ootRatePct, { maxDecimals: 1 })
            }
            hint={noVerdicts ? NO_VERDICT_HINT : "na condição “como recebido”"}
            tone={noVerdicts ? "neutral" : ootRateTone(totals.ootRatePct)}
          />
          <SignalTile
            label="Calibrações no período"
            value={totals.jobs}
            hint="aprovadas pelo laboratório"
            tone="neutral"
          />
          <SignalTile
            label="Com parecer"
            value={formatPercentPoints(totals.coveragePct, { maxDecimals: 1 })}
            hint="dos ciclos têm parecer “como recebido”"
            tone={coverageTone(totals.coveragePct)}
          />
          <SignalTile
            label="Sem parecer"
            value={totals.unknown}
            hint="ciclos sem parecer “como recebido”"
            tone="neutral"
          />
        </StatStrip>
        {/* Coverage honesty line — always visible so nothing is overstated */}
        <p className="px-1 text-xs text-muted-foreground text-pretty">
          {totals.unknown} de {totals.jobs} calibrações sem parecer “como
          recebido” no período.
          {data.legalExcluded > 0
            ? ` ${data.legalExcluded} calibrações de instrumentos em regime legal (Inmetro) não entram nos indicadores.`
            : ""}
        </p>
      </div>

      {/* Trend */}
      <Panel className="p-5">
        <PanelHeader
          title="Fora de tolerância por período"
          description="Percentual de calibrações fora de tolerância na condição “como recebido”, sobre os ciclos com parecer."
        />
        <div className="mt-4">
          <TrendBarChart trend={data.trend} />
        </div>
      </Panel>

      {/* By asset type */}
      <Panel className="p-5">
        <PanelHeader
          title="Por tipo de instrumento"
          description="Fora de tolerância na condição “como recebido”, por família de instrumento."
        />
        <div className="mt-4 overflow-x-auto">
          {data.byAssetType.length > 0 ? (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Tipo</TableHead>
                  <TableHead className="text-right">Calibrações</TableHead>
                  <TableHead className="text-right">
                    Fora de tolerância
                  </TableHead>
                  <TableHead className="text-right">Taxa (%)</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {data.byAssetType.map((row) => (
                  <TableRow key={row.assetTypeId ?? row.assetTypeName}>
                    <TableCell className="font-medium">
                      {row.assetTypeName}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {row.jobs}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {row.known === 0 ? "—" : row.nonConforming}
                    </TableCell>
                    <TableCell
                      className={cn(
                        "text-right tabular-nums",
                        row.known > 0 &&
                          row.ootRatePct !== null &&
                          row.ootRatePct > 0 &&
                          "font-medium text-destructive-foreground",
                      )}
                    >
                      {row.known === 0
                        ? "—"
                        : formatPercentPoints(row.ootRatePct, {
                            maxDecimals: 1,
                          })}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          ) : (
            <p className="text-muted-foreground text-sm">
              Nenhuma calibração no período.
            </p>
          )}
        </div>
      </Panel>

      {/* Worst offenders */}
      <Panel className="p-5">
        <PanelHeader
          title="Instrumentos que mais reincidem"
          description="Os que mais chegaram fora de tolerância. Investigue primeiro estes: encurtar a periodicidade ou substituir pode ser necessário."
        />
        <div className="mt-4 overflow-x-auto">
          {data.worstOffenders.length > 0 ? (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Tag</TableHead>
                  <TableHead>Nome</TableHead>
                  <TableHead>Tipo</TableHead>
                  <TableHead className="text-right">
                    Fora / com parecer
                  </TableHead>
                  <TableHead className="text-right">Taxa</TableHead>
                  <TableHead className="text-right">
                    Última reprovação
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {data.worstOffenders.map((offender) => (
                  <TableRow key={offender.assetId}>
                    <TableCell>
                      <Link
                        to="/assets/$id"
                        params={{ id: offender.assetPublicId }}
                        className="font-mono whitespace-nowrap hover:underline"
                      >
                        {offender.tag}
                      </Link>
                    </TableCell>
                    <TableCell className="max-w-56 truncate font-medium">
                      {offender.name}
                    </TableCell>
                    <TableCell className="text-muted-foreground">
                      {offender.assetTypeName}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {offender.nonConforming}/{offender.known}
                    </TableCell>
                    <TableCell className="text-right font-medium text-destructive-foreground tabular-nums">
                      {formatPercentPoints(offender.failureRatePct, {
                        maxDecimals: 1,
                      })}
                    </TableCell>
                    <TableCell className="text-right tabular-nums">
                      {formatInstant(
                        offender.lastNonConformingAt,
                        "date-medium",
                      )}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          ) : (
            <p className="text-muted-foreground text-sm">
              {noVerdicts
                ? "Sem dados com parecer “como recebido” no período: não há como dizer se algum instrumento reincide."
                : "Nenhuma reprovação “como recebido” no período."}
            </p>
          )}
        </div>
      </Panel>

      {/* Verdict attribution (ISO/IEC 17025 §7.8.6 / ILAC-G8) */}
      <p className="px-1 text-xs text-muted-foreground text-pretty">
        {data.attribution}
      </p>
    </>
  );
}

/* -------------------------------------------------------------------------- */
/* Trend bar chart — the recharts body loads on demand (trend-bar-chart.tsx)   */
/* -------------------------------------------------------------------------- */

const TrendBarChartBody = lazy(() =>
  import("./trend-bar-chart").then((module) => ({
    default: module.TrendBarChartBody,
  })),
);

function TrendBarChart({ trend }: { trend: Array<FleetTrendBucket> }) {
  const hasKnown = trend.some((entry) => entry.known > 0);
  if (trend.length === 0 || !hasKnown) {
    return (
      <div className="bg-muted/30 flex min-h-32 items-center justify-center rounded-xl p-6 text-center">
        <p className="text-muted-foreground max-w-sm text-pretty text-sm">
          Nenhuma calibração com parecer “como recebido” no período — sem dados
          para a tendência.
        </p>
      </div>
    );
  }

  return (
    <Suspense fallback={<Skeleton className="h-56 w-full rounded-xl" />}>
      <TrendBarChartBody trend={trend} />
    </Suspense>
  );
}

function ReliabilitySkeleton() {
  return (
    <div aria-busy="true" className="flex flex-col gap-6">
      <Skeleton className="h-24 w-full rounded-xl" />
      <Skeleton className="h-64 w-full rounded-2xl" />
      <Skeleton className="h-56 w-full rounded-2xl" />
      <Skeleton className="h-56 w-full rounded-2xl" />
    </div>
  );
}
