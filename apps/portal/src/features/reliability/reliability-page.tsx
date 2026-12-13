import { i18n } from "@lingui/core";
import type { MessageDescriptor } from "@lingui/core";
import { msg, t } from "@lingui/core/macro";
import { Suspense, lazy, useState, type ReactNode } from "react";
import { Link } from "@tanstack/react-router";

import { cn } from "@calibra-facil/ui/utils";
import { Skeleton } from "@calibra-facil/ui/skeleton";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
} from "@calibra-facil/ui/select";
import {
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@calibra-facil/ui/table";
import { TableFrame } from "@calibra-facil/ui/table-frame";
import { EmptyValue, TruncatedText } from "@calibra-facil/ui/table-cells";
import {
  Panel,
  PanelHeader,
  type SignalTone,
} from "@calibra-facil/ui/instrument-panel";
import { Card, CardPanel } from "@calibra-facil/ui/card";
import { STATUS_TONE } from "@calibra-facil/ui/status-tone";
import {
  QueryErrorAlert,
  RefetchErrorAlert,
} from "@/components/query-error-alert";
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
  { value: "12", label: msg`Últimos 12 meses` },
  { value: "24", label: msg`Últimos 24 meses` },
  { value: "36", label: msg`Últimos 36 meses` },
  { value: "60", label: msg`Últimos 60 meses` },
];

const BUCKET_OPTIONS: Array<{
  value: FleetAnalyticsBucket;
  label: MessageDescriptor;
}> = [
  { value: "quarter", label: msg`Por trimestre` },
  { value: "year", label: msg`Por ano` },
];

/* -------------------------------------------------------------------------- */
/* Page                                                                       */
/* -------------------------------------------------------------------------- */

/**
 * The Confiabilidade view of Instrumentos: how the customer's instruments
 * arrive at the laboratory (out of tolerance "como recebido"), by period, by
 * type and by instrument. The lab's verdicts, never recomputed.
 */
export function ReliabilityView() {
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

  const periodOption = PERIOD_OPTIONS.find(
    (option) => option.value === periodMonths,
  );
  const periodLabel = periodOption ? i18n._(periodOption.label) : t`Período`;
  const bucketOption = BUCKET_OPTIONS.find((option) => option.value === bucket);
  const bucketLabel = bucketOption
    ? i18n._(bucketOption.label)
    : t`Agrupamento`;
  const unitLabel =
    unitId === "all"
      ? t`Todas as unidades`
      : (units.find((unit) => String(unit.id) === unitId)?.name ??
        t({ message: "Unidade", context: "organization unit" }));

  return (
    <>
      <div
        role="group"
        aria-label={t`Filtros dos indicadores`}
        className="flex flex-wrap items-center gap-2"
      >
        <p className="me-auto basis-full text-sm text-muted-foreground text-pretty lg:basis-auto">{t`Quantos instrumentos chegaram ao laboratório fora de tolerância, na condição “como recebido”, e quais reincidem.`}</p>
        <Select
          value={periodMonths}
          onValueChange={(value) => setPeriodMonths(String(value))}
        >
          <SelectTrigger aria-label={t`Período`} className="w-full sm:w-48">
            <span>{periodLabel}</span>
          </SelectTrigger>
          <SelectContent>
            {PERIOD_OPTIONS.map((option) => (
              <SelectItem key={option.value} value={option.value}>
                {i18n._(option.label)}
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
          <SelectTrigger aria-label={t`Agrupamento`} className="w-full sm:w-40">
            <span>{bucketLabel}</span>
          </SelectTrigger>
          <SelectContent>
            {BUCKET_OPTIONS.map((option) => (
              <SelectItem key={option.value} value={option.value}>
                {i18n._(option.label)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        {isGroup ? (
          <Select
            value={unitId}
            onValueChange={(value) => setUnitId(String(value))}
          >
            <SelectTrigger
              aria-label={t({
                message: "Unidade",
                context: "organization unit",
              })}
              className="w-full sm:w-52"
            >
              <span className="truncate">{unitLabel}</span>
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">{t`Todas as unidades`}</SelectItem>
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
          title={t`Não foi possível carregar os indicadores`}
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
    </>
  );
}

const NO_VERDICT_HINT = msg`sem dados com parecer “como recebido”`;

/**
 * One figure of the period, as plain text (the portal's "counts, no tiles"
 * rule, like Início's fleet counts): a muted label with a tone dot, the
 * number, and one line of context. No cell borders between figures.
 */
function PeriodFigure({
  label,
  value,
  hint,
  tone,
}: {
  label: string;
  value: ReactNode;
  hint: string;
  tone: SignalTone;
}) {
  return (
    <div className="flex min-w-0 flex-col gap-1">
      <dt className="flex items-center gap-1.5 text-xs text-muted-foreground">
        <span
          aria-hidden
          className={cn(
            "size-1.5 shrink-0 rounded-full",
            tone === "neutral"
              ? "bg-muted-foreground/32"
              : STATUS_TONE[tone].dot,
          )}
        />
        {label}
      </dt>
      <dd className="flex flex-col gap-0.5">
        <span className="text-2xl font-semibold tabular-nums">{value}</span>
        <span className="text-xs text-muted-foreground text-pretty">
          {hint}
        </span>
      </dd>
    </div>
  );
}

function ReliabilityContent({ data }: { data: FleetAnalytics }) {
  const { totals } = data;
  // With no "como recebido" verdict in the period there is nothing to rate:
  // a 0% rate and "Nenhuma reprovação" would claim a clean record.
  const noVerdicts = totals.known === 0;

  return (
    <>
      {/* Vitals */}
      <div className="flex flex-col gap-2">
        <Card>
          <CardPanel
            render={<dl aria-label={t`Indicadores do período`} />}
            className="grid grid-cols-2 gap-x-6 gap-y-5 lg:grid-cols-4"
          >
            <PeriodFigure
              label={t`Fora de tolerância`}
              value={
                noVerdicts
                  ? "—"
                  : formatPercentPoints(totals.ootRatePct, { maxDecimals: 1 })
              }
              hint={
                noVerdicts
                  ? i18n._(NO_VERDICT_HINT)
                  : t`na condição “como recebido”`
              }
              tone={noVerdicts ? "neutral" : ootRateTone(totals.ootRatePct)}
            />
            <PeriodFigure
              label={t`Calibrações no período`}
              value={totals.jobs}
              hint={t`aprovadas pelo laboratório`}
              tone="neutral"
            />
            <PeriodFigure
              label={t`Com parecer`}
              value={formatPercentPoints(totals.coveragePct, {
                maxDecimals: 1,
              })}
              hint={t`dos ciclos têm parecer “como recebido”`}
              tone={coverageTone(totals.coveragePct)}
            />
            <PeriodFigure
              label={t`Sem parecer`}
              value={totals.unknown}
              hint={t`ciclos sem parecer “como recebido”`}
              tone="neutral"
            />
          </CardPanel>
        </Card>
        {/* Coverage honesty line — always visible so nothing is overstated */}
        <p className="px-1 text-xs text-muted-foreground text-pretty">
          {[
            t`${{ unknown: totals.unknown }} de ${{ jobs: totals.jobs }} calibrações sem parecer “como recebido” no período.`,
            data.legalExcluded > 0
              ? t`${{ legalExcluded: data.legalExcluded }} calibrações de instrumentos em regime legal (Inmetro) não entram nos indicadores.`
              : null,
          ]
            .filter(Boolean)
            .join(" ")}
        </p>
      </div>

      {/* Trend */}
      <Panel className="p-5">
        <PanelHeader
          title={t`Fora de tolerância por período`}
          description={t`Percentual de calibrações fora de tolerância na condição “como recebido”, sobre os ciclos com parecer.`}
        />
        <div className="mt-4">
          <TrendBarChart trend={data.trend} />
        </div>
      </Panel>

      {/* By asset type */}
      <Panel className="p-5">
        <PanelHeader
          title={t`Por tipo de instrumento`}
          description={t`Fora de tolerância na condição “como recebido”, por família de instrumento.`}
        />
        <div className="mt-4">
          {data.byAssetType.length > 0 ? (
            <TableFrame label={t`Fora de tolerância por tipo de instrumento`}>
              <TableHeader>
                <TableRow>
                  <TableHead>{t`Tipo`}</TableHead>
                  <TableHead numeric>{t`Calibrações`}</TableHead>
                  <TableHead numeric>{t`Fora de tolerância`}</TableHead>
                  <TableHead numeric>{t`Taxa`}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {data.byAssetType.map((row) => (
                  <TableRow key={row.assetTypeId ?? row.assetTypeName}>
                    <TableCell className="font-medium">
                      <TruncatedText size="md">
                        {row.assetTypeName}
                      </TruncatedText>
                    </TableCell>
                    <TableCell numeric>{row.jobs}</TableCell>
                    <TableCell numeric>
                      {row.known === 0 ? <EmptyValue /> : row.nonConforming}
                    </TableCell>
                    <TableCell
                      numeric
                      className={cn(
                        row.known > 0 &&
                          row.ootRatePct !== null &&
                          row.ootRatePct > 0 &&
                          "font-medium text-destructive-foreground",
                      )}
                    >
                      {row.known === 0 ? (
                        <EmptyValue />
                      ) : (
                        formatPercentPoints(row.ootRatePct, {
                          maxDecimals: 1,
                        })
                      )}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </TableFrame>
          ) : (
            <p className="text-muted-foreground text-sm">{t`Nenhuma calibração no período.`}</p>
          )}
        </div>
      </Panel>

      {/* Worst offenders */}
      <Panel className="p-5">
        <PanelHeader
          title={t`Instrumentos que mais reincidem`}
          description={t`Os que mais chegaram fora de tolerância. Investigue primeiro estes: encurtar a periodicidade ou substituir pode ser necessário.`}
        />
        <div className="mt-4">
          {data.worstOffenders.length > 0 ? (
            <TableFrame label={t`Instrumentos que mais reincidem`}>
              <TableHeader>
                <TableRow>
                  <TableHead>{t`Tag`}</TableHead>
                  <TableHead>{t`Nome`}</TableHead>
                  <TableHead>{t`Tipo`}</TableHead>
                  <TableHead numeric>{t`Fora / com parecer`}</TableHead>
                  <TableHead numeric>{t`Taxa`}</TableHead>
                  <TableHead numeric>{t`Última reprovação`}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {data.worstOffenders.map((offender) => (
                  <TableRow key={offender.assetId}>
                    <TableCell>
                      <Link
                        to="/assets/$id"
                        params={{ id: offender.assetPublicId }}
                        className="font-mono hover:underline"
                      >
                        {offender.tag}
                      </Link>
                    </TableCell>
                    <TableCell className="font-medium">
                      <TruncatedText size="md">{offender.name}</TruncatedText>
                    </TableCell>
                    <TableCell className="text-muted-foreground">
                      <TruncatedText size="sm">
                        {offender.assetTypeName}
                      </TruncatedText>
                    </TableCell>
                    <TableCell numeric>
                      {offender.nonConforming}/{offender.known}
                    </TableCell>
                    <TableCell
                      numeric
                      className="font-medium text-destructive-foreground"
                    >
                      {formatPercentPoints(offender.failureRatePct, {
                        maxDecimals: 1,
                      })}
                    </TableCell>
                    <TableCell numeric>
                      {offender.lastNonConformingAt ? (
                        formatInstant(
                          offender.lastNonConformingAt,
                          "date-medium",
                        )
                      ) : (
                        <EmptyValue />
                      )}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </TableFrame>
          ) : (
            <p className="text-muted-foreground text-sm">
              {noVerdicts
                ? t`Sem dados com parecer “como recebido” no período: não há como dizer se algum instrumento reincide.`
                : t`Nenhuma reprovação “como recebido” no período.`}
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
        <p className="text-muted-foreground max-w-sm text-pretty text-sm">{t`Nenhuma calibração com parecer “como recebido” no período — sem dados para a tendência.`}</p>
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
