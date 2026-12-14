import { z } from "zod";

export const UNSIGNED_ISSUANCE_REASON_MIN_LENGTH = 15;
export const UNSIGNED_ISSUANCE_REASON_MAX_LENGTH = 500;

export const UnsignedIssuanceSettingSchema = z.discriminatedUnion("enabled", [
  z.object({
    enabled: z.literal(true),
    reason: z
      .string()
      .trim()
      .min(
        UNSIGNED_ISSUANCE_REASON_MIN_LENGTH,
        `Informe a justificativa (mínimo de ${UNSIGNED_ISSUANCE_REASON_MIN_LENGTH} caracteres)`,
      )
      .max(UNSIGNED_ISSUANCE_REASON_MAX_LENGTH),
  }),
  z.object({ enabled: z.literal(false) }),
]);
