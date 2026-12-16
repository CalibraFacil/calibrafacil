import { z } from "zod";
import { CERTIFICATE_LIFECYCLE_STATUS } from "@calibra-facil/schemas/certificate-lifecycle";
import { CertificateLanguageSchema } from "@calibra-facil/schemas/certificate-language";
import {
  PublicServiceOrderAccessViewSchema,
  RedeemServiceOrderAccessCodeResponseSchema,
} from "@calibra-facil/schemas/service-orders";

import {
  SIGNING_PROFILES,
  SIGNING_TRUST_LISTS,
} from "@calibra-facil/shared/signing-profile";

import {
  nullableString,
  scopeVerdictSchema,
  subjectIdentifierSchema,
} from "./common";

const verificationLinkSchema = z.object({
  id: z.number(),
  jobId: z.string(),
  verificationToken: z.string(),
});

const digitalSignatureSchema = z.discriminatedUnion("signed", [
  z.object({
    signed: z.literal(true),
    signedAt: nullableString,
    signerName: nullableString,
    signerIdentifier: subjectIdentifierSchema.nullable(),
    certificateSerial: nullableString,
    pdfHash: nullableString,
    ltvEnabled: z.boolean().nullable(),
  }),
  z.object({ signed: z.literal(false) }),
]);

const issuedSigningSchema = z.object({
  profile: z.enum(SIGNING_PROFILES).nullable(),
  level: z.enum(["B-B", "B-T", "B-LT"]).nullable(),
  releasedBy: z.object({ name: z.string(), role: nullableString }).nullable(),
  electronicSignature: z
    .object({ signerName: z.string(), signedAt: z.string() })
    .nullable(),
});
export type IssuedSigningResponse = z.infer<typeof issuedSigningSchema>;

export const verificationResponseSchema = z.object({
  valid: z.boolean(),
  certificateStatus: z.enum(CERTIFICATE_LIFECYCLE_STATUS.states),
  withdrawnAt: nullableString,
  jobId: z.string(),
  status: z.string(),
  hasDocument: z.boolean(),
  lab: z.string(),
  accreditation: z
    .object({
      accredited: z.boolean(),
      number: nullableString,
      bodyCode: z.string().optional(),
      bodyName: nullableString.optional(),
      verdict: scopeVerdictSchema.optional(),
    })
    .optional(),
  customer: z.string(),
  certificateLanguage: CertificateLanguageSchema.optional(),
  asset: z.object({ name: z.string(), tag: nullableString }),
  service: z.string(),
  performedAt: nullableString,
  approvedAt: nullableString,
  digitalSignature: digitalSignatureSchema,
  signing: issuedSigningSchema.optional(),
  isSuperseded: z.boolean(),
  isAmendment: z.boolean(),
  amendmentNumber: z.number().nullable(),
  amendmentReason: nullableString,
  supersededAt: nullableString,
  supersededBy: verificationLinkSchema.nullable(),
  supersedes: verificationLinkSchema.nullable(),
});
export type VerificationResponse = z.infer<typeof verificationResponseSchema>;

const verdictSignerSchema = z.object({
  commonName: nullableString,
  identifier: subjectIdentifierSchema.nullable(),
  certificateSerial: nullableString,
});

const signatureVerdictSchema = z.object({
  hashMatch: z.boolean().nullable(),
  signatureCryptographicallyValid: z.boolean(),
  chainValid: z.boolean(),
  signerChainsToIcpRoot: z.boolean(),
  certNotExpiredAtCheckDate: z.boolean(),
  signaturePresent: z.boolean(),
  timestampPresent: z.boolean().optional(),
  timestamp: z
    .object({ time: nullableString, tsaCommonName: nullableString })
    .nullable()
    .optional(),
  revocationChecked: z.boolean().optional(),
  certificateRevoked: z.boolean().nullable().optional(),
  revocationTime: nullableString.optional(),
  signer: verdictSignerSchema,
  validationDataEmbedded: z.boolean().optional(),
  trustList: z
    .object({
      list: z.enum(SIGNING_TRUST_LISTS),
      territory: z.string(),
      tspName: z.string(),
      serviceName: z.string(),
    })
    .nullable()
    .optional(),
  overall: z.enum(["VALID", "ALTERED", "UNSIGNED", "REVOKED", "UNVERIFIABLE"]),
  details: z.array(z.string()),
});
export type SignatureVerdictResponse = z.infer<typeof signatureVerdictSchema>;

export const signatureVerificationResponseSchema = z.object({
  signed: z.boolean(),
  profile: z.enum(SIGNING_PROFILES).nullable().optional(),
  source: z.enum(["issue", "live"]).nullable(),
  computedAt: nullableString,
  verdict: signatureVerdictSchema.nullable(),
});
export type SignatureVerificationResponse = z.infer<
  typeof signatureVerificationResponseSchema
>;

export const verificationMatchResponseSchema = z.object({
  match: z.boolean(),
  expectedSha256: z.string(),
  uploadedSha256: z.string(),
  uploadedVerdict: signatureVerdictSchema,
});
export type VerificationMatchResponse = z.infer<
  typeof verificationMatchResponseSchema
>;

export const verificationDownloadResponseSchema = z.object({ url: z.string() });

export const invitationLookupResponseSchema = z.object({
  id: z.string(),
  email: z.string(),
  role: z.string(),
  status: z.string(),
  expiresAt: z.string(),
  organizationId: z.string(),
  organizationName: z.string(),
  organizationSlug: z.string(),
  inviterEmail: z.string(),
});
export type InvitationLookupResponse = z.infer<
  typeof invitationLookupResponseSchema
>;

export const magicLinkPreviewResponseSchema = z.discriminatedUnion("found", [
  z.object({ found: z.literal(false) }),
  z.object({
    found: z.literal(true),
    name: z.string(),
    email: z.string(),
    image: nullableString,
    organizationName: nullableString,
    organizationLogo: nullableString,
  }),
]);
export type MagicLinkPreviewResponse = z.infer<
  typeof magicLinkPreviewResponseSchema
>;

export const publicServiceOrderAccessResponseSchema = z.object({
  data: PublicServiceOrderAccessViewSchema,
});

export const publicServiceOrderRedeemResponseSchema =
  RedeemServiceOrderAccessCodeResponseSchema;
