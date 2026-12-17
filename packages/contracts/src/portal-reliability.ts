import { AssetOotImpactDecisionSchema } from "@calibra-facil/schemas/portal-fleet";
import { ASSET_OOT_EVENT_STATUSES } from "@calibra-facil/schemas/machines/quality";
import { z } from "zod";

import { nullableNumber, nullableString } from "./common";

export const DRIFT_REGRESSION_MS_PER_MONTH = 1000 * 60 * 60 * 24 * 30.4375;

const conformitySchema = z.enum(["CONFORMING", "NON_CONFORMING", "UNKNOWN"]);

const rateFieldsShape = {
  jobs: z.number(),
  known: z.number(),
  conforming: z.number(),
  nonConforming: z.number(),
  unknown: z.number(),
  ootRatePct: nullableNumber,
  coveragePct: nullableNumber,
};

export const portalFleetAnalyticsResponseSchema = z.object({
  mode: z.enum(["single", "group"]),
  period: z.object({
    from: z.string(),
    to: z.string(),
    bucket: z.enum(["quarter", "year"]),
  }),
  totals: z.object(rateFieldsShape),
  legalExcluded: z.number(),
  trend: z.array(z.object({ bucket: z.string(), ...rateFieldsShape })),
  byAssetType: z.array(
    z.object({
      assetTypeId: nullableNumber,
      assetTypeName: z.string(),
      assetTypeSlug: z.string(),
      ...rateFieldsShape,
    }),
  ),
  worstOffenders: z.array(
    z.object({
      assetId: z.number(),
      assetPublicId: z.string(),
      tag: z.string(),
      name: z.string(),
      assetTypeName: z.string(),
      assetTypeSlug: z.string(),
      jobs: z.number(),
      known: z.number(),
      nonConforming: z.number(),
      failureRatePct: nullableNumber,
      lastNonConformingAt: nullableString,
    }),
  ),
  attribution: z.string(),
});
export type PortalFleetAnalyticsResponse = z.infer<
  typeof portalFleetAnalyticsResponseSchema
>;

export const portalDriftSeriesResponseSchema = z.object({
  assetId: z.number(),
  cycles: z.array(
    z.object({
      approvedAt: z.string(),
      conformity: conformitySchema,
      minMargin: nullableNumber,
    }),
  ),
  points: z.array(
    z.object({
      pointIndex: z.number(),
      series: z.array(z.object({ approvedAt: z.string(), margin: z.number() })),
      regression: z
        .object({
          slope: z.number(),
          intercept: z.number(),
          residualStdErr: z.number(),
          fittedAtLatest: z.number(),
          significant: z.boolean(),
        })
        .nullable(),
      drifting: z.boolean(),
    }),
  ),
  coverage: z.object({
    totalCycles: z.number(),
    cyclesWithMargins: z.number(),
  }),
  attribution: z.string(),
});
export type PortalDriftSeriesResponse = z.infer<
  typeof portalDriftSeriesResponseSchema
>;

const ootDecisionSchema = AssetOotImpactDecisionSchema;

export const portalOotEventSchema = z.object({
  id: z.number(),
  status: z.enum(ASSET_OOT_EVENT_STATUSES),
  detectedAt: z.string(),
  customerId: z.number(),
  assetId: z.number(),
  assetPublicId: z.string(),
  assetTag: z.string(),
  assetName: z.string(),
  jobId: z.number(),
  jobIdentifier: z.string(),
  suggestedPeriodStart: nullableString,
  assessmentDecision: ootDecisionSchema.nullable(),
  assessmentRationale: nullableString,
  assessmentPeriodStart: nullableString,
  assessmentPeriodEnd: nullableString,
  assessmentSuspectShipped: z.boolean().nullable(),
  assessmentCustomerNotified: z.boolean().nullable(),
  assessmentCreatedAt: nullableString,
  assessmentBy: nullableString,
});
export type PortalOotEvent = z.infer<typeof portalOotEventSchema>;

export const portalOotEventsResponseSchema = z.object({
  data: z.array(portalOotEventSchema),
});
export type PortalOotEventsResponse = z.infer<
  typeof portalOotEventsResponseSchema
>;

export const portalOotAssessmentResponseSchema = z.object({
  message: z.string(),
  data: z.object({
    event: z.object({ id: z.number(), status: z.literal("ASSESSED") }),
    assessment: z.object({ id: z.number(), decision: ootDecisionSchema }),
  }),
});
export type PortalOotAssessmentResponse = z.infer<
  typeof portalOotAssessmentResponseSchema
>;
