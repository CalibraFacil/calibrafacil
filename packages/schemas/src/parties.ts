import { uiText } from "@calibra-facil/shared/ui-text";
import { z } from "zod";
import {
  checkIdentifier,
  COUNTRY_MODULES,
  IDENTIFIER_SCHEME_KEYS,
  IDENTIFIER_VALIDATION_STATES,
  normalizeIdentifier,
} from "@calibra-facil/shared/country";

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

const addressPart = (max: number) => z.string().trim().max(max).optional();

export const PostalAddressSchema = z.object({
  country: CountryCodeSchema.optional(),
  street: addressPart(200),
  number: addressPart(32),
  unit: addressPart(64),
  complement: addressPart(120),
  locality: addressPart(120),
  city: addressPart(120),
  cityCode: addressPart(16),
  subdivision: addressPart(16),
  postalCode: addressPart(16),
  addressLanguage: z.enum(["nl", "fr", "de"]).optional(),
});

export type PostalAddressInput = z.infer<typeof PostalAddressSchema>;

export const PartyIdentifierInputSchema = z.object({
  scheme: IdentifierSchemeSchema,
  value: z.string().trim().min(1, uiText("Informe o número")).max(64),
  isPrimary: z.boolean().optional(),
});

export type PartyIdentifierInput = z.infer<typeof PartyIdentifierInputSchema>;

export const PartyIdentifiersInputSchema = z
  .array(PartyIdentifierInputSchema)
  .max(20)
  .superRefine((identifiers, context) => {
    const seen = new Set<string>();
    let primaries = 0;
    identifiers.forEach((identifier, index) => {
      if (identifier.isPrimary) primaries += 1;
      const key = `${identifier.scheme}:${normalizeIdentifier(identifier.scheme, identifier.value)}`;
      if (seen.has(key)) {
        context.addIssue({
          code: "custom",
          path: [index, "value"],
          message: uiText("Este identificador já está na lista"),
        });
      }
      seen.add(key);
      const check = checkIdentifier(identifier.scheme, identifier.value);
      if (check.blocking) {
        context.addIssue({
          code: "custom",
          path: [index, "value"],
          message:
            check.state === "checksum_warning"
              ? uiText("O dígito verificador não confere")
              : uiText("Formato não reconhecido"),
        });
      }
    });
    if (primaries > 1) {
      context.addIssue({
        code: "custom",
        path: [],
        message: uiText("Só um identificador pode ser o principal"),
      });
    }
  });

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
