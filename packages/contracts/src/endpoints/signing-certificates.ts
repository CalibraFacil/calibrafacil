import { uiText } from "@calibra-facil/shared/ui-text";
import { z } from "zod";
import { UnsignedIssuanceSettingSchema } from "@calibra-facil/schemas";
import {
  SIGNING_PROFILES,
  SIGNING_TRUST_LISTS,
} from "@calibra-facil/shared/signing-profile";

import { nullableString, unitContextSchema } from "../common";
import { endpoint, routeId, type EndpointGroup } from "./define";

export const UploadSigningCertificateSchema = z.object({
  name: z.string().min(1).max(100),
  p12Base64: z.string().min(1),
  password: z.string().min(1),
  setAsDefault: z.boolean().optional().default(false),
});

export const RevokeSigningCertificateSchema = z.object({
  reason: z.string().min(1).max(500),
});

export const SigningPolicySchema = z.object({ requireSignature: z.boolean() });

export const SigningProfileSchema = z.enum(SIGNING_PROFILES);

export const SetSigningProfileSchema = z.object({
  profile: SigningProfileSchema.nullable(),
  tsaUrl: z
    .string()
    .trim()
    .max(500)
    .regex(/^https?:\/\/\S+$/)
    .nullable(),
});

const subjectIdentifierSchema = z.object({
  scheme: z.string(),
  value: z.string(),
  country: nullableString.optional(),
});

const qualifiedServiceSchema = z.object({
  list: z.enum(SIGNING_TRUST_LISTS).optional(),
  territory: z.string(),
  tspName: z.string(),
  serviceName: z.string(),
});

const signingProfileStateSchema = z.object({
  current: SigningProfileSchema,
  stored: SigningProfileSchema.nullable(),
  countryDefault: SigningProfileSchema,
  allowed: z.array(SigningProfileSchema),
  country: z.string(),
  tsaUrl: nullableString,
  serverTsaConfigured: z.boolean(),
  trustLists: z.array(
    z.object({
      list: z.enum(SIGNING_TRUST_LISTS),
      sequenceNumber: z.number().nullable(),
      builtAt: z.string(),
    }),
  ),
});
export type SigningProfileState = z.infer<typeof signingProfileStateSchema>;

const certificateIdParams = z.object({ id: routeId });

const signingCertificateSchema = z.object({
  id: z.number(),
  unitId: z.number(),
  name: z.string(),
  serialNumber: z.string(),
  issuerCn: z.string(),
  subjectCn: z.string(),
  subjectCpfCnpj: nullableString.optional(),
  subjectIdentifier: subjectIdentifierSchema.nullable().optional(),
  signingProfile: SigningProfileSchema.nullable().optional(),
  qualifiedService: qualifiedServiceSchema.nullable().optional(),
  validFrom: z.string(),
  validUntil: z.string(),
  isActive: z.boolean(),
  isDefault: z.boolean(),
  createdAt: z.string(),
  createdByName: nullableString,
  revokedAt: nullableString,
  revokedReason: nullableString,
  status: z.enum(["valid", "expired", "not_yet_valid", "revoked"]),
});

const unsignedIssuanceSchema = z.object({
  enabled: z.boolean(),
  reason: nullableString,
  setAt: nullableString.optional(),
  setByName: nullableString.optional(),
});
export type UnsignedIssuanceSetting = z.infer<typeof unsignedIssuanceSchema>;

export const signingCertificatesListResponseSchema = z.object({
  certificates: z.array(signingCertificateSchema),
  unit: unitContextSchema,
  requireSignature: z.boolean(),
  unsignedIssuance: unsignedIssuanceSchema,
  profile: signingProfileStateSchema.optional(),
});
export type SigningCertificatesListResponse = z.infer<
  typeof signingCertificatesListResponseSchema
>;
export type SigningCertificate =
  SigningCertificatesListResponse["certificates"][number];

const messageResponseSchema = z.object({ message: z.string() });

const DESKTOP_LABEL = "Certificado de assinatura";

export const signingCertificateEndpoints = {
  list: endpoint({
    method: "get",
    path: "/api/signing/certificates",
    response: signingCertificatesListResponseSchema,
    failure: uiText("Falha ao carregar os certificados"),
    policy: "cloud-only",
    desktopLabel: DESKTOP_LABEL,
    desktopFlavor: "cloud-sync",
  }),
  upload: endpoint({
    method: "post",
    path: "/api/signing/certificates",
    body: UploadSigningCertificateSchema,
    response: z.object({
      message: z.string(),
      certificate: z.object({
        id: z.number(),
        unitId: z.number(),
        name: z.string(),
        serialNumber: z.string(),
        issuerCn: z.string(),
        subjectCn: z.string(),
        subjectIdentifier: subjectIdentifierSchema.nullable().optional(),
        signingProfile: SigningProfileSchema.nullable().optional(),
        qualifiedService: qualifiedServiceSchema.nullable().optional(),
        validFrom: z.string(),
        validUntil: z.string(),
        isDefault: z.boolean(),
      }),
    }),
    failure: uiText("Falha ao enviar o certificado"),
    policy: "cloud-only",
    desktopLabel: DESKTOP_LABEL,
    desktopFlavor: "cloud-sync",
  }),
  setDefault: endpoint({
    method: "post",
    path: "/api/signing/certificates/:id/set-default",
    params: certificateIdParams,
    response: messageResponseSchema,
    failure: uiText("Falha ao definir o certificado padrão"),
    policy: "cloud-only",
    desktopLabel: DESKTOP_LABEL,
    desktopFlavor: "cloud-sync",
  }),
  revoke: endpoint({
    method: "delete",
    path: "/api/signing/certificates/:id",
    params: certificateIdParams,
    body: RevokeSigningCertificateSchema,
    response: messageResponseSchema,
    failure: uiText("Falha ao revogar o certificado"),
    policy: "cloud-only",
    desktopLabel: DESKTOP_LABEL,
    desktopFlavor: "cloud-sync",
  }),
  setPolicy: endpoint({
    method: "patch",
    path: "/api/signing/policy",
    body: SigningPolicySchema,
    response: z.object({ requireSignature: z.boolean() }),
    failure: uiText("Falha ao atualizar a política de assinatura"),
    policy: "cloud-only",
    desktopLabel: "Política de assinatura",
    desktopFlavor: "cloud-sync",
  }),
  getProfile: endpoint({
    method: "get",
    path: "/api/signing/profile",
    response: z.object({ profile: signingProfileStateSchema }),
    failure: uiText("Falha ao carregar o perfil de assinatura"),
    policy: "cloud-only",
    desktopLabel: "Perfil de assinatura",
    desktopFlavor: "cloud-sync",
  }),
  setProfile: endpoint({
    method: "patch",
    path: "/api/signing/profile",
    body: SetSigningProfileSchema,
    response: z.object({ profile: signingProfileStateSchema }),
    failure: uiText("Falha ao atualizar o perfil de assinatura"),
    policy: "cloud-only",
    desktopLabel: "Perfil de assinatura",
    desktopFlavor: "cloud-sync",
  }),
  setUnsignedIssuance: endpoint({
    method: "patch",
    path: "/api/signing/unsigned-issuance",
    body: UnsignedIssuanceSettingSchema,
    response: z.object({ unsignedIssuance: unsignedIssuanceSchema }),
    failure: uiText("Falha ao atualizar a emissão sem assinatura"),
    policy: "cloud-only",
    desktopLabel: DESKTOP_LABEL,
    desktopFlavor: "cloud-sync",
  }),
} as const satisfies EndpointGroup;
