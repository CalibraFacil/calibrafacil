import { uiText } from "@calibra-facil/shared/ui-text";
import { z } from "zod";

import { endpoint, type EndpointGroup } from "./define";

const DESKTOP_LABEL = "Catálogo de fabricantes e modelos";

const plateBoundSchema = z.object({
  from: z.number().optional(),
  to: z.number().optional(),
  unit: z.string(),
});

export const modelPlateSchema = z.object({
  classes: z.array(z.string()).optional(),
  max: plateBoundSchema.optional(),
  e: plateBoundSchema.optional(),
  d: plateBoundSchema.optional(),
  dEqualsE: z.boolean().optional(),
  n: plateBoundSchema.optional(),
  minLoad: z.string().optional(),
  temperature: z.object({ from: z.number(), to: z.number() }).optional(),
  fields: z.record(z.string(), z.union([z.number(), z.string()])).optional(),
  fieldUnits: z.record(z.string(), z.string()).optional(),
});
export type ModelPlateDto = z.infer<typeof modelPlateSchema>;

const approvalStatusSchema = z.enum([
  "em_vigor",
  "revisto",
  "expirado",
  "revogado",
]);

export const catalogApprovalSchema = z.object({
  name: z.string(),
  number: z.number(),
  year: z.number(),
  status: approvalStatusSchema,
  pdfUrl: z.string().nullable(),
});
export type CatalogApproval = z.infer<typeof catalogApprovalSchema>;

export const catalogOptionSchema = z.object({
  key: z.string(),
  kind: z.enum(["model", "brand"]),
  modelId: z.string().nullable(),
  brand: z.string(),
  manufacturer: z.string().nullable(),
  model: z.string().nullable(),
  family: z.boolean(),
  part: z.enum(["instrument", "indicator", "load_cell"]),
  approval: catalogApprovalSchema.nullable(),
  plate: modelPlateSchema.nullable(),
  verified: z.boolean(),
  typedModel: z.string().optional(),
  match: z.enum([
    "exact",
    "family",
    "approval",
    "start",
    "typo",
    "inside",
    "brand_only",
  ]),
  brandApprox: z.boolean(),
  approvalMatched: z.boolean(),
});
export type CatalogOption = z.infer<typeof catalogOptionSchema>;

export const catalogSearchQuerySchema = z.object({
  q: z.string().max(120),
  assetTypeSlug: z.string().max(80).optional(),
  limit: z.coerce.number().int().min(1).max(25).default(12),
});

const catalogSearchResponseSchema = z.object({
  data: z.array(catalogOptionSchema),
});

const pendingModelSchema = z.object({
  id: z.string(),
  brand: z.string(),
  model: z.string(),
  family: z.boolean(),
  part: z.enum(["instrument", "indicator", "load_cell"]),
  assetTypeSlugs: z.array(z.string()),
  approval: catalogApprovalSchema.extend({ ementa: z.string() }).nullable(),
  createdAt: z.string(),
});
export type PendingCatalogModel = z.infer<typeof pendingModelSchema>;

const syncRunSchema = z.object({
  startedAt: z.string(),
  finishedAt: z.string().nullable(),
  outcome: z.enum(["off", "ok", "blocked", "error"]).nullable(),
  actsNew: z.number(),
  modelsNew: z.number(),
});

export const catalogReviewSchema = z.object({
  syncEnabled: z.boolean(),
  canDecide: z.boolean(),
  lastRun: syncRunSchema.nullable(),
  pending: z.array(pendingModelSchema),
  counts: z.object({
    brands: z.number(),
    models: z.number(),
    approvals: z.number(),
    pending: z.number(),
  }),
});
export type CatalogReview = z.infer<typeof catalogReviewSchema>;

export const catalogDecisionSchema = z.object({
  modelIds: z.array(z.string().min(1).max(200)).min(1).max(200),
  decision: z.enum(["accepted", "rejected"]),
});
export type CatalogDecisionInput = z.infer<typeof catalogDecisionSchema>;

export const instrumentCatalogEndpoints = {
  search: endpoint({
    method: "get",
    path: "/api/instrument-catalog/search",
    query: catalogSearchQuerySchema,
    response: catalogSearchResponseSchema,
    failure: uiText("Falha ao buscar no catálogo de modelos"),
    policy: "cloud-only",
    desktopLabel: DESKTOP_LABEL,
    permission: { equipment: ["read"] },
  }),
  model: endpoint({
    method: "get",
    path: "/api/instrument-catalog/models/:id",
    params: z.object({ id: z.string().min(1).max(200) }),
    response: catalogOptionSchema,
    failure: uiText("Falha ao carregar o modelo do catálogo"),
    policy: "cloud-only",
    desktopLabel: DESKTOP_LABEL,
    permission: { equipment: ["read"] },
  }),
  review: endpoint({
    method: "get",
    path: "/api/instrument-catalog/review",
    response: catalogReviewSchema,
    failure: uiText("Falha ao carregar a conferência de modelos"),
    policy: "cloud-only",
    desktopLabel: DESKTOP_LABEL,
    permission: { settings: ["read"] },
  }),
  decide: endpoint({
    method: "post",
    path: "/api/instrument-catalog/review/decisions",
    body: catalogDecisionSchema,
    response: z.object({ changed: z.number() }),
    failure: uiText("Falha ao registrar a decisão sobre os modelos"),
    policy: "cloud-only",
    desktopLabel: DESKTOP_LABEL,
    permission: { settings: ["update"] },
  }),
} as const satisfies EndpointGroup;
