import { uiText } from "@calibra-facil/shared/ui-text";
import { z } from "zod";
import {
  AssetStatusSchema,
  CreateAssetSchema,
  ListAssetsQuerySchema,
  MeasurementUnitSchema,
  MetrologyRegimeSchema,
  UpdateAssetSchema,
} from "@calibra-facil/schemas";

import { nullableString, paginationSchema } from "../common";
import { endpoint, type EndpointGroup } from "./define";

const jsonRecordSchema = z.record(z.string(), z.unknown());

export const assetRecordSchema = z.object({
  id: z.number(),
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
