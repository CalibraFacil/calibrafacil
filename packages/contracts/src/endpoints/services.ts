import { uiText } from "@calibra-facil/shared/ui-text";
import { z } from "zod";
import {
  CreateServiceSchema,
  ListServicesQuerySchema,
  UpdateServiceSchema,
} from "@calibra-facil/schemas";

import { nullableNumber, nullableString, paginationSchema } from "../common";
import { endpoint, type EndpointGroup } from "./define";

const serviceRowSchema = z.object({
  id: z.number(),
  publicId: z.string(),
  name: z.string(),
  description: nullableString,
  methodId: nullableNumber,
  assetTypeId: nullableNumber,
  price: nullableNumber,
  currency: z.string(),
  tat: nullableNumber,
  isActive: z.boolean(),
  createdAt: z.string(),
  updatedAt: z.string(),
});

const serviceSchema = serviceRowSchema.extend({
  methodPublicId: nullableString,
  methodName: nullableString,
  methodVersion: nullableNumber,
  methodStatus: nullableString,
  assetTypeName: nullableString,
  assetTypeSlug: nullableString,
});
export type ServiceRecord = z.infer<typeof serviceSchema>;

const servicesListResponseSchema = z.object({
  data: z.array(serviceSchema),
  pagination: paginationSchema,
});
export type ServicesListResponse = z.infer<typeof servicesListResponseSchema>;

const serviceAuditEntrySchema = z.object({
  id: z.number(),
  action: z.string(),
  changes: z.unknown(),
  performedAt: z.string(),
  performedBy: z.string(),
  performerName: nullableString,
  ipAddress: nullableString,
  reason: nullableString,
});
export type ServiceAuditLogEntry = z.infer<typeof serviceAuditEntrySchema>;

const DESKTOP_LABEL = "Catálogo de serviços";

export const serviceEndpoints = {
  list: endpoint({
    method: "get",
    path: "/api/services",
    query: ListServicesQuerySchema,
    response: servicesListResponseSchema,
    failure: uiText("Falha ao carregar serviços"),
    policy: "cloud-only",
    desktopLabel: DESKTOP_LABEL,
    permission: { service: ["read"] },
  }),
  get: endpoint({
    method: "get",
    path: "/api/services/:id",
    response: serviceSchema,
    failure: uiText("Falha ao carregar serviço"),
    policy: "cloud-only",
    desktopLabel: DESKTOP_LABEL,
    permission: { service: ["read"] },
  }),
  auditLog: endpoint({
    method: "get",
    path: "/api/services/:id/audit-log",
    response: z.object({ data: z.array(serviceAuditEntrySchema) }),
    failure: uiText("Falha ao carregar histórico"),
    policy: "cloud-only",
    desktopLabel: DESKTOP_LABEL,
    permission: { service: ["read"] },
  }),
  create: endpoint({
    method: "post",
    path: "/api/services",
    body: CreateServiceSchema,
    response: serviceRowSchema,
    status: 201,
    failure: uiText("Erro ao criar serviço"),
    policy: "cloud-only",
    desktopLabel: DESKTOP_LABEL,
    permission: { service: ["create"] },
  }),
  update: endpoint({
    method: "put",
    path: "/api/services/:id",
    body: UpdateServiceSchema,
    response: serviceRowSchema,
    failure: uiText("Erro ao atualizar serviço"),
    policy: "cloud-only",
    desktopLabel: DESKTOP_LABEL,
    permission: { service: ["update"] },
  }),
  deactivate: endpoint({
    method: "delete",
    path: "/api/services/:id",
    response: z.object({ message: z.string(), data: serviceRowSchema }),
    failure: uiText("Erro ao desativar serviço"),
    policy: "cloud-only",
    desktopLabel: DESKTOP_LABEL,
    permission: { service: ["delete"] },
  }),
} as const satisfies EndpointGroup;
