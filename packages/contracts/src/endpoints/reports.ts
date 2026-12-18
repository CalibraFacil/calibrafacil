import { uiText } from "@calibra-facil/shared/ui-text";
import { z } from "zod";

import { endpoint, type EndpointGroup } from "./define";

export const REPORT_PERIODS = ["7d", "30d", "90d", "month"] as const;
export type ReportPeriod = (typeof REPORT_PERIODS)[number];

export const ReportQuerySchema = z.object({
  period: z.enum(REPORT_PERIODS).optional().default("30d"),
  unitIds: z.string().optional(),
});

const reportPeriodSchema = z.enum(REPORT_PERIODS);

const reportUnitSchema = z.object({
  id: z.number(),
  name: z.string(),
  slug: z.string(),
});
export type ReportUnitOption = z.infer<typeof reportUnitSchema>;

const healthStatusSchema = z.enum(["healthy", "attention", "critical"]);

const reportScopeShape = {
  period: reportPeriodSchema,
  availableUnits: z.array(reportUnitSchema),
  selectedUnits: z.array(reportUnitSchema),
};

export const executiveOverviewSchema = z.object({
  ...reportScopeShape,
  range: z.object({ startDate: z.string(), endDate: z.string() }),
  scopeSummary: z.object({
    unitsIncluded: z.number(),
    isAllUnits: z.boolean(),
  }),
  metrics: z.object({
    pendingCalibrations: z.number(),
    approvedInPeriod: z.number(),
    rejectedInPeriod: z.number(),
    approvalRate: z.number(),
    overdueJobs: z.number(),
    expiringStandards: z.number(),
    unitsIncluded: z.number(),
    atRiskUnitsCount: z.number(),
  }),
  highlights: z.object({
    highestVolumeUnit: z
      .object({
        unitId: z.number(),
        unitName: z.string(),
        jobsCreatedInPeriod: z.number(),
      })
      .nullable(),
    bestApprovalUnit: z
      .object({
        unitId: z.number(),
        unitName: z.string(),
        approvalRate: z.number(),
        approvedInPeriod: z.number(),
      })
      .nullable(),
    attentionUnit: z
      .object({
        unitId: z.number(),
        unitName: z.string(),
        healthStatus: healthStatusSchema,
        overdueNow: z.number(),
        rejectedInPeriod: z.number(),
        expiringStandardsSoon: z.number(),
      })
      .nullable(),
  }),
});
export type ExecutiveOverviewResponse = z.infer<typeof executiveOverviewSchema>;

export const comparisonSchema = z.object({
  ...reportScopeShape,
  rows: z.array(
    z.object({
      unitId: z.number(),
      unitName: z.string(),
      unitSlug: z.string(),
      jobsCreatedInPeriod: z.number(),
      approvedInPeriod: z.number(),
      rejectedInPeriod: z.number(),
      pendingNow: z.number(),
      overdueNow: z.number(),
      expiringStandardsSoon: z.number(),
      approvalRate: z.number(),
      healthStatus: healthStatusSchema,
    }),
  ),
});
export type ComparisonResponse = z.infer<typeof comparisonSchema>;

export const trendSchema = z.object({
  ...reportScopeShape,
  data: z.array(
    z.object({ date: z.string(), approved: z.number(), rejected: z.number() }),
  ),
});
export type TrendResponse = z.infer<typeof trendSchema>;

export const reportEndpoints = {
  getExecutiveOverview: endpoint({
    method: "get",
    path: "/api/reports/consolidated/executive-overview",
    query: ReportQuerySchema,
    response: executiveOverviewSchema,
    failure: uiText("Falha ao carregar visão executiva"),
    policy: "cloud-only",
  }),
  getComparison: endpoint({
    method: "get",
    path: "/api/reports/consolidated/comparison",
    query: ReportQuerySchema,
    response: comparisonSchema,
    failure: uiText("Falha ao carregar comparativo consolidado"),
    policy: "cloud-only",
  }),
  getTrend: endpoint({
    method: "get",
    path: "/api/reports/consolidated/trend",
    query: ReportQuerySchema,
    response: trendSchema,
    failure: uiText("Falha ao carregar tendência consolidada"),
    policy: "cloud-only",
  }),
} as const satisfies EndpointGroup;
