import { uiText } from "@calibra-facil/shared/ui-text";
import { z } from "zod";
import {
  AssetStatusSchema,
  CreateAssetSchema,
  ListAssetsQuerySchema,
  MeasurementUnitSchema,
  MetrologyRegimeSchema,
  ServiceOrderStatusSchema,
  UpdateAssetSchema,
} from "@calibra-facil/schemas";

import { nullableString, paginationSchema } from "../common";
import { endpoint, type EndpointGroup } from "./define";

const jsonRecordSchema = z.record(z.string(), z.unknown());

export const assetRecordSchema = z.object({
  id: z.number(),
  publicId: z.string(),
  customerId: z.number(),
  assetTypeId: z.number(),
  name: z.string(),
  manufacturer: nullableString,
  model: nullableString,
  serialNumber: z.string(),
  tag: z.string(),
  status: AssetStatusSchema,
  baseMeasurementUnit: MeasurementUnitSchema.nullable(),
  specifications: jsonRecordSchema.nullable(),
  lastCalibrationDate: nullableString,
  nextCalibrationDate: nullableString,
  comments: nullableString,
  metrologyRegime: MetrologyRegimeSchema,
  createdAt: z.string(),
  updatedAt: z.string(),
});
export type AssetRecord = z.infer<typeof assetRecordSchema>;

const assetSchema = assetRecordSchema.extend({
  customerPublicId: z.string(),
  customerName: z.string(),
  customerTaxId: nullableString,
  assetTypeName: z.string(),
  assetTypeSlug: nullableString,
  assetTypeDefinition: z.array(jsonRecordSchema).nullable(),
});

export const assetsListResponseSchema = z.object({
  data: z.array(assetSchema),
  pagination: paginationSchema,
});
export type AssetsListResponse = z.infer<typeof assetsListResponseSchema>;

export const assetDetailSchema = assetSchema.extend({
  modelId: z.string().nullable().optional(),
  installedAt: nullableString,
  regulatedInterval: jsonRecordSchema.nullable(),
  nextLegalVerificationDate: nullableString,
});
export type AssetDetail = z.infer<typeof assetDetailSchema>;

const assetAuditEntrySchema = z.object({
  id: z.number(),
  action: z.string(),
  changes: z.unknown(),
  performedAt: z.string(),
  performedBy: z.string(),
  performerName: nullableString,
  ipAddress: nullableString,
  reason: nullableString,
});
export type AssetAuditLogEntry = z.infer<typeof assetAuditEntrySchema>;

export const INTAKE_SEARCH_LIMIT_MAX = 50;

export const assetIntakeSearchQuerySchema = z.object({
  query: z.string().trim().max(120).default(""),
  limit: z.coerce
    .number()
    .int()
    .min(1)
    .max(INTAKE_SEARCH_LIMIT_MAX)
    .default(20),
});
export type AssetIntakeSearchQuery = z.input<
  typeof assetIntakeSearchQuerySchema
>;

const assetIntakeOpenServiceOrderSchema = z.object({
  publicId: z.string(),
  serviceOrderNumber: z.string(),
  status: ServiceOrderStatusSchema,
});

export const assetIntakeMatchSchema = z.object({
  id: z.number(),
  name: z.string(),
  tag: z.string(),
  serialNumber: z.string(),
  manufacturer: nullableString,
  model: nullableString,
  assetTypeName: z.string(),
  assetTypeSlug: nullableString,
  status: AssetStatusSchema,
  metrologyRegime: MetrologyRegimeSchema,
  lastCalibrationDate: nullableString,
  nextCalibrationDate: nullableString,
  customerId: z.number(),
  customerName: z.string(),
  customerTaxId: nullableString,
  customerSuspended: z.boolean(),
  openServiceOrder: assetIntakeOpenServiceOrderSchema.nullable(),
});
export type AssetIntakeMatch = z.infer<typeof assetIntakeMatchSchema>;

export const assetIntakeSearchResponseSchema = z.object({
  data: z.array(assetIntakeMatchSchema),
});
export type AssetIntakeSearchData = z.infer<
  typeof assetIntakeSearchResponseSchema
>;

export const assetEndpoints = {
  list: endpoint({
    method: "get",
    path: "/api/assets",
    query: ListAssetsQuerySchema,
    response: assetsListResponseSchema,
    failure: uiText("Falha ao carregar instrumentos"),
    policy: "local-first-read-through-sync",
    permission: { equipment: ["read"] },
  }),
  create: endpoint({
    method: "post",
    path: "/api/assets",
    body: CreateAssetSchema,
    response: assetRecordSchema,
    status: 201,
    failure: uiText("Erro ao criar instrumento"),
    policy: "local-command-sync",
    permission: { equipment: ["create"] },
  }),
  intakeSearch: endpoint({
    method: "get",
    path: "/api/assets/intake-search",
    query: assetIntakeSearchQuerySchema,
    response: assetIntakeSearchResponseSchema,
    failure: uiText("Falha ao buscar instrumentos"),
    policy: "local-first-read-through-sync",
    permission: { equipment: ["read"] },
  }),
  get: endpoint({
    method: "get",
    path: "/api/assets/:id",
    response: assetDetailSchema,
    failure: uiText("Falha ao carregar instrumento"),
    policy: "local-first-read-through-sync",
    permission: { equipment: ["read"] },
  }),
  update: endpoint({
    method: "put",
    path: "/api/assets/:id",
    body: UpdateAssetSchema,
    response: assetRecordSchema,
    failure: uiText("Erro ao atualizar instrumento"),
    policy: "cloud-only",
    desktopLabel: "Edição de instrumentos",
    permission: { equipment: ["update"] },
  }),
  auditLog: endpoint({
    method: "get",
    path: "/api/assets/:id/audit-log",
    response: z.object({ data: z.array(assetAuditEntrySchema) }),
    failure: uiText("Falha ao carregar histórico"),
    policy: "cloud-only",
    desktopLabel: "Edição de instrumentos",
    permission: { equipment: ["read"] },
  }),
} as const satisfies EndpointGroup;
