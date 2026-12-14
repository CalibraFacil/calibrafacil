import { uiText } from "@calibra-facil/shared/ui-text";
import { z } from "zod";
import { UpdateOrganizationProfileSchema } from "@calibra-facil/schemas";

import { nullableString } from "../common";
import { endpoint, type EndpointGroup } from "./define";

/** The laboratory profile as `PATCH /api/organization/profile` answers it. */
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
});
export type OrganizationProfileResponse = z.infer<
  typeof organizationProfileResponseSchema
>;

export const organizationProfileEndpoints = {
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
