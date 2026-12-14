import { uiText } from "@calibra-facil/shared/ui-text";
import { z } from "zod";
import { ListAssetTypesQuerySchema } from "@calibra-facil/schemas";

import { jsonRecordSchema, nullableString } from "../common";
import { endpoint, type EndpointGroup } from "./define";

const assetTypeSchema = z.object({
  id: z.number(),
  name: z.string(),
  slug: z.string(),
  description: nullableString,
  definition: z.array(jsonRecordSchema).nullable(),
});
export type AssetTypeListItem = z.infer<typeof assetTypeSchema>;

export const assetTypesResponseSchema = z.object({
  data: z.array(assetTypeSchema),
});
export type AssetTypesResponse = z.infer<typeof assetTypesResponseSchema>;

export const assetTypeEndpoints = {
  list: endpoint({
    method: "get",
    path: "/api/asset-types",
    query: ListAssetTypesQuerySchema,
    response: assetTypesResponseSchema,
    failure: uiText("Falha ao carregar tipos de instrumento"),
    policy: "local-first-read-through-sync",
  }),
} as const satisfies EndpointGroup;
