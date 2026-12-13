import { uiText } from "@calibra-facil/shared/ui-text";
import { z } from "zod";
import { PT_OVERALL_STATUSES, SPC_STATUSES } from "./machines/derived";

/**
 * Proficiency testing & SPC schemas — ISO/IEC 17025 §7.7.
 * Regulated workflow → schema-first; web forms parse through these schemas.
 */

const PtActivityTypeSchema = z.enum([
  "proficiency_test",
  "interlab_comparison",
]);

const PtScoreTypeSchema = z.enum(["en", "z", "z_prime", "zeta"]);

const PtOverallStatusSchema = z.enum(PT_OVERALL_STATUSES);

const SpcChartTypeSchema = z.enum(["i_mr", "xbar_r", "cusum", "ewma"]);

const SpcStatusSchema = z.enum(SPC_STATUSES);

function validIsoDate(message: string) {
  return z
    .string()
    .refine((value) => !Number.isNaN(new Date(value).getTime()), {
      message,
    });
}

export const CreateProficiencyTestSchema = z.object({
  activityType: PtActivityTypeSchema.default("proficiency_test"),
  provider: z.string().trim().min(2, uiText("Provedor é obrigatório")).max(300),
  providerAccreditation: z.string().trim().max(300).optional(),
  ptRound: z.string().trim().min(1, uiText("Rodada é obrigatória")).max(100),
  scopePart: z
    .string()
    .trim()
    .min(2, uiText("Parte do escopo é obrigatória"))
    .max(300),
  metrologyKind: z.string().trim().max(100).optional(),
  standardId: z.coerce.number().int().positive().optional(),
  unitId: z.coerce.number().int().positive().optional(),
  registrationDate: validIsoDate(
    uiText("Data de inscrição inválida"),
  ).optional(),
  participationDate: validIsoDate(
    uiText("Data de participação inválida"),
  ).optional(),
  notes: z.string().trim().max(4000).optional(),
});
export type CreateProficiencyTestInput = z.infer<
  typeof CreateProficiencyTestSchema
>;

export const UpdateProficiencyTestSchema = z.object({
  activityType: PtActivityTypeSchema.optional(),
  provider: z.string().trim().min(2).max(300).optional(),
  providerAccreditation: z.string().trim().max(300).optional().nullable(),
  ptRound: z.string().trim().min(1).max(100).optional(),
  scopePart: z.string().trim().min(2).max(300).optional(),
  metrologyKind: z.string().trim().max(100).optional().nullable(),
  standardId: z.coerce.number().int().positive().optional().nullable(),
  registrationDate: validIsoDate(uiText("Data de inscrição inválida"))
    .optional()
    .nullable(),
  participationDate: validIsoDate(uiText("Data de participação inválida"))
    .optional()
    .nullable(),
  notes: z.string().trim().max(4000).optional().nullable(),
});

/**
 * One measured point of the provider's final report. The API computes the
 * score + verdict from these inputs (ISO 13528) — clients never send verdicts.
 */
const PtResultPointInputSchema = z
  .object({
    label: z
      .string()
      .trim()
      .min(1, uiText("Ponto de medição é obrigatório"))
      .max(200),
    unit: z.string().trim().max(50).optional(),
    labValue: z.coerce.number(),
    labUncertainty: z.coerce
      .number()
      .nonnegative(uiText("A incerteza não pode ser negativa"))
      .optional(),
    refValue: z.coerce.number(),
    refUncertainty: z.coerce
      .number()
      .nonnegative(uiText("A incerteza não pode ser negativa"))
      .optional(),
    sigmaPt: z.coerce
      .number()
      .positive(uiText("σ_pt deve ser maior que zero"))
      .optional(),
    scoreType: PtScoreTypeSchema.default("en"),
  })
  .superRefine((point, ctx) => {
    if (point.scoreType === "en" || point.scoreType === "zeta") {
      if (point.labUncertainty === undefined) {
        ctx.addIssue({
          code: "custom",
          path: ["labUncertainty"],
          message: uiText("Incerteza do laboratório é obrigatória para En/ζ"),
        });
      }
      if (point.refUncertainty === undefined) {
        ctx.addIssue({
          code: "custom",
          path: ["refUncertainty"],
          message: uiText(
            "Incerteza do valor de referência é obrigatória para En/ζ",
          ),
        });
      }
    } else if (point.sigmaPt === undefined) {
      ctx.addIssue({
        code: "custom",
        path: ["sigmaPt"],
        message: uiText("σ_pt é obrigatório para escores z/z′"),
      });
    }
    if (point.scoreType === "z_prime" && point.refUncertainty === undefined) {
      ctx.addIssue({
        code: "custom",
        path: ["refUncertainty"],
        message: uiText("Incerteza do valor designado é obrigatória para z′"),
      });
    }
  });
export type PtResultPointInput = z.infer<typeof PtResultPointInputSchema>;

export const RecordPtResultsSchema = z.object({
  resultReportedAt: validIsoDate(uiText("Data do relatório inválida")),
  results: z
    .array(PtResultPointInputSchema)
    .min(1, uiText("Informe ao menos um ponto de medição"))
    .max(200),
});
export type RecordPtResultsInput = z.infer<typeof RecordPtResultsSchema>;

export const ListProficiencyTestsQuerySchema = z.object({
  page: z.coerce.number().int().positive().default(1),
  limit: z.coerce.number().int().positive().max(100).default(20),
  query: z.string().trim().max(200).optional(),
  status: PtOverallStatusSchema.optional(),
  activityType: PtActivityTypeSchema.optional(),
  scopePart: z.string().trim().max(300).optional(),
});

// --- PT participation plan (NIT-DICLA-026 §9.4; default 4-year cycle) ---

export const CreatePtPlanItemSchema = z.object({
  scopePart: z
    .string()
    .trim()
    .min(2, uiText("Parte do escopo é obrigatória"))
    .max(300),
  riskJustification: z.string().trim().max(2000).optional(),
  frequencyMonths: z.coerce
    .number(uiText("Informe a frequência em meses"))
    .int(uiText("Use um número inteiro de meses"))
    .positive(uiText("A frequência deve ser maior que zero"))
    .max(120, uiText("Frequência máxima de 120 meses"))
    .default(48),
  unitId: z.coerce.number().int().positive().optional(),
  lastSatisfactoryAt: validIsoDate(uiText("Data inválida")).optional(),
});
export type CreatePtPlanItemInput = z.infer<typeof CreatePtPlanItemSchema>;

export const UpdatePtPlanItemSchema = z.object({
  scopePart: z.string().trim().min(2).max(300).optional(),
  riskJustification: z.string().trim().max(2000).optional().nullable(),
  frequencyMonths: z.coerce.number().int().positive().max(120).optional(),
  lastSatisfactoryAt: validIsoDate(uiText("Data inválida"))
    .optional()
    .nullable(),
});

// --- SPC: check-standard readings + control charts (17025 §7.7.1) ---

export const CreateCheckStandardReadingSchema = z.object({
  standardId: z.coerce.number().int().positive(),
  parameter: z
    .string()
    .trim()
    .min(1, uiText("Parâmetro/ponto de medição é obrigatório"))
    .max(200),
  value: z.coerce.number(),
  uncertainty: z.coerce
    .number()
    .nonnegative(uiText("A incerteza não pode ser negativa"))
    .optional(),
  measuredAt: validIsoDate(uiText("Data da medição inválida")),
  sourceJobId: z.coerce.number().int().positive().optional(),
});
export type CreateCheckStandardReadingInput = z.infer<
  typeof CreateCheckStandardReadingSchema
>;

export const ListCheckStandardReadingsQuerySchema = z.object({
  standardId: z.coerce.number().int().positive(),
  parameter: z.string().trim().max(200).optional(),
  limit: z.coerce.number().int().positive().max(500).default(200),
});

const SpcChartParamsSchema = z.object({
  baselineWindow: z.coerce.number().int().min(4).max(200).optional(),
  centerline: z.coerce.number().optional(),
  sigma: z.coerce.number().positive().optional(),
  subgroupSize: z.coerce.number().int().min(2).max(10).optional(),
  cusumK: z.coerce.number().positive().optional(),
  cusumH: z.coerce.number().positive().optional(),
  ewmaLambda: z.coerce.number().gt(0).lte(1).optional(),
  ewmaK: z.coerce.number().positive().optional(),
  enabledRules: z.array(z.string().max(60)).max(20).optional(),
});

export const CreateControlChartSchema = z.object({
  standardId: z.coerce.number().int().positive(),
  parameter: z
    .string()
    .trim()
    .min(1, uiText("Parâmetro/ponto de medição é obrigatório"))
    .max(200),
  chartType: SpcChartTypeSchema.default("i_mr"),
  params: SpcChartParamsSchema.optional(),
  unitId: z.coerce.number().int().positive().optional(),
});
export type CreateControlChartInput = z.infer<typeof CreateControlChartSchema>;

export const UpdateControlChartSchema = z.object({
  chartType: SpcChartTypeSchema.optional(),
  params: SpcChartParamsSchema.optional(),
});
export type UpdateControlChartInput = z.infer<typeof UpdateControlChartSchema>;

export const ListControlChartsQuerySchema = z.object({
  standardId: z.coerce.number().int().positive().optional(),
  status: SpcStatusSchema.optional(),
  page: z.coerce.number().int().positive().default(1),
  limit: z.coerce.number().int().positive().max(100).default(50),
});

export const EscalateControlChartSchema = z.object({
  description: z
    .string()
    .trim()
    .min(10, uiText("Descrição deve ter pelo menos 10 caracteres"))
    .max(4000)
    .optional(),
});
