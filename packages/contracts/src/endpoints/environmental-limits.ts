import { uiText } from "@calibra-facil/shared/ui-text";
import { z } from "zod";

import { EnvironmentalLimitsSchema } from "@calibra-facil/schemas";

import { nullableNumber, nullableString, unitContextSchema } from "../common";
import { endpoint, routeId, type EndpointGroup } from "./define";

const environmentalLimitRowSchema = z.object({
  id: z.number(),
  unitId: z.number(),
  assetTypeId: nullableNumber,
  temperatureMin: nullableNumber,
  temperatureMax: nullableNumber,
  humidityMin: nullableNumber,
  humidityMax: nullableNumber,
  pressureMin: nullableNumber,
  pressureMax: nullableNumber,
  createdAt: z.string(),
  updatedAt: z.string(),
});
export type EnvironmentalLimitRow = z.infer<typeof environmentalLimitRowSchema>;

const environmentalLimitSchema = environmentalLimitRowSchema.extend({
  assetTypeName: nullableString,
  assetTypeSlug: nullableString,
});
export type EnvironmentalLimit = z.infer<typeof environmentalLimitSchema>;

export const environmentalLimitsResponseSchema = z.object({
  limits: z.array(environmentalLimitSchema),
  unit: unitContextSchema,
});
export type EnvironmentalLimitsResponse = z.infer<
  typeof environmentalLimitsResponseSchema
>;

const effectiveLimitsSourceSchema = z.enum(["asset_type", "unit_default"]);

export const effectiveEnvironmentalLimitsResponseSchema = z.object({
  limits: environmentalLimitRowSchema.nullable(),
  source: effectiveLimitsSourceSchema.nullable(),
  unit: unitContextSchema.optional(),
});
export type EffectiveEnvironmentalLimitsResponse = z.infer<
  typeof effectiveEnvironmentalLimitsResponseSchema
>;

export const saveEnvironmentalLimitResponseSchema = z.object({
  message: z.string(),
  data: environmentalLimitRowSchema,
  unit: unitContextSchema,
});
export type SaveEnvironmentalLimitResponse = z.infer<
  typeof saveEnvironmentalLimitResponseSchema
>;

export const deleteEnvironmentalLimitResponseSchema = z.object({
  message: z.string(),
});
export type DeleteEnvironmentalLimitResponse = z.infer<
  typeof deleteEnvironmentalLimitResponseSchema
>;

const DESKTOP_LABEL = "Limites ambientais";

export const environmentalLimitEndpoints = {
  list: endpoint({
    method: "get",
    path: "/api/environmental-limits",
    response: environmentalLimitsResponseSchema,
    failure: uiText("Falha ao carregar limites"),
    policy: "local-first-read-through-sync",
  }),
  effective: endpoint({
    method: "get",
    path: "/api/environmental-limits/effective/:assetTypeId",
    params: z.object({ assetTypeId: routeId }),
    query: z.object({ unitId: z.string().optional() }),
    response: effectiveEnvironmentalLimitsResponseSchema,
    failure: uiText("Falha ao carregar limites efetivos"),
    policy: "local-first-read-through-sync",
  }),
  save: endpoint({
    method: "put",
    path: "/api/environmental-limits",
    body: EnvironmentalLimitsSchema,
    response: saveEnvironmentalLimitResponseSchema,
    failure: uiText("Falha ao salvar"),
    policy: "cloud-only",
    desktopLabel: DESKTOP_LABEL,
  }),
  delete: endpoint({
    method: "delete",
    path: "/api/environmental-limits/:id",
    params: z.object({ id: routeId }),
    response: deleteEnvironmentalLimitResponseSchema,
    failure: uiText("Falha ao remover"),
    policy: "cloud-only",
    desktopLabel: DESKTOP_LABEL,
  }),
} as const satisfies EndpointGroup;
