import { uiText } from "@calibra-facil/shared/ui-text";
import { z } from "zod";
import {
  NFSE_CERTIFICATE_REFUSALS,
  NFSE_ENVIRONMENTS,
  NFSE_ISS_RETENTIONS,
  NFSE_PROFILE_BLOCKERS,
  NFSE_SIMPLES_OPTIONS,
  NFSE_SIMPLES_TAX_REGIMES,
  NFSE_SPECIAL_TAX_REGIMES,
  NfseFiscalProfileInputSchema,
  ServiceFiscalCodeInputSchema,
} from "@calibra-facil/schemas";

import { nullableNumber, nullableString, unitContextSchema } from "../common";
import { endpoint, noContent, routeId, type EndpointGroup } from "./define";

/**
 * The laboratory's own NFS-e (Brazilian service invoice): the fiscal settings
 * of a unit and the fiscal codes of its services. Response schemas are wire
 * schemas written from what `apps/api/src/domains/finance/routes/nfse.ts`
 * returns; the request schemas live in `@calibra-facil/schemas` (`nfse.ts`).
 *
 * Cloud-only: fiscal documents are never issued or configured offline.
 */

const DESKTOP_LABEL = "NFS-e";

const profileBlockerSchema = z.object({
  code: z.enum(NFSE_PROFILE_BLOCKERS),
  message: z.string(),
});

const fiscalProfileSchema = z.object({
  municipalRegistration: nullableString,
  municipalityCode: z.string(),
  simplesOption: z.enum(NFSE_SIMPLES_OPTIONS),
  simplesTaxRegime: z.enum(NFSE_SIMPLES_TAX_REGIMES).nullable(),
  specialTaxRegime: z.enum(NFSE_SPECIAL_TAX_REGIMES),
  signingCertificateId: nullableNumber,
  environment: z.enum(NFSE_ENVIRONMENTS),
  productionEnabledAt: nullableString,
  dpsSeries: z.number(),
  nextDpsNumber: z.number(),
  approximateTaxBps: nullableNumber,
  fallbackServiceId: nullableNumber,
  updatedAt: z.string(),
});
export type NfseFiscalProfile = z.infer<typeof fiscalProfileSchema>;

const certificateOptionSchema = z.object({
  id: z.number(),
  name: z.string(),
  subjectCn: z.string(),
  subjectCpfCnpj: nullableString,
  validUntil: z.string(),
  /** Whether this wallet certificate may sign and transmit the unit's NFS-e. */
  eligible: z.boolean(),
  refusalCode: z.enum(NFSE_CERTIFICATE_REFUSALS).nullable(),
  refusalMessage: nullableString,
});
export type NfseCertificateOption = z.infer<typeof certificateOptionSchema>;

export const nfseSettingsResponseSchema = z.object({
  unit: unitContextSchema,
  /** Who issues: the unit when it declares a CNPJ, else the organization. */
  emitter: z.object({
    source: z.enum(["unit", "organization"]),
    cnpj: nullableString,
    legalName: nullableString,
    city: nullableString,
    state: nullableString,
  }),
  profile: fiscalProfileSchema.nullable(),
  certificates: z.array(certificateOptionSchema),
  /** What stops the unit from issuing; empty when the settings are complete. */
  blockers: z.array(profileBlockerSchema),
});
export type NfseSettingsResponse = z.infer<typeof nfseSettingsResponseSchema>;

const serviceFiscalCodeSchema = z.object({
  nationalTaxCode: z.string(),
  /** The LC 116 item the national code belongs to (`17.09`). */
  lc116Item: nullableString,
  municipalTaxCode: nullableString,
  nbsCode: nullableString,
  issRateBps: nullableNumber,
  issRetention: z.enum(NFSE_ISS_RETENTIONS),
  updatedAt: z.string(),
});

const serviceFiscalCodeRowSchema = z.object({
  serviceId: z.number(),
  serviceName: z.string(),
  isActive: z.boolean(),
  /** Null: the service has no fiscal codes and cannot be invoiced. */
  code: serviceFiscalCodeSchema.nullable(),
});
export type ServiceFiscalCodeRow = z.infer<typeof serviceFiscalCodeRowSchema>;

export const serviceFiscalCodesResponseSchema = z.object({
  unit: unitContextSchema,
  data: z.array(serviceFiscalCodeRowSchema),
});
export type ServiceFiscalCodesResponse = z.infer<
  typeof serviceFiscalCodesResponseSchema
>;

const serviceIdParams = z.object({ serviceId: routeId });

export const nfseEndpoints = {
  getSettings: endpoint({
    method: "get",
    path: "/api/finance/nfse/settings",
    response: nfseSettingsResponseSchema,
    failure: uiText("Erro ao carregar as configurações da NFS-e"),
    policy: "cloud-only",
    desktopLabel: DESKTOP_LABEL,
    permission: { financial: ["read"] },
  }),
  saveSettings: endpoint({
    method: "put",
    path: "/api/finance/nfse/settings",
    body: NfseFiscalProfileInputSchema,
    response: nfseSettingsResponseSchema,
    failure: uiText("Erro ao salvar as configurações da NFS-e"),
    policy: "cloud-only",
    desktopLabel: DESKTOP_LABEL,
    permission: { financial: ["read"] },
  }),
  listServiceCodes: endpoint({
    method: "get",
    path: "/api/finance/nfse/service-codes",
    response: serviceFiscalCodesResponseSchema,
    failure: uiText("Erro ao carregar os códigos fiscais dos serviços"),
    policy: "cloud-only",
    desktopLabel: DESKTOP_LABEL,
    permission: { financial: ["read"] },
  }),
  saveServiceCode: endpoint({
    method: "put",
    path: "/api/finance/nfse/service-codes/:serviceId",
    params: serviceIdParams,
    body: ServiceFiscalCodeInputSchema,
    response: z.object({ data: serviceFiscalCodeRowSchema }),
    failure: uiText("Erro ao salvar os códigos fiscais do serviço"),
    policy: "cloud-only",
    desktopLabel: DESKTOP_LABEL,
    permission: { financial: ["read"] },
  }),
  removeServiceCode: endpoint({
    method: "delete",
    path: "/api/finance/nfse/service-codes/:serviceId",
    params: serviceIdParams,
    response: noContent,
    status: 204,
    failure: uiText("Erro ao remover os códigos fiscais do serviço"),
    policy: "cloud-only",
    desktopLabel: DESKTOP_LABEL,
    permission: { financial: ["read"] },
  }),
} as const satisfies EndpointGroup;
