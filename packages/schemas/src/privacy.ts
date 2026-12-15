import { z } from "zod";
import { uiText } from "@calibra-facil/shared/ui-text";
import {
  DATA_SUBJECT_KINDS,
  DATA_SUBJECT_REQUEST_KINDS,
  LEGAL_HOLD_SUBJECT_KINDS,
  MARKETING_CONSENT_BASES,
  MARKETING_CONSENT_SOURCES,
  MARKETING_CONSENT_STATUSES,
  MAXIMUM_RETENTION_YEARS,
  RETENTION_RECORD_CLASSES,
} from "@calibra-facil/shared/country/privacy-vocabulary";

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .nullish()
    .transform((value) => (value ? value : null));

const optionalEmail = z
  .string()
  .trim()
  .max(320)
  .nullish()
  .transform((value) => (value ? value.toLowerCase() : null))
  .refine(
    (value) => value === null || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value),
    uiText("E-mail inválido"),
  );

const requiredReason = z
  .string()
  .trim()
  .min(3, uiText("Explique o motivo"))
  .max(2000);

export const RetentionRecordClassSchema = z.enum(RETENTION_RECORD_CLASSES);

export const RetentionPolicyInputSchema = z.object({
  years: z
    .number()
    .int()
    .min(1)
    .max(MAXIMUM_RETENTION_YEARS)
    .nullish()
    .transform((value) => value ?? null),
  sweepEnabled: z.boolean().default(false),
});
export type RetentionPolicyInput = z.infer<typeof RetentionPolicyInputSchema>;

export const PrivacyOfficerInputSchema = z.object({
  name: optionalText(200),
  title: optionalText(200),
  email: optionalEmail,
  phone: optionalText(60),
});
export type PrivacyOfficerInput = z.infer<typeof PrivacyOfficerInputSchema>;

export const PrivacyNoticeInputSchema = z.object({
  text: optionalText(50_000),
});
export type PrivacyNoticeInput = z.infer<typeof PrivacyNoticeInputSchema>;

export const LegalHoldSubjectKindSchema = z.enum(LEGAL_HOLD_SUBJECT_KINDS);

export const LegalHoldInputSchema = z.object({
  subjectKind: LegalHoldSubjectKindSchema,
  subjectId: z.string().trim().min(1).max(120),
  reason: requiredReason,
});
export type LegalHoldInput = z.infer<typeof LegalHoldInputSchema>;

export const LegalHoldReleaseInputSchema = z.object({
  reason: requiredReason,
});
export type LegalHoldReleaseInput = z.infer<typeof LegalHoldReleaseInputSchema>;

export const DATA_SUBJECT_REQUEST_CHANNELS = [
  "email",
  "portal",
  "phone",
  "letter",
  "in_person",
] as const;
export type DataSubjectRequestChannel =
  (typeof DATA_SUBJECT_REQUEST_CHANNELS)[number];

export const DataSubjectRequestInputSchema = z.object({
  kind: z.enum(DATA_SUBJECT_REQUEST_KINDS),
  subjectKind: z.enum(DATA_SUBJECT_KINDS),
  subjectId: z.string().trim().min(1).max(120),
  channel: z
    .enum(DATA_SUBJECT_REQUEST_CHANNELS)
    .nullish()
    .transform((value) => value ?? null),
  notes: optionalText(4000),
});
export type DataSubjectRequestInput = z.infer<
  typeof DataSubjectRequestInputSchema
>;

export const DataSubjectRequestRejectInputSchema = z.object({
  reason: requiredReason,
});

export const CustomerContactInputSchema = z.object({
  name: z.string().trim().min(1, uiText("Informe o nome do contato")).max(200),
  email: optionalEmail,
  phone: optionalText(60),
  jobTitle: optionalText(200),
  isPrimary: z.boolean().default(false),
});
export type CustomerContactInput = z.infer<typeof CustomerContactInputSchema>;

export const MarketingConsentInputSchema = z
  .object({
    status: z.enum(MARKETING_CONSENT_STATUSES),
    basis: z
      .enum(MARKETING_CONSENT_BASES)
      .nullish()
      .transform((value) => value ?? null),
    source: z.enum(MARKETING_CONSENT_SOURCES),
    sourceDetail: optionalText(500),
  })
  .refine((value) => value.status !== "granted" || value.basis !== null, {
    path: ["basis"],
    message: uiText("Informe a base do consentimento"),
  });
export type MarketingConsentInput = z.infer<typeof MarketingConsentInputSchema>;
