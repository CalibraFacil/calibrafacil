import { db, systemDb } from "@calibra-facil/db";
import { forOrg, type OrgExecutor } from "@calibra-facil/db/for-org";
import {
  checkStandardReading,
  controlChart,
  type SpcEvaluation,
} from "@calibra-facil/db/schema";
import {
  evaluateChart,
  type SpcChartParams,
  type SpcChartType,
} from "@calibra-facil/interval-analysis";
import { and, asc, eq, sql } from "drizzle-orm";
import { SPC_MACHINE } from "@calibra-facil/schemas/machines";
import { log } from "./log";

type ChartRow = Pick<
  typeof controlChart.$inferSelect,
  "id" | "standardId" | "parameter" | "chartType" | "params" | "status"
>;

const CHART_TYPES: readonly SpcChartType[] = [
  "i_mr",
  "xbar_r",
  "cusum",
  "ewma",
];

function toChartType(value: string): SpcChartType {
  const match = CHART_TYPES.find((t) => t === value);
  return match ?? "i_mr";
}

function numberOrUndefined(value: unknown): number | undefined {
  return typeof value === "number" && Number.isFinite(value)
    ? value
    : undefined;
}

function toChartParams(value: unknown): SpcChartParams {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  const record = Object.fromEntries(Object.entries(value));
  const enabledRules = Array.isArray(record.enabledRules)
    ? record.enabledRules.filter(
        (rule): rule is string => typeof rule === "string",
      )
    : undefined;
  return {
    baselineWindow: numberOrUndefined(record.baselineWindow) ?? null,
    centerline: numberOrUndefined(record.centerline) ?? null,
    sigma: numberOrUndefined(record.sigma) ?? null,
    subgroupSize: numberOrUndefined(record.subgroupSize) ?? null,
    cusumK: numberOrUndefined(record.cusumK) ?? null,
    cusumH: numberOrUndefined(record.cusumH) ?? null,
    ewmaLambda: numberOrUndefined(record.ewmaLambda) ?? null,
    ewmaK: numberOrUndefined(record.ewmaK) ?? null,
    enabledRules: enabledRules ?? null,
  };
}

const BATCH_SIZE = 100;

export type SpcRecomputeConnections = {
  application: OrgExecutor;
  system: Pick<OrgExecutor, "selectDistinct">;
};

export async function processSpcRecompute(
  connections: SpcRecomputeConnections = { application: db, system: systemDb },
): Promise<{
  chartsEvaluated: number;
  outOfControl: number;
  trending: number;
}> {
  let chartsEvaluated = 0;
  let outOfControl = 0;
  let trending = 0;

  const labs = await connections.system
    .selectDistinct({ organizationId: controlChart.organizationId })
    .from(controlChart)
    .orderBy(controlChart.organizationId);

  for (const { organizationId } of labs) {
    try {
      const lab = forOrg(connections.application, organizationId);
      let offset = 0;
      let batch: ChartRow[];
      do {
        batch = await lab.transaction((tx) =>
          tx
            .select({
              id: controlChart.id,
              standardId: controlChart.standardId,
              parameter: controlChart.parameter,
              chartType: controlChart.chartType,
              params: controlChart.params,
              status: controlChart.status,
            })
            .from(controlChart)
            .orderBy(asc(controlChart.id))
            .limit(BATCH_SIZE)
            .offset(offset),
        );

        for (const chart of batch) {
          try {
            const evaluation = await lab.transaction(async (tx) => {
              const readings = await tx
                .select({ value: checkStandardReading.value })
                .from(checkStandardReading)
                .where(
                  and(
                    eq(checkStandardReading.standardId, chart.standardId),
                    eq(checkStandardReading.parameter, chart.parameter),
                  ),
                )
                .orderBy(
                  asc(checkStandardReading.measuredAt),
                  asc(checkStandardReading.id),
                );

              const evaluated: SpcEvaluation = {
                ...evaluateChart(
                  readings.map((r) => r.value),
                  toChartType(chart.chartType),
                  toChartParams(chart.params),
                ),
                evaluatedAt: new Date().toISOString(),
              };

              await tx
                .update(controlChart)
                .set({
                  status: SPC_MACHINE.requireTransition(
                    chart.status,
                    "recompute",
                    evaluated.status,
                  ),
                  lastEvaluation: evaluated,
                  lastEvaluatedAt: new Date(),
                  updatedAt: sql`${controlChart.updatedAt}`,
                })
                .where(eq(controlChart.id, chart.id));
              return evaluated;
            });

            chartsEvaluated += 1;
            if (evaluation.status === "out_of_control") outOfControl += 1;
            if (evaluation.status === "trending") trending += 1;
          } catch (error) {
            log.error(`[SPC] Error recomputing chart ${chart.id}:`, { error });
          }
        }

        offset += batch.length;
      } while (batch.length === BATCH_SIZE);
    } catch (error) {
      log.error(`[SPC] Error sweeping laboratory ${organizationId}:`, {
        error,
      });
    }
  }

  console.log(
    `[SPC] Recompute complete: ${chartsEvaluated} charts (${outOfControl} out-of-control, ${trending} trending)`,
  );

  return { chartsEvaluated, outOfControl, trending };
}
