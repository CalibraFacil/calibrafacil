import { uiText } from "@calibra-facil/shared/ui-text";
import { z } from "zod";
import {
  AccreditedScopeLineSchema,
  CmcTypeSchema,
} from "@calibra-facil/schemas";

import { nullableNumber, nullableString, unitContextSchema } from "../common";
import { endpoint, routeId, type EndpointGroup } from "./define";

const accreditedScopeLineSchema = z.object({
  id: z.number(),
  unitId: z.number(),
  quantityKind: z.string(),
  rangeMin: z.number(),
  rangeMax: z.number(),
  rangeUnit: z.string(),
  cmcType: CmcTypeSchema,
  cmcA: z.number(),
  cmcB: nullableNumber,
  cmcUnit: z.string(),
  coverageFactor: z.number(),
  description: nullableString,
  validFrom: nullableString,
  validUntil: nullableString,
  assetTypeId: nullableNumber,
  methodRootIds: z.array(z.number()).nullable(),
  accreditationId: nullableNumber,
  createdAt: z.string(),
  updatedAt: z.string(),
});
export type AccreditedScopeLine = z.infer<typeof accreditedScopeLineSchema>;

const scopeAssetTypeOptionSchema = z.object({
  id: z.number(),
  name: z.string(),
  slug: z.string(),
});

const scopeMethodOptionSchema = z.object({
  rootId: z.number(),
  name: z.string(),
  version: z.number(),
});
export type ScopeMethodOption = z.infer<typeof scopeMethodOptionSchema>;

const scopeAccreditationOptionSchema = z.object({
  id: z.number(),
  label: z.string(),
});
export type ScopeAccreditationOption = z.infer<
  typeof scopeAccreditationOptionSchema
>;

export const accreditedScopeResponseSchema = z.object({
  lines: z.array(accreditedScopeLineSchema),
  accreditations: z.array(scopeAccreditationOptionSchema).default([]),
  unit: unitContextSchema,
  assetTypes: z.array(scopeAssetTypeOptionSchema),
  methods: z.array(scopeMethodOptionSchema),
});
export type AccreditedScopeResponse = z.infer<
  typeof accreditedScopeResponseSchema
>;

export const saveAccreditedScopeLineResponseSchema = z.object({
  message: z.string(),
  data: accreditedScopeLineSchema,
  unit: unitContextSchema,
});
export type SaveAccreditedScopeLineResponse = z.infer<
  typeof saveAccreditedScopeLineResponseSchema
>;

const DESKTOP_LABEL = "Escopo acreditado (CMC)";

export const accreditedScopeEndpoints = {
  list: endpoint({
    method: "get",
    path: "/api/accredited-scope",
    response: accreditedScopeResponseSchema,
    failure: uiText("Falha ao carregar o escopo acreditado"),
    policy: "cloud-only",
    desktopLabel: DESKTOP_LABEL,
  }),
  save: endpoint({
    method: "put",
    path: "/api/accredited-scope",
    body: AccreditedScopeLineSchema,
    response: saveAccreditedScopeLineResponseSchema,
    failure: uiText("Falha ao salvar"),
    policy: "cloud-only",
    desktopLabel: DESKTOP_LABEL,
  }),
  delete: endpoint({
    method: "delete",
    path: "/api/accredited-scope/:id",
    params: z.object({ id: routeId }),
    response: z.object({ message: z.string() }),
    failure: uiText("Falha ao remover"),
    policy: "cloud-only",
    desktopLabel: DESKTOP_LABEL,
  }),
} as const satisfies EndpointGroup;
