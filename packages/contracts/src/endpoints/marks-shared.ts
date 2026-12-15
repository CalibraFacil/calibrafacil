import { z } from "zod";
import { LEGAL_METROLOGY_AUTHORIZATION_KINDS } from "@calibra-facil/shared/country/types";
import { nullableString } from "../common";

export const jobLinkSchema = z.object({
  kind: z.enum(["service_order", "calibration_job"]),
  publicId: z.string(),
  label: z.string(),
});

export const markAuthorizationSchema = z.object({
  id: z.number(),
  kind: z.enum(LEGAL_METROLOGY_AUTHORIZATION_KINDS),
  number: z.string(),
  authority: nullableString,
  validUntil: nullableString,
  markSupply: z.record(z.string(), z.string()),
  sealIdentifiers: z.array(z.string()),
});
export type MarkAuthorizationDto = z.infer<typeof markAuthorizationSchema>;
