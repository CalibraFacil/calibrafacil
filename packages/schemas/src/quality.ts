import { uiText } from "@calibra-facil/shared/ui-text";
import { z } from "zod";

export const NonConformanceTypeSchema = z.enum([
  "work",
  "equipment",
  "documentation",
  "out_of_tolerance",
]);

export const CreateNonConformanceSchema = z.object({
  type: NonConformanceTypeSchema,
  description: z
    .string()
    .trim()
    .min(10, uiText("Descrição deve ter pelo menos 10 caracteres")),
  detectedAt: z
    .string()
    .refine((value) => !Number.isNaN(new Date(value).getTime()), {
      message: uiText("Data de detecção inválida"),
    }),
  jobId: z.coerce.number().int().positive().nullish(),
});

export type CreateNonConformanceInput = z.infer<
  typeof CreateNonConformanceSchema
>;

export const FlagJobOutOfToleranceSchema = z.object({
  description: z
    .string()
    .trim()
    .min(10, uiText("Descrição deve ter pelo menos 10 caracteres"))
    .optional(),
  affectedScope: z.string().trim().max(2000).optional(),
  notifyCustomer: z.boolean().default(true),
});

export const ImpactedCertificatesQuerySchema = z.object({
  from: z
    .string()
    .refine((value) => !Number.isNaN(new Date(value).getTime()), {
      message: uiText("Data inicial inválida"),
    })
    .optional(),
  to: z
    .string()
    .refine((value) => !Number.isNaN(new Date(value).getTime()), {
      message: uiText("Data final inválida"),
    })
    .optional(),
});

export const SendStandardRecallSchema = z.object({
  jobIds: z
    .array(z.coerce.number().int().positive())
    .min(1, uiText("Selecione ao menos um certificado"))
    .max(500, uiText("Máximo de 500 certificados por envio")),
  from: z
    .string()
    .refine((value) => !Number.isNaN(new Date(value).getTime()), {
      message: uiText("Data inicial inválida"),
    })
    .optional(),
  to: z
    .string()
    .refine((value) => !Number.isNaN(new Date(value).getTime()), {
      message: uiText("Data final inválida"),
    })
    .optional(),
});

export const OotImpactItemDispositionSchema = z.enum([
  "no_impact",
  "recheck",
  "notify_downstream",
  "other",
]);

const OotImpactAssessmentItemSchema = z.object({
  description: z
    .string()
    .trim()
    .min(3, uiText("Descreva o item/medição afetada"))
    .max(500),
  disposition: OotImpactItemDispositionSchema,
  note: z.string().trim().max(1000).optional(),
});

export const OotImpactConclusionSchema = z.enum([
  "no_significant_impact",
  "impact_confirmed",
  "inconclusive",
]);

export const SaveOotImpactAssessmentSchema = z.object({
  deviationSummary: z
    .string()
    .trim()
    .min(10, uiText("Descreva a natureza e magnitude do desvio"))
    .max(4000),
  deviationMagnitude: z.coerce.number().positive().optional(),
  customerTolerance: z.coerce.number().positive().optional(),
  toleranceUnit: z.string().trim().max(50).optional(),
  affectedFrom: z
    .string()
    .refine((value) => !Number.isNaN(new Date(value).getTime()), {
      message: uiText("Data inicial inválida"),
    })
    .optional(),
  affectedTo: z
    .string()
    .refine((value) => !Number.isNaN(new Date(value).getTime()), {
      message: uiText("Data final inválida"),
    })
    .optional(),
  items: z.array(OotImpactAssessmentItemSchema).max(100).default([]),
  conclusion: OotImpactConclusionSchema.optional(),
  correctiveActionNote: z.string().trim().max(4000).optional(),
});

export type SaveOotImpactAssessmentInput = z.infer<
  typeof SaveOotImpactAssessmentSchema
>;

export const RegisterOotAcknowledgementSchema = z.object({
  note: z
    .string()
    .trim()
    .min(3, uiText("Descreva como o recebimento foi confirmado"))
    .max(2000),
});

export const CorrectiveActionSourceSchema = z.enum([
  "internal_audit",
  "customer_complaint",
  "nc_detection",
  "external_audit",
  "management_review",
  "proficiency_test",
  "spc_signal",
]);

export const CorrectiveActionTypeSchema = z.enum(["corrective", "preventive"]);

export const CorrectiveActionSeveritySchema = z.enum([
  "minor",
  "major",
  "critical",
]);

export const CorrectiveActionCategorySchema = z.enum([
  "method",
  "equipment",
  "personnel",
  "procedure",
  "environment",
  "other",
]);

export const RootCauseAnalysisMethodSchema = z.enum([
  "5_whys",
  "fishbone",
  "pareto",
  "other",
]);

function validIsoDate(message: string) {
  return z
    .string()
    .refine((value) => !Number.isNaN(new Date(value).getTime()), {
      message,
    });
}

export const CreateCapaSchema = z.object({
  title: z
    .string()
    .trim()
    .min(5, uiText("Título deve ter pelo menos 5 caracteres")),
  description: z
    .string()
    .trim()
    .min(10, uiText("Descrição deve ter pelo menos 10 caracteres")),
  source: CorrectiveActionSourceSchema,
  sourceReference: z.string().trim().nullish(),
  detectionDate: validIsoDate(uiText("Data de detecção inválida")),
  type: CorrectiveActionTypeSchema,
  severity: CorrectiveActionSeveritySchema,
  category: CorrectiveActionCategorySchema,
  actionPlan: z
    .string()
    .trim()
    .min(10, uiText("Plano de ação deve ter pelo menos 10 caracteres")),
  responsibleId: z.string().trim().min(1, uiText("Responsável é obrigatório")),
  dueDate: validIsoDate(uiText("Data alvo inválida")),
  rootCauseAnalysis: z.string().trim().nullish(),
  rootCauseAnalysisMethod: RootCauseAnalysisMethodSchema.nullish(),
  preventiveMeasures: z.string().trim().nullish(),
});

export type CreateCapaInput = z.infer<typeof CreateCapaSchema>;
