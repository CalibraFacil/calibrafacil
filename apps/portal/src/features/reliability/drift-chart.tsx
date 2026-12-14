import { t } from "@lingui/core/macro";
import type { Key } from "react";
import {
  Area,
  CartesianGrid,
  ComposedChart,
  Line,
  ReferenceArea,
  ReferenceLine,
  XAxis,
  YAxis,
} from "recharts";

import { StatusPill } from "@/components/status-pill";
import {
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig,
} from "@calibra-facil/ui/chart";
import { DRIFT_REGRESSION_MS_PER_MONTH } from "@calibra-facil/contracts/portal-client";
import type { AssetDriftSeries, DriftPointSeries } from "./types";
import { formatInstant, formatNumber } from "@calibra-facil/shared/format";

const MAX_SERIES = 3;

const SERIES_COLORS = ["var(--chart-1)", "var(--chart-2)", "var(--chart-3)"];

function formatTick(timeMs: number): string {
  return formatInstant(timeMs, "month-year-short").replace(" de ", " ");
}

type PlottedSeries = {
  entry: DriftPointSeries;
  color: string;
  dataKey: string;
  points: Array<{ timeMs: number; margin: number }>;
};

function seriesDot(seriesColor: string) {
  return function DriftDot(props: {
    key?: Key | null;
    cx?: number;
    cy?: number;
    value?: number;
  }) {
    const { key, cx, cy, value } = props;
    if (cx === undefined || cy === undefined || value === undefined) {
      return <g key={key} />;
    }
    const outOfTolerance = value < 0;
    return (
      <circle
        key={key}
        cx={cx}
        cy={cy}
        r={outOfTolerance ? 4.5 : 3.5}
        fill={outOfTolerance ? "var(--chart-critical)" : seriesColor}
        stroke="var(--card)"
      />
    );
  };
}

export function DriftChart({ data }: { data: AssetDriftSeries }) {
  const firstCycleMs = data.cycles[0]
    ? new Date(data.cycles[0].approvedAt).getTime()
    : 0;

  const plotted: Array<PlottedSeries> = data.points
    .filter((entry) => entry.series.length >= 2)
    .slice(0, MAX_SERIES)
    .map((entry, slot) => ({
      entry,
      color: SERIES_COLORS[slot % SERIES_COLORS.length] ?? "var(--chart-1)",
      dataKey: `ponto${entry.pointIndex + 1}`,
      points: entry.series.map((point) => ({
        timeMs: new Date(point.approvedAt).getTime(),
        margin: point.margin,
      })),
    }));

  if (plotted.length === 0) {
    return (
      <p className="text-muted-foreground text-sm text-pretty">{t`Pontos medidos sem repetição suficiente entre ciclos para traçar a deriva.`}</p>
    );
  }

  const fittedAt = (entry: DriftPointSeries, timeMs: number): number | null => {
    if (!entry.regression) return null;
    const t = (timeMs - firstCycleMs) / DRIFT_REGRESSION_MS_PER_MONTH;
    return entry.regression.intercept + entry.regression.slope * t;
  };

  const rowByTime = new Map<number, Record<string, number>>();
  for (const series of plotted) {
    for (const point of series.points) {
      const rowValues = rowByTime.get(point.timeMs) ?? { timeMs: point.timeMs };
      rowValues[series.dataKey] = point.margin;
      rowByTime.set(point.timeMs, rowValues);
    }
  }
  // oxlint-disable-next-line unicorn/no-array-sort
  const chartData = [...rowByTime.values()].sort(
    (a, b) => (a.timeMs ?? 0) - (b.timeMs ?? 0),
  );

  const allTimes = chartData.flatMap((row) =>
    row.timeMs === undefined ? [] : [row.timeMs],
  );
  const tickStep = Math.max(1, Math.ceil(allTimes.length / 6));
  const ticks = allTimes.filter(
    (_, index) => index % tickStep === 0 || index === allTimes.length - 1,
  );

  const values = plotted.flatMap((series) =>
    series.points.map((point) => point.margin),
  );
  const hasBelowZero = values.some((value) => value < 0);

  const chartConfig: ChartConfig = Object.fromEntries(
    plotted.map((series) => [
      series.dataKey,
      {
        label: t`Ponto ${{ point: series.entry.pointIndex + 1 }}`,
        color: series.color,
      },
    ]),
  );

  const singleSeries = plotted.length === 1 ? plotted[0] : undefined;
  const driftingSeries = plotted.filter((series) => series.entry.drifting);

  return (
    <div className="space-y-2">
      <ChartContainer config={chartConfig} className="h-56 w-full">
        <ComposedChart
          data={chartData}
          margin={{ left: 0, right: 12, top: 12, bottom: 0 }}
        >
          {singleSeries ? (
            <defs>
              <linearGradient id="driftFill" x1="0" y1="0" x2="0" y2="1">
                <stop
                  offset="0%"
                  stopColor={singleSeries.color}
                  stopOpacity={0.22}
                />
                <stop
                  offset="100%"
                  stopColor={singleSeries.color}
                  stopOpacity={0.02}
                />
              </linearGradient>
            </defs>
          ) : null}

          <CartesianGrid
            strokeDasharray="3 3"
            vertical={false}
            className="stroke-muted"
          />
          <XAxis
            dataKey="timeMs"
            type="number"
            scale="time"
            domain={["dataMin", "dataMax"]}
            ticks={ticks}
            tickLine={false}
            axisLine={false}
            tickMargin={8}
            tickFormatter={(value: number) => formatTick(value)}
            className="font-mono text-[10px] tabular-nums text-muted-foreground"
          />
          <YAxis
            tickLine={false}
            axisLine={false}
            tickMargin={8}
            width={44}
            domain={[
              (dataMin: number) => Math.min(dataMin * 1.15, -0.02),
              (dataMax: number) => Math.max(dataMax * 1.1, 0.02),
            ]}
            tickFormatter={(value: number) =>
              formatNumber(value, { maxDecimals: 2 })
            }
            className="text-xs text-muted-foreground"
          />
          <ChartTooltip
            content={
              <ChartTooltipContent
                labelFormatter={(_label, payload) => {
                  const timeMs = payload?.[0]?.payload?.timeMs;
                  return typeof timeMs === "number"
                    ? formatInstant(timeMs, "date")
                    : "";
                }}
                formatter={(value, name, item) => {
                  const numeric = Number(value);
                  const label =
                    chartConfig[String(name)]?.label ?? String(name);
                  return (
                    <span className="flex items-center gap-1.5">
                      <span
                        className="inline-block size-2 shrink-0 rounded-[2px]"
                        style={{ backgroundColor: String(item?.color ?? "") }}
                      />
                      {label}:{" "}
                      <span className="font-mono tabular-nums">
                        {formatNumber(numeric, { maxDecimals: 3 })}
                      </span>
                      {numeric < 0 ? (
                        <span className="font-medium text-destructive-foreground">{t`fora de tolerância`}</span>
                      ) : null}
                    </span>
                  );
                }}
              />
            }
          />

          {hasBelowZero ? (
            <ReferenceArea
              y2={0}
              fill="var(--chart-critical)"
              fillOpacity={0.06}
              label={{
                value: t`Fora de tolerância`,
                position: "insideBottomRight",
                fill: "var(--chart-critical)",
                fontSize: 10,
                opacity: 0.9,
              }}
            />
          ) : null}

          <ReferenceLine
            y={0}
            stroke="var(--chart-critical)"
            strokeOpacity={0.55}
            strokeDasharray="5 4"
            label={{
              value: t`Limite de tolerância`,
              position: "insideTopLeft",
              className: "fill-muted-foreground",
              fontSize: 10,
            }}
          />

          {plotted.map((series) => {
            const first = series.points[0];
            const last = series.points[series.points.length - 1];
            const fittedFirst = first
              ? fittedAt(series.entry, first.timeMs)
              : null;
            const fittedLast = last
              ? fittedAt(series.entry, last.timeMs)
              : null;
            if (
              !first ||
              !last ||
              fittedFirst === null ||
              fittedLast === null
            ) {
              return null;
            }
            return (
              <ReferenceLine
                key={`reg-${series.entry.pointIndex}`}
                segment={[
                  { x: first.timeMs, y: fittedFirst },
                  { x: last.timeMs, y: fittedLast },
                ]}
                stroke={
                  series.entry.drifting
                    ? "var(--chart-warning)"
                    : "var(--muted-foreground)"
                }
                strokeDasharray="6 4"
                strokeOpacity={series.entry.drifting ? 0.9 : 0.4}
                strokeWidth={1.5}
              />
            );
          })}

          {singleSeries ? (
            <Area
              dataKey={singleSeries.dataKey}
              type="linear"
              stroke="none"
              fill="url(#driftFill)"
              isAnimationActive={false}
              activeDot={false}
              tooltipType="none"
            />
          ) : null}

          {plotted.map((series) => (
            <Line
              key={series.dataKey}
              dataKey={series.dataKey}
              type="linear"
              stroke={series.color}
              dot={seriesDot(series.color)}
              activeDot={{ r: 5, strokeWidth: 2, stroke: "var(--card)" }}
              connectNulls
              isAnimationActive={false}
            />
          ))}
        </ComposedChart>
      </ChartContainer>

      {plotted.length > 1 ? (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
          {plotted.map((series) => (
            <span
              key={series.entry.pointIndex}
              className="text-muted-foreground inline-flex items-center gap-1.5 text-xs"
            >
              <span
                className="inline-block size-2.5 rounded-full"
                style={{ backgroundColor: series.color }}
                aria-hidden
              />
              {t`Ponto ${{ point: series.entry.pointIndex + 1 }}`}
              {series.entry.drifting ? (
                <StatusPill
                  tone="warning"
                  size="sm"
                  dot={false}
                >{t`deriva`}</StatusPill>
              ) : null}
            </span>
          ))}
        </div>
      ) : driftingSeries.length > 0 ? (
        <div>
          <StatusPill
            tone="warning"
            size="sm"
            dot={false}
          >{t`deriva`}</StatusPill>
        </div>
      ) : null}

      {driftingSeries.length > 0 ? (
        <p className="text-pretty text-xs text-warning-foreground">{t`Tendência estatisticamente significativa em direção ao limite de tolerância — considere encurtar a periodicidade.`}</p>
      ) : null}
    </div>
  );
}
