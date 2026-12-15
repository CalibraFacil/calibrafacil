import { uiText } from "@calibra-facil/shared/ui-text";
import { z } from "zod";
import {
  LaboratoryAccreditationInputSchema,
  LaboratoryAccreditationOrderSchema,
} from "@calibra-facil/schemas";

import { nullableString } from "../common";
import { endpoint, type EndpointGroup } from "./define";

const DESKTOP_LABEL = "Acreditações do laboratório";

export const laboratoryAccreditationSchema = z.object({
  id: z.number(),
  bodyCode: nullableString,
  bodyName: nullableString,
  number: z.string(),
  scopeLabel: nullableString,
  unitId: z.number().nullable(),
  grantedAt: nullableString,
  validFrom: nullableString,
  validUntil: nullableString,
  active: z.boolean(),
  position: z.number(),
  scopeUrl: nullableString,
  markImageUrl: nullableString,
  combinedMarkImageUrl: nullableString,
  combinedMarkAuthorized: z.boolean(),
  markOnLabels: z.boolean(),
  status: z.enum(["inactive", "incomplete", "active", "expired"]),
  scopeLineCount: z.number(),
});
export type LaboratoryAccreditation = z.infer<
  typeof laboratoryAccreditationSchema
>;

export const laboratoryAccreditationListSchema = z.object({
  accreditations: z.array(laboratoryAccreditationSchema),
});
export type LaboratoryAccreditationList = z.infer<
  typeof laboratoryAccreditationListSchema
>;

const markSlotParams = z.object({
  id: z.coerce.number().int().positive(),
  slot: z.enum(["mark", "combined"]),
});

export const accreditationEndpoints = {
  list: endpoint({
    method: "get",
    path: "/api/organization/accreditations",
    response: laboratoryAccreditationListSchema,
    failure: uiText("Falha ao carregar as acreditações"),
    policy: "cloud-only",
    desktopLabel: DESKTOP_LABEL,
  }),
  create: endpoint({
    method: "post",
    path: "/api/organization/accreditations",
    body: LaboratoryAccreditationInputSchema,
    response: laboratoryAccreditationSchema,
    status: 201,
    failure: uiText("Falha ao adicionar a acreditação"),
    policy: "cloud-only",
    desktopLabel: DESKTOP_LABEL,
    permission: { organization: ["update"] },
  }),
  update: endpoint({
    method: "patch",
    path: "/api/organization/accreditations/:id",
    params: z.object({ id: z.coerce.number().int().positive() }),
    body: LaboratoryAccreditationInputSchema,
    response: laboratoryAccreditationSchema,
    failure: uiText("Falha ao salvar a acreditação"),
    policy: "cloud-only",
    desktopLabel: DESKTOP_LABEL,
    permission: { organization: ["update"] },
  }),
  remove: endpoint({
    method: "delete",
    path: "/api/organization/accreditations/:id",
    params: z.object({ id: z.coerce.number().int().positive() }),
    response: z.object({ success: z.literal(true) }),
    failure: uiText("Falha ao remover a acreditação"),
    policy: "cloud-only",
    desktopLabel: DESKTOP_LABEL,
    permission: { organization: ["update"] },
  }),
  reorder: endpoint({
    method: "put",
    path: "/api/organization/accreditations/order",
    body: LaboratoryAccreditationOrderSchema,
    response: laboratoryAccreditationListSchema,
    failure: uiText("Falha ao reordenar as acreditações"),
    policy: "cloud-only",
    desktopLabel: DESKTOP_LABEL,
    permission: { organization: ["update"] },
  }),
  uploadMark: endpoint({
    method: "post",
    path: "/api/organization/accreditations/:id/marks/:slot",
    params: markSlotParams,
    response: laboratoryAccreditationSchema,
    failure: uiText("Falha ao enviar a imagem do símbolo"),
    policy: "cloud-only",
    desktopLabel: DESKTOP_LABEL,
    desktopFlavor: "cloud-sync",
    permission: { organization: ["update"] },
  }),
  deleteMark: endpoint({
    method: "delete",
    path: "/api/organization/accreditations/:id/marks/:slot",
    params: markSlotParams,
    response: laboratoryAccreditationSchema,
    failure: uiText("Falha ao remover a imagem do símbolo"),
    policy: "cloud-only",
    desktopLabel: DESKTOP_LABEL,
    permission: { organization: ["update"] },
  }),
} as const satisfies EndpointGroup;
