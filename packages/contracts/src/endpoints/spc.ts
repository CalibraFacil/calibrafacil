import { uiText } from "@calibra-facil/shared/ui-text";
import { z } from "zod";
import {
  CreateCheckStandardReadingSchema,
  CreateControlChartSchema,
  EscalateControlChartSchema,
  ListCheckStandardReadingsQuerySchema,
  ListControlChartsQuerySchema,
  UpdateControlChartSchema,
} from "@calibra-facil/schemas";
import { SPC_STATUSES } from "@calibra-facil/schemas/machines";

import { nullableNumber, nullableString, paginationSchema } from "../common";
import { endpoint, routeId, type EndpointGroup } from "./define";

const spcStatusSchema = z.enum(SPC_STATUSES);
const spcChartTypeSchema = z.enum(["i_mr", "xbar_r", "cusum", "ewma"]);
export type SpcChartType = z.infer<typeof spcChartTypeSchema>;

const spcChartParamsSchema = z.object({
  baselineWindow: nullableNumber.optional(),
  centerline: nullableNumber.optional(),
  sigma: nullableNumber.optional(),
  subgroupSize: nullableNumber.optional(),
  cusumK: nullableNumber.optional(),
  cusumH: nullableNumber.optional(),
  ewmaLambda: nullableNumber.optional(),
  ewmaK: nullableNumber.optional(),
  enabledRules: z.array(z.string()).nullable().optional(),
});

const spcRuleHitSchema = z.object({
  rule: z.string(),
  severity: z.enum(["trending", "out_of_control"]),
  pointIndices: z.array(z.number()),
  description: z.string(),
});

const spcEvaluationSchema = z.object({
  engineVersion: z.string(),
  fingerprint: z.string(),
  status: spcStatusSchema,
  sampleSize: z.number(),
  limits: z
    .object({
      centerline: z.number(),
      sigma: z.number(),
      ucl: z.number(),
      lcl: z.number(),
      secondaryUcl: nullableNumber.optional(),
      secondaryLcl: nullableNumber.optional(),
    })
    .nullable()
    .optional(),
  ruleHits: z.array(spcRuleHitSchema),
  evaluatedAt: nullableString.optional(),
});

const spcChartSchema = z.object({
  id: z.number(),
  publicId: z.string(),
  standardId: z.number(),
  standardPublicId: z.string(),
  standardName: nullableString,
  parameter: z.string(),
  chartType: spcChartTypeSchema,
  params: spcChartParamsSchema.nullable(),
  status: spcStatusSchema,
  lastEvaluation: spcEvaluationSchema.nullable(),
  lastEvaluatedAt: nullableString,
  ncId: nullableNumber,
  ncPublicId: nullableString,
  capaId: nullableNumber,
  capaPublicId: nullableString,
  createdAt: z.string(),
  updatedAt: z.string(),
});
export type SpcChart = z.infer<typeof spcChartSchema>;

const spcChartRowSchema = spcChartSchema
  .omit({
    standardName: true,
    standardPublicId: true,
    ncPublicId: true,
    capaPublicId: true,
  })
  .extend({
    organizationId: z.string(),
    unitId: nullableNumber,
    createdBy: z.string(),
  });

export const spcChartsListResponseSchema = z.object({
  data: z.array(spcChartSchema),
  pagination: paginationSchema,
});
export type SpcChartsListResponse = z.infer<typeof spcChartsListResponseSchema>;

export const spcChartDetailSchema = spcChartRowSchema.extend({
  standardName: nullableString,
  standardPublicId: z.string(),
  ncPublicId: nullableString,
  capaPublicId: nullableString,
  readings: z.array(
    z.object({
      id: z.number(),
      value: z.number(),
      uncertainty: nullableNumber,
      measuredAt: z.string(),
      sourceJobId: nullableNumber,
      sourceJobPublicId: nullableString,
      createdBy: z.string(),
    }),
  ),
});
export type SpcChartDetail = z.infer<typeof spcChartDetailSchema>;

const spcReadingListItemSchema = z.object({
  id: z.number(),
  standardId: z.number(),
  parameter: z.string(),
  value: z.number(),
  uncertainty: nullableNumber,
  measuredAt: z.string(),
  sourceJobId: nullableNumber,
  sourceJobPublicId: nullableString,
  createdBy: z.string(),
  createdByName: nullableString,
  createdAt: z.string(),
});

const spcReadingRowSchema = z.object({
  id: z.number(),
  organizationId: z.string(),
  standardId: z.number(),
  parameter: z.string(),
  value: z.number(),
  uncertainty: nullableNumber,
  measuredAt: z.string(),
  sourceJobId: nullableNumber,
  createdBy: z.string(),
  createdAt: z.string(),
});

const messageSchema = z.object({ message: z.string() });

const DESKTOP_LABEL = "Cartas de controle";

export const spcEndpoints = {
  listCharts: endpoint({
    method: "get",
    path: "/api/spc/charts",
    query: ListControlChartsQuerySchema,
    response: spcChartsListResponseSchema,
    failure: uiText("Falha ao carregar cartas de controle"),
    policy: "cloud-only",
    desktopLabel: DESKTOP_LABEL,
    permission: { spc: ["read"] },
  }),
  getChart: endpoint({
    method: "get",
    path: "/api/spc/charts/:id",
    params: z.object({ id: routeId }),
    response: spcChartDetailSchema,
    failure: uiText("Carta de controle não encontrada"),
    policy: "cloud-only",
    desktopLabel: DESKTOP_LABEL,
    permission: { spc: ["read"] },
  }),
  createChart: endpoint({
    method: "post",
    path: "/api/spc/charts",
    body: CreateControlChartSchema,
    response: spcChartRowSchema,
    status: 201,
    failure: uiText("Erro ao criar carta de controle"),
    policy: "cloud-only",
    desktopLabel: DESKTOP_LABEL,
    permission: { spc: ["create"] },
  }),
  updateChart: endpoint({
    method: "put",
    path: "/api/spc/charts/:id",
    params: z.object({ id: routeId }),
    body: UpdateControlChartSchema,
    response: spcChartRowSchema,
    failure: uiText("Erro ao atualizar carta de controle"),
    policy: "cloud-only",
    desktopLabel: DESKTOP_LABEL,
    permission: { spc: ["update"] },
  }),
  removeChart: endpoint({
    method: "delete",
    path: "/api/spc/charts/:id",
    params: z.object({ id: routeId }),
    response: messageSchema,
    failure: uiText("Erro ao remover carta de controle"),
    policy: "cloud-only",
    desktopLabel: DESKTOP_LABEL,
    permission: { spc: ["delete"] },
  }),
  recalculateChart: endpoint({
    method: "post",
    path: "/api/spc/charts/:id/recalculate",
    params: z.object({ id: routeId }),
    response: spcChartRowSchema,
    failure: uiText("Erro ao recalcular carta"),
    policy: "cloud-only",
    desktopLabel: DESKTOP_LABEL,
    permission: { spc: ["recalculate"] },
  }),
  escalateChart: endpoint({
    method: "post",
    path: "/api/spc/charts/:id/escalate",
    params: z.object({ id: routeId }),
    body: EscalateControlChartSchema,
    response: z.object({
      message: z.string(),
      data: z.object({
        chart: spcChartRowSchema,
        capa: z.object({ id: z.number(), capaNumber: z.string() }),
      }),
    }),
    status: 201,
    failure: uiText("Erro ao escalar sinal"),
    policy: "cloud-only",
    desktopLabel: DESKTOP_LABEL,
    permission: { spc: ["escalate"] },
  }),
  listReadings: endpoint({
    method: "get",
    path: "/api/spc/readings",
    query: ListCheckStandardReadingsQuerySchema,
    response: z.object({ data: z.array(spcReadingListItemSchema) }),
    failure: uiText("Falha ao carregar leituras"),
    policy: "cloud-only",
    desktopLabel: DESKTOP_LABEL,
    permission: { spc: ["read"] },
  }),
  createReading: endpoint({
    method: "post",
    path: "/api/spc/readings",
    body: CreateCheckStandardReadingSchema,
    response: spcReadingRowSchema,
    status: 201,
    failure: uiText("Erro ao registrar leitura"),
    policy: "cloud-only",
    desktopLabel: DESKTOP_LABEL,
    permission: { spc: ["create"] },
  }),
  removeReading: endpoint({
    method: "delete",
    path: "/api/spc/readings/:id",
    params: z.object({ id: routeId }),
    response: messageSchema,
    failure: uiText("Erro ao remover leitura"),
    policy: "cloud-only",
    desktopLabel: DESKTOP_LABEL,
    permission: { spc: ["delete"] },
  }),
} as const satisfies EndpointGroup;
