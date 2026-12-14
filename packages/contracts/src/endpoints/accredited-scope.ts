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
  createdAt: z.string(),
  updatedAt: z.string(),
});
export type AccreditedScopeLine = z.infer<typeof accreditedScopeLineSchema>;

const scopeEnforcementModeSchema = z.enum(["warn", "enforce"]);
export type ScopeEnforcementMode = z.infer<typeof scopeEnforcementModeSchema>;

export const accreditedScopeResponseSchema = z.object({
  lines: z.array(accreditedScopeLineSchema),
  unit: unitContextSchema,
  enforcementMode: scopeEnforcementModeSchema,
  enforcementModeIsDefault: z.boolean(),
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
  setEnforcementMode: endpoint({
    method: "put",
    path: "/api/accredited-scope/enforcement",
    body: z.object({ mode: scopeEnforcementModeSchema }),
    response: z.object({
      message: z.string(),
      enforcementMode: scopeEnforcementModeSchema,
    }),
    failure: uiText("Falha ao alterar o modo da guarda de escopo"),
    policy: "cloud-only",
    desktopLabel: DESKTOP_LABEL,
  }),
} as const satisfies EndpointGroup;
