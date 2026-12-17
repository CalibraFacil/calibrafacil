import { uiText } from "@calibra-facil/shared/ui-text";
import { z } from "zod";
import {
  AssignTrainingSchema,
  CancelCompetenceSchema,
  CreateCompetenceRequestSchema,
  EvaluateCompetenceSchema,
  ListPersonnelCompetenceQuerySchema,
} from "@calibra-facil/schemas";
import { COMPETENCE_STATUSES } from "@calibra-facil/schemas/machines";

import { nullableString, paginationSchema } from "../common";
import { endpoint, routeId, type EndpointGroup } from "./define";
import { trainingRecordRowSchema } from "./training-records";

const competenceStatusSchema = z.enum(COMPETENCE_STATUSES);

const competenceRowSchema = z.object({
  id: z.number(),
  publicId: z.string(),
  organizationId: z.string(),
  userId: nullableString,
  assetTypeId: z.number().nullable(),
  scopeDescription: z.string(),
  status: competenceStatusSchema,
  qualifiedAt: nullableString,
  expiresAt: nullableString,
  certificateR2Key: nullableString,
  certificateFileName: nullableString,
  notes: nullableString,
  requestedBy: z.string(),
  evaluatedBy: nullableString,
  approvedBy: nullableString,
  createdBy: z.string(),
  createdAt: z.string(),
  updatedAt: z.string(),
  deletedAt: nullableString,
});
export type CompetenceRecord = z.infer<typeof competenceRowSchema>;

const competenceListItemSchema = z.object({
  id: z.number(),
  publicId: z.string(),
  userId: nullableString,
  userName: z.string(),
  assetTypeId: z.number().nullable(),
  assetTypeName: nullableString,
  assetTypeSlug: nullableString,
  scopeDescription: z.string(),
  status: competenceStatusSchema,
  qualifiedAt: nullableString,
  expiresAt: nullableString,
  notes: nullableString,
  createdAt: z.string(),
});
export type CompetenceListItem = z.infer<typeof competenceListItemSchema>;

export const competencesListResponseSchema = z.object({
  data: z.array(competenceListItemSchema),
  pagination: paginationSchema,
});
export type CompetencesListResponse = z.infer<
  typeof competencesListResponseSchema
>;

export const competencesMatrixResponseSchema = z.object({
  technicians: z.array(
    z.object({ userId: z.string(), userName: z.string(), role: z.string() }),
  ),
  assetTypes: z.array(
    z.object({ id: z.number(), name: z.string(), slug: z.string() }),
  ),
  competences: z.array(
    z.object({
      id: z.number(),
      publicId: z.string(),
      userId: nullableString,
      assetTypeId: z.number().nullable(),
      status: competenceStatusSchema,
      expiresAt: nullableString,
    }),
  ),
});
export type CompetencesMatrixResponse = z.infer<
  typeof competencesMatrixResponseSchema
>;

export const competenceDetailSchema = competenceRowSchema
  .omit({ createdBy: true, deletedAt: true })
  .extend({
    userName: nullableString,
    userEmail: nullableString,
    assetTypeName: nullableString,
    assetTypeSlug: nullableString,
    requestedByName: nullableString,
    evaluatedByName: nullableString,
    approvedByName: nullableString,
    trainingRecords: z.array(trainingRecordRowSchema),
  });
export type CompetenceDetail = z.infer<typeof competenceDetailSchema>;

const competenceAuditEntrySchema = z.object({
  id: z.number(),
  action: z.string(),
  changes: z.unknown(),
  performedBy: z.string(),
  performedByName: z.string(),
  performedAt: z.string(),
  reason: nullableString,
});
export type CompetenceAuditLogEntry = z.infer<
  typeof competenceAuditEntrySchema
>;

const DESKTOP_LABEL = "Competências";

export const competenceEndpoints = {
  list: endpoint({
    method: "get",
    path: "/api/competences",
    query: ListPersonnelCompetenceQuerySchema,
    response: competencesListResponseSchema,
    failure: uiText("Falha ao carregar competências"),
    policy: "cloud-only",
    desktopLabel: DESKTOP_LABEL,
    permission: { competence: ["read"] },
  }),
  matrix: endpoint({
    method: "get",
    path: "/api/competences/matrix",
    response: competencesMatrixResponseSchema,
    failure: uiText("Falha ao carregar matriz"),
    policy: "cloud-only",
    desktopLabel: DESKTOP_LABEL,
    permission: { competence: ["read"] },
  }),
  get: endpoint({
    method: "get",
    path: "/api/competences/:id",
    params: z.object({ id: routeId }),
    response: competenceDetailSchema,
    failure: uiText("Falha ao carregar competência"),
    policy: "cloud-only",
    desktopLabel: DESKTOP_LABEL,
    permission: { competence: ["read"] },
  }),
  auditLog: endpoint({
    method: "get",
    path: "/api/competences/:id/audit-log",
    params: z.object({ id: routeId }),
    response: z.array(competenceAuditEntrySchema),
    failure: uiText("Falha ao carregar histórico"),
    policy: "cloud-only",
    desktopLabel: DESKTOP_LABEL,
    permission: { competence: ["read"] },
  }),
  create: endpoint({
    method: "post",
    path: "/api/competences",
    body: CreateCompetenceRequestSchema,
    response: competenceRowSchema,
    status: 201,
    failure: uiText("Erro ao criar solicitação"),
    policy: "cloud-only",
    desktopLabel: DESKTOP_LABEL,
    permission: { competence: ["create"] },
  }),
  startTraining: endpoint({
    method: "post",
    path: "/api/competences/:id/start-training",
    params: z.object({ id: routeId }),
    response: competenceRowSchema,
    failure: uiText("Erro na operação"),
    policy: "cloud-only",
    desktopLabel: DESKTOP_LABEL,
    permission: { competence: ["update"] },
  }),
  completeTraining: endpoint({
    method: "post",
    path: "/api/competences/:id/complete-training",
    params: z.object({ id: routeId }),
    response: competenceRowSchema,
    failure: uiText("Erro na operação"),
    policy: "cloud-only",
    desktopLabel: DESKTOP_LABEL,
    permission: { competence: ["update"] },
  }),
  suspend: endpoint({
    method: "post",
    path: "/api/competences/:id/suspend",
    params: z.object({ id: routeId }),
    response: competenceRowSchema,
    failure: uiText("Erro na operação"),
    policy: "cloud-only",
    desktopLabel: DESKTOP_LABEL,
    permission: { competence: ["update"] },
  }),
  evaluate: endpoint({
    method: "post",
    path: "/api/competences/:id/evaluate",
    params: z.object({ id: routeId }),
    body: EvaluateCompetenceSchema,
    response: competenceRowSchema,
    failure: uiText("Erro na avaliação"),
    policy: "cloud-only",
    desktopLabel: DESKTOP_LABEL,
    permission: { competence: ["evaluate"] },
  }),
  renew: endpoint({
    method: "post",
    path: "/api/competences/:id/renew",
    params: z.object({ id: routeId }),
    body: EvaluateCompetenceSchema,
    response: competenceRowSchema,
    failure: uiText("Erro na renovação"),
    policy: "cloud-only",
    desktopLabel: DESKTOP_LABEL,
    permission: { competence: ["update"] },
  }),
  cancel: endpoint({
    method: "post",
    path: "/api/competences/:id/cancel",
    params: z.object({ id: routeId }),
    body: CancelCompetenceSchema,
    response: competenceRowSchema,
    failure: uiText("Erro ao cancelar competência"),
    policy: "cloud-only",
    desktopLabel: DESKTOP_LABEL,
    permission: { competence: ["update"] },
  }),
  delete: endpoint({
    method: "delete",
    path: "/api/competences/:id",
    params: z.object({ id: routeId }),
    response: z.object({ message: z.string() }),
    failure: uiText("Erro ao excluir competência"),
    policy: "cloud-only",
    desktopLabel: DESKTOP_LABEL,
    permission: { competence: ["delete"] },
  }),
  assignTraining: endpoint({
    method: "post",
    path: "/api/competences/:id/assign-training",
    params: z.object({ id: routeId }),
    body: AssignTrainingSchema,
    response: competenceRowSchema,
    failure: uiText("Erro ao atribuir treinamento"),
    policy: "cloud-only",
    desktopLabel: DESKTOP_LABEL,
    permission: { competence: ["update"] },
  }),
} as const satisfies EndpointGroup;
