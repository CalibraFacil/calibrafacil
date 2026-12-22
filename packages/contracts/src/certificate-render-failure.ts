import { SIGNING_LAPSE_KINDS } from "@calibra-facil/schemas/notification-payloads";
import { z } from "zod";

export const CERTIFICATE_REQUIRED_ROLES = [
  "result_value",
  "expanded_uncertainty",
  "combined_standard_uncertainty",
  "coverage_factor",
  "effective_degrees_of_freedom",
] as const;
export type CertificateRequiredRole =
  (typeof CERTIFICATE_REQUIRED_ROLES)[number];

export const CERTIFICATE_INPUT_ROLES = ["reading", "position"] as const;
export type CertificateInputRole = (typeof CERTIFICATE_INPUT_ROLES)[number];

const reportedPointSchema = z.object({
  value: z.string(),
  unit: z.string().nullable(),
});

const tableOf = {
  tableKey: z.string(),
  tableLabel: z.string(),
};

const pointOf = {
  ...tableOf,
  row: z.number().int(),
  point: reportedPointSchema.nullable(),
};

const resultRowOf = {
  ...pointOf,
  phase: z.enum(["before", "after"]).nullable(),
};

export const certificateLayoutGapSchema = z.discriminatedUnion("gap", [
  z.object({ gap: z.literal("no_results_table") }),
  z.object({
    gap: z.literal("ambiguous_formulas"),
    columns: z.array(z.string()),
  }),
  z.object({ gap: z.literal("no_result_points"), ...tableOf }),
  z.object({ gap: z.literal("missing_approval_date") }),
  z.object({ gap: z.literal("missing_approver") }),
  z.object({ gap: z.literal("invalid_dates") }),
  z.object({ gap: z.literal("coverage_unrecorded") }),
  z.object({
    gap: z.literal("result_role_undeclared"),
    role: z.enum(CERTIFICATE_REQUIRED_ROLES),
    ...tableOf,
  }),
  z.object({
    gap: z.literal("result_role_uncomputed"),
    role: z.enum(CERTIFICATE_REQUIRED_ROLES),
    ...pointOf,
  }),
  z.object({
    gap: z.literal("input_role_undeclared"),
    role: z.enum(CERTIFICATE_INPUT_ROLES),
    ...tableOf,
  }),
  z.object({ gap: z.literal("coverage_unchecked") }),
  z.object({
    gap: z.literal("expanded_uncertainty_not_k_times_uc"),
    ...resultRowOf,
    expandedUncertainty: z.string(),
    coverageFactorTimesCombined: z.string(),
  }),
  z.object({
    gap: z.literal("coverage_factor_not_declared"),
    ...resultRowOf,
    coverageFactor: z.string(),
    declaredFactor: z.string(),
  }),
  z.object({
    gap: z.literal("coverage_factor_not_of_probability"),
    ...resultRowOf,
    coverageFactor: z.string(),
    expectedCoverageFactor: z.string(),
    probability: z.string(),
    effectiveDegreesOfFreedom: z.string(),
  }),
  z.object({
    gap: z.literal("fixed_coverage_factor_too_small"),
    ...resultRowOf,
    coverageFactor: z.string(),
    requiredCoverageFactor: z.string(),
    probability: z.string(),
    effectiveDegreesOfFreedom: z.string(),
  }),
  z.object({
    gap: z.literal("fixed_coverage_factor_not_normal"),
    ...resultRowOf,
    coverageFactor: z.string(),
    probability: z.string(),
    quantity: z.string(),
    distribution: z.enum(["rectangular", "triangular", "uShaped"]),
  }),
  z.object({
    gap: z.literal("degrees_of_freedom_below_one"),
    ...resultRowOf,
    effectiveDegreesOfFreedom: z.string(),
  }),
  z.object({
    gap: z.literal("curve_fit_inconsistent"),
    fit: z.string(),
    chiSquared: z.string(),
    degreesOfFreedom: z.string(),
  }),
]);
export type CertificateLayoutGap = z.infer<typeof certificateLayoutGapSchema>;
export type CertificateReportedPoint = z.infer<typeof reportedPointSchema>;

export const SIGNING_FAILURE_CAUSES = [
  "timestamp",
  "certificate_expired",
  "certificate_not_yet_valid",
  "certificate_revoked",
  "invalid_chain",
  "credential_unreadable",
  "other",
] as const;
export type SigningFailureCause = (typeof SIGNING_FAILURE_CAUSES)[number];

export const SIGNATURE_REQUIRED_CAUSES = [
  "master_key_missing",
  "no_active_certificate",
] as const;

export const certificateRenderFailureSchema = z.discriminatedUnion("code", [
  z.object({ code: z.literal("frozen_input_invalid") }),
  z.object({ code: z.literal("job_data_missing") }),
  z.object({
    code: z.literal("layout_incomplete"),
    gaps: z.array(certificateLayoutGapSchema),
  }),
  z.object({ code: z.literal("pdf_conversion_failed") }),
  z.object({ code: z.literal("storage_failed") }),
  z.object({
    code: z.literal("signing_certificate_lapsed"),
    lapse: z.enum(SIGNING_LAPSE_KINDS),
    expiredOn: z.iso.date().nullable(),
    icpBrasil: z.boolean(),
  }),
  z.object({
    code: z.literal("signature_required"),
    cause: z.enum(SIGNATURE_REQUIRED_CAUSES),
  }),
  z.object({ code: z.literal("timestamp_authority_refused") }),
  z.object({ code: z.literal("timestamp_authority_missing") }),
  z.object({ code: z.literal("signing_custody_key_missing") }),
  z.object({
    code: z.literal("signing_failed"),
    cause: z.enum(SIGNING_FAILURE_CAUSES),
  }),
  z.object({ code: z.literal("render_stuck"), minutes: z.number().int() }),
  z.object({ code: z.literal("render_abandoned") }),
  z.object({ code: z.literal("unexpected") }),
]);
export type CertificateRenderFailure = z.infer<
  typeof certificateRenderFailureSchema
>;

export function readCertificateRenderFailure(
  value: unknown,
): CertificateRenderFailure | null {
  const parsed = certificateRenderFailureSchema.safeParse(value);
  return parsed.success ? parsed.data : null;
}
