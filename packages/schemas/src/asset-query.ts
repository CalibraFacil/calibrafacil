import { METROLOGY_REGIMES } from "@calibra-facil/shared/legal-metrology";
import { uiText } from "@calibra-facil/shared/ui-text";
import { z } from "zod";
import { ASSET_STATUSES } from "./machines/inventory";

export const AssetStatusSchema = z.enum(ASSET_STATUSES);

export const ListAssetsQuerySchema = z.object({
  page: z.coerce.number().min(1).default(1),
  limit: z.coerce.number().min(1).max(100).default(20),
  customerId: z.coerce.number().optional(),
  assetTypeId: z.coerce.number().optional(),
  status: AssetStatusSchema.optional(),
  query: z.string().optional(),
});

export const SetCalibrationIntervalSchema = z.object({
  intervalMonths: z
    .number()
    .int(uiText("A periodicidade deve ser um número inteiro de meses"))
    .min(1, uiText("A periodicidade deve ser de pelo menos 1 mês"))
    .max(120, uiText("A periodicidade deve ser de no máximo 120 meses")),
  rationale: z.string().trim().min(1, uiText("Justificativa é obrigatória")),
  source: z.enum(["customer", "engine"]).default("customer"),
});

export const MetrologyRegimeSchema = z.enum(METROLOGY_REGIMES);
export type MetrologyRegime = z.infer<typeof MetrologyRegimeSchema>;
