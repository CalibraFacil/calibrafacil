import { uiText } from "@calibra-facil/shared/ui-text";
import { z } from "zod";
import {
  COUNTRY_MODULES,
  IDENTIFIER_SCHEME_KEYS,
  IDENTIFIER_VALIDATION_STATES,
} from "@calibra-facil/shared/country/types";

export const CountryCodeSchema = z
  .string()
  .trim()
  .toUpperCase()
  .regex(/^[A-Z]{2}$/, uiText("País inválido"));

export const IdentifierSchemeSchema = z.enum(IDENTIFIER_SCHEME_KEYS);

export const IdentifierValidationStateSchema = z.enum(
  IDENTIFIER_VALIDATION_STATES,
);

export const CountryModuleSchema = z.enum(COUNTRY_MODULES);

export const PartyIdentifierInputSchema = z.object({
  scheme: IdentifierSchemeSchema,
  value: z.string().trim().min(1, uiText("Informe o número")).max(64),
  isPrimary: z.boolean().optional(),
});

export type PartyIdentifierInput = z.infer<typeof PartyIdentifierInputSchema>;

export const PartyIdentifiersInputSchema = z
  .array(PartyIdentifierInputSchema)
  .max(20)
  .refine(
    (identifiers) =>
      identifiers.filter((identifier) => identifier.isPrimary).length <= 1,
    { message: uiText("Só um identificador pode ser o principal") },
  );

export const IdentifierVerificationSchema = z.object({
  source: z.string(),
  checkedAt: z.string(),
  result: z.enum(["valid", "invalid", "unavailable"]),
  reference: z.string().nullable().optional(),
});

export const PartyIdentifierSchema = z.object({
  id: z.number(),
  scheme: z.string(),
  value: z.string(),
  display: z.string(),
  issuingCountry: z.string().nullable(),
  isPrimary: z.boolean(),
  validationState: IdentifierValidationStateSchema,
  verification: IdentifierVerificationSchema.nullable().optional(),
});

export type PartyIdentifier = z.infer<typeof PartyIdentifierSchema>;
