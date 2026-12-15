import { uiText } from "@calibra-facil/shared/ui-text";
import { z } from "zod";
import {
  CountryModuleSchema,
  PartyIdentifierSchema,
  UpdateOrganizationProfileSchema,
} from "@calibra-facil/schemas";

import { nullableString } from "../common";
import { endpoint, type EndpointGroup } from "./define";

export const organizationProfileResponseSchema = z.object({
  cnpj: nullableString,
  accreditationNumber: nullableString,
  accreditationBodyCode: nullableString,
  accreditationBody: nullableString,
  accreditationActive: z.boolean(),
  accreditationValidFrom: nullableString,
  accreditationValidUntil: nullableString,
  permissionariaAuthorizationNumber: nullableString,
  permissionariaAuthorizationState: nullableString,
  street: nullableString,
  number: nullableString,
  complement: nullableString,
  neighbourhood: nullableString,
  city: nullableString,
  state: nullableString,
  cep: nullableString,
  phone: nullableString,
  email: nullableString,
  website: nullableString,
  technicalManagerName: nullableString,
  technicalManagerTitle: nullableString,
  timeZone: z.string().optional(),
  paperSize: z.enum(["A4", "Letter"]).nullable().optional(),
  currency: z.string().optional(),
  country: nullableString.optional(),
  countryConfirmed: z.boolean().optional(),
  countryLocked: z.boolean().optional(),
  enabledModules: z.array(CountryModuleSchema).optional(),
  postalCode: nullableString.optional(),
  subdivision: nullableString.optional(),
  locality: nullableString.optional(),
  cityCode: nullableString.optional(),
  unitDetail: nullableString.optional(),
  identifiers: z.array(PartyIdentifierSchema).optional(),
});
export type OrganizationProfileResponse = z.infer<
  typeof organizationProfileResponseSchema
>;

export const organizationProfileEndpoints = {
  get: endpoint({
    method: "get",
    path: "/api/organization/profile",
    response: organizationProfileResponseSchema,
    failure: uiText("Falha ao carregar o perfil do laboratório"),
    policy: "cloud-only",
    desktopLabel: "Perfil do laboratório",
  }),
  update: endpoint({
    method: "patch",
    path: "/api/organization/profile",
    body: UpdateOrganizationProfileSchema,
    response: organizationProfileResponseSchema,
    failure: uiText("Falha ao atualizar o perfil do laboratório"),
    policy: "cloud-only",
    desktopLabel: "Perfil do laboratório",
    permission: { organization: ["update"] },
  }),
} as const satisfies EndpointGroup;
