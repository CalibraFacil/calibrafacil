import { uiText } from "@calibra-facil/shared/ui-text";
import { z } from "zod";

export const isValidDateString = (value: string) =>
  !Number.isNaN(new Date(value).getTime());

export const VisitReschedulePreferredPeriodSchema = z.enum([
  "MORNING",
  "AFTERNOON",
  "ANY",
]);

const VisitReschedulePreferredWindowSchema = z.object({
  date: z
    .string()
    .refine(isValidDateString, { message: uiText("Data preferida invalida") }),
  period: VisitReschedulePreferredPeriodSchema.default("ANY"),
  note: z.string().trim().max(200).optional(),
});

export const PortalVisitRescheduleRequestSchema = z.object({
  reason: z.string().trim().max(1000).optional().nullable(),
  preferredWindows: z
    .array(VisitReschedulePreferredWindowSchema)
    .max(3, uiText("Informe no maximo 3 janelas preferidas"))
    .default([]),
});
