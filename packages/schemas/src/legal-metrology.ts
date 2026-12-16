import { z } from "zod";
import { uiText } from "@calibra-facil/shared/ui-text";
import { isCalendarDayKey } from "@calibra-facil/shared/calendar-date";
import {
  LEGAL_INSTRUMENT_CATEGORIES,
  LEGAL_METROLOGY_CAPABILITIES,
  MODEL_APPROVAL_KINDS,
} from "@calibra-facil/shared/country/legal-metrology-ids";
import { LEGAL_METROLOGY_AUTHORIZATION_KINDS } from "@calibra-facil/shared/country/types";
import { SUPPLY_MODELS } from "@calibra-facil/shared/marks";

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .nullish()
    .transform((value) => (value ? value : null));

const calendarDay = z
  .string()
  .trim()
  .refine(isCalendarDayKey, uiText("Data inválida"))
  .nullish()
  .transform((value) => value ?? null);

const httpsUrl = z
  .string()
  .trim()
  .max(500)
  .nullish()
  .transform((value) => (value ? value : null))
  .refine(
    (value) => value === null || /^https:\/\/\S+$/.test(value),
    uiText("Use um endereço https://"),
  );

export const MarkSupplySettingSchema = z
  .record(z.string(), z.enum(SUPPLY_MODELS))
  .default({});

export const LegalMetrologyAuthorizationKindSchema = z.enum(
  LEGAL_METROLOGY_AUTHORIZATION_KINDS,
);

export const LegalMetrologyCapabilitySchema = z.enum(
  LEGAL_METROLOGY_CAPABILITIES,
);

export const LegalMetrologyAuthorizationInputSchema = z
  .object({
    kind: LegalMetrologyAuthorizationKindSchema,
    unitId: z
      .number()
      .int()
      .positive()
      .nullish()
      .transform((v) => v ?? null),
    authority: optionalText(200),
    number: z
      .string()
      .trim()
      .min(1, uiText("Informe o número da autorização"))
      .max(120),
    region: optionalText(12),
    instrumentCategories: z
      .array(z.enum(LEGAL_INSTRUMENT_CATEGORIES))
      .default([])
      .transform((values) => [...new Set(values)]),
    scopeDescription: optionalText(2000),
    capabilities: z
      .array(LegalMetrologyCapabilitySchema)
      .min(1, uiText("Marque o que a autorização permite"))
      .transform((values) => [...new Set(values)]),
    validFrom: calendarDay,
    validUntil: calendarDay,
    markSupply: MarkSupplySettingSchema,
    notes: optionalText(2000),
  })
  .refine(
    (value) =>
      value.validFrom === null ||
      value.validUntil === null ||
      value.validFrom <= value.validUntil,
    {
      message: uiText("O fim da validade vem depois do início"),
      path: ["validUntil"],
    },
  );

export type LegalMetrologyAuthorizationInput = z.infer<
  typeof LegalMetrologyAuthorizationInputSchema
>;

export const ModelApprovalKindSchema = z.enum(MODEL_APPROVAL_KINDS);

export const AssetModelApprovalInputSchema = z.object({
  kind: ModelApprovalKindSchema,
  number: z
    .string()
    .trim()
    .min(1, uiText("Informe o número da aprovação"))
    .max(120),
  issuer: optionalText(200),
  url: httpsUrl,
  notes: optionalText(1000),
});

export type AssetModelApprovalInput = z.infer<
  typeof AssetModelApprovalInputSchema
>;
