import { uiText } from "@calibra-facil/shared/ui-text";
import { z } from "zod";

import { endpoint, noContent, type EndpointGroup } from "./define";

export const LIST_VIEW_KEYS = [
  "jobs",
  "service-orders",
  "requests",
  "assets",
  "standards",
  "customers",
  "nc",
  "capa",
  "finance-documents",
] as const;
export type ListViewKey = (typeof LIST_VIEW_KEYS)[number];

export const LIST_VIEW_SCOPES = ["personal", "lab"] as const;
export type ListViewScope = (typeof LIST_VIEW_SCOPES)[number];

export const LIST_VIEW_NAME_MAX = 40;
const PARAM_KEY = /^[a-z][a-z0-9_-]{0,31}$/i;
const PARAM_MAX = 20;

export const listViewParamsSchema = z
  .record(z.string().regex(PARAM_KEY), z.string().max(500))
  .refine((params) => Object.keys(params).length <= PARAM_MAX);

const listViewNameSchema = z.string().trim().min(1).max(LIST_VIEW_NAME_MAX);

export const listViewSchema = z.object({
  id: z.string(),
  listKey: z.enum(LIST_VIEW_KEYS),
  name: z.string(),
  params: z.record(z.string(), z.string()),
  scope: z.enum(LIST_VIEW_SCOPES),
  position: z.number(),
  canManage: z.boolean(),
});
export type ListView = z.infer<typeof listViewSchema>;

export const listViewsResponseSchema = z.object({
  data: z.array(listViewSchema),
  canManageLabViews: z.boolean(),
});
export type ListViewsResponse = z.infer<typeof listViewsResponseSchema>;

export const createListViewSchema = z.object({
  listKey: z.enum(LIST_VIEW_KEYS),
  name: listViewNameSchema,
  params: listViewParamsSchema,
  scope: z.enum(LIST_VIEW_SCOPES),
});
export type CreateListViewInput = z.infer<typeof createListViewSchema>;

export const updateListViewSchema = z
  .object({
    name: listViewNameSchema.optional(),
    params: listViewParamsSchema.optional(),
  })
  .refine((body) => body.name !== undefined || body.params !== undefined);
export type UpdateListViewInput = z.infer<typeof updateListViewSchema>;

const idParams = z.object({ id: z.string().min(1).max(64) });

const DESKTOP_LABEL = "Visões salvas";

export const listViewEndpoints = {
  list: endpoint({
    method: "get",
    path: "/api/list-views",
    query: z.object({ list: z.enum(LIST_VIEW_KEYS) }),
    response: listViewsResponseSchema,
    failure: uiText("Falha ao carregar as visões salvas"),
    policy: "cloud-only",
    desktopLabel: DESKTOP_LABEL,
  }),
  create: endpoint({
    method: "post",
    path: "/api/list-views",
    body: createListViewSchema,
    response: listViewSchema,
    status: 201,
    failure: uiText("Não foi possível salvar a visão"),
    policy: "cloud-only",
    desktopLabel: DESKTOP_LABEL,
  }),
  update: endpoint({
    method: "patch",
    path: "/api/list-views/:id",
    params: idParams,
    body: updateListViewSchema,
    response: listViewSchema,
    failure: uiText("Não foi possível alterar a visão"),
    policy: "cloud-only",
    desktopLabel: DESKTOP_LABEL,
  }),
  remove: endpoint({
    method: "delete",
    path: "/api/list-views/:id",
    params: idParams,
    response: noContent,
    status: 204,
    failure: uiText("Não foi possível excluir a visão"),
    policy: "cloud-only",
    desktopLabel: DESKTOP_LABEL,
  }),
} as const satisfies EndpointGroup;
