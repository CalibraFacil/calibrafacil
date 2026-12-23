import { uiText } from "@calibra-facil/shared/ui-text";
import { z } from "zod";
import {
  CreateMethodSchema,
  FromTemplateSchema,
  JobStatusSchema,
  LaboratoryMethodValidationSchema,
  ListMethodsQuerySchema,
  MethodTemplateLanguageSchema,
  MethodTemplatesQuerySchema,
  ReturnMethodToDraftSchema,
  UpdateMethodSchema,
} from "@calibra-facil/schemas";

import { nullableNumber, nullableString, paginationSchema } from "../common";
import { PRIVACY_DOCUMENT_LANGUAGES } from "./privacy";
import { endpoint, type EndpointGroup } from "./define";
import { METHOD_MONTE_CARLO_RUN_STATUSES } from "@calibra-facil/schemas/machines";

const methodSchema = z.object({
  id: z.number(),
  publicId: z.string(),
  name: z.string(),
  description: nullableString,
  version: z.number(),
  status: z.string(),
  assetTypeId: nullableNumber,
  assetTypeName: nullableString,
  assetTypeSlug: nullableString,
  dataFields: z.array(z.unknown()),
  variableBindings: z.array(z.unknown()),
  formulas: z.array(z.unknown()),
  measurementModels: z.array(z.unknown()),
  coverage: z.unknown().optional(),
  validations: z.array(z.unknown()),
  certificateContent: z.unknown().optional(),
  methodFingerprint: nullableString.optional(),
  methodEngine: z.unknown(),
  methodCompiledAt: nullableString.optional(),
  createdAt: z.string(),
  publishedAt: nullableString,
  parentId: nullableNumber,
});

export const methodsListResponseSchema = z.object({
  data: z.array(methodSchema),
  pagination: paginationSchema,
});
export type MethodsListResponse = z.infer<typeof methodsListResponseSchema>;

export const methodDetailSchema = methodSchema.extend({
  uncertaintyParams: z.array(z.unknown()),
  compiledMethod: z.unknown(),
  publicationEvidence: z.unknown(),
  monteCarloValidation: z.unknown().optional(),
  technicalReviewedBy: nullableString.optional(),
  approvedBy: nullableString.optional(),
  createdByName: nullableString.optional(),
  technicalReviewedByName: nullableString.optional(),
  approvedByName: nullableString.optional(),
  archivedAt: nullableString.optional(),
});
export type MethodDetail = z.infer<typeof methodDetailSchema>;

const monteCarloRunSchema = z.object({
  id: z.number(),
  status: z.enum(METHOD_MONTE_CARLO_RUN_STATUSES),
  slots: z.number().nullable(),
  slotsDone: z.number(),
  maximumSeconds: z.number().nullable(),
  verdict: z.string().nullable(),
  failure: z.string().nullable(),
  requestedAt: z.string(),
  startedAt: z.string().nullable(),
  deadlineAt: z.string().nullable(),
  finishedAt: z.string().nullable(),
});
export type MethodMonteCarloRun = z.infer<typeof monteCarloRunSchema>;

const storedMethodSchema = z.object({
  id: z.number(),
  publicId: z.string(),
  name: z.string(),
  description: nullableString,
  version: z.number(),
  status: z.string(),
  assetTypeId: nullableNumber,
  dataFields: z.array(z.unknown()),
  variableBindings: z.array(z.unknown()),
  formulas: z.array(z.unknown()),
  measurementModels: z.array(z.unknown()),
  coverage: z.unknown().optional(),
  pooledRepeatabilities: z.array(z.unknown()),
  curveFits: z.array(z.unknown()),
  validations: z.array(z.unknown()),
  uncertaintyParams: z.array(z.unknown()),
  certificateContent: z.unknown().optional(),
  compiledMethod: z.unknown().optional(),
  methodFingerprint: nullableString.optional(),
  methodEngine: z.unknown().optional(),
  methodCompiledAt: nullableString.optional(),
  publicationEvidence: z.unknown().optional(),
  monteCarloValidation: z.unknown().optional(),
  createdAt: z.string(),
  publishedAt: nullableString,
  parentId: nullableNumber,
  archivedAt: nullableString.optional(),
});
export type StoredMethod = z.infer<typeof storedMethodSchema>;

const methodAuditEntrySchema = z.object({
  id: z.number(),
  action: z.string(),
  changes: z.unknown(),
  performedAt: z.string(),
  performedByName: nullableString,
  reason: nullableString,
});
export type MethodAuditLogEntry = z.infer<typeof methodAuditEntrySchema>;

const builderResponseSchema = z.object({
  ok: z.boolean(),
  diagnostics: z.array(z.unknown()),
  fingerprint: nullableString,
  normalForms: z.array(z.unknown()).optional(),
  previewResults: z.array(z.unknown()).optional(),
  results: z.record(z.string(), z.unknown()).optional(),
  compiledMethod: z.unknown().optional(),
});
export type MethodBuilderResponse = z.infer<typeof builderResponseSchema>;

const methodGovernanceSchema = z.object({
  summary: z.string(),
  measurand: z.string(),
  model: z.enum(["formulas", "gum_measurement_model"]),
  sources: z.array(
    z.object({
      title: z.string(),
      edition: z.string(),
      section: z.string().optional(),
      url: z.string().optional(),
    }),
  ),
  conformanceNotes: z.array(z.object({ ref: z.string(), note: z.string() })),
  verificarItems: z.array(
    z.object({
      ref: z.string().optional(),
      item: z.string(),
      severity: z.enum(["info", "action", "platform"]),
      fieldKeys: z.array(z.string()).optional(),
    }),
  ),
  omittedComponents: z.array(
    z.object({
      ref: z.string(),
      component: z.string(),
      appliesWhen: z.string().optional(),
    }),
  ),
  workedExample: z
    .object({
      scenarioKey: z.string(),
      provenance: z.enum(["cited_guide_table", "independent_reference"]),
      source: z.string(),
      expected: z.record(z.string(), z.string()),
    })
    .optional(),
  reviewStatus: z.literal("draft_pending_revalidation"),
});
export type MethodGovernance = z.infer<typeof methodGovernanceSchema>;

const methodTemplateEntrySchema = z.object({
  templateKey: z.string(),
  templateVersion: z.number(),
  language: MethodTemplateLanguageSchema,
  discipline: z.string(),
  defaultName: z.string(),
  assetTypeSlug: z.string().optional(),
  description: z.string(),
  model: z.enum(["formulas", "gum_measurement_model"]),
  counts: z.object({
    dataFields: z.number(),
    formulas: z.number(),
    validations: z.number(),
    uncertaintyParams: z.number(),
    verificar: z.number(),
    omitted: z.number(),
  }),
  governance: methodGovernanceSchema,
  spec: z.object({
    dataFields: z.array(z.unknown()),
    formulas: z.array(z.unknown()),
    measurementModels: z.array(z.unknown()),
    coverage: z.unknown().optional(),
    validations: z.array(z.unknown()),
    uncertaintyParams: z.array(z.unknown()),
    certificateContent: z.unknown(),
  }),
  previewScenarios: z.array(z.unknown()),
});
export type MethodTemplateCatalogEntry = z.infer<
  typeof methodTemplateEntrySchema
>;

const BuilderRequestSchema = z.looseObject({
  draft: z.unknown().optional(),
  sampleData: z.record(z.string(), z.unknown()).optional(),
});
const WorkflowRequestSchema = z.looseObject({
  sampleData: z.record(z.string(), z.unknown()).optional(),
  reasonForChange: z.string().optional(),
  confirmsMonteCarloFinding: z.boolean().optional(),
});

export const methodEndpoints = {
  list: endpoint({
    method: "get",
    path: "/api/methods",
    query: ListMethodsQuerySchema,
    response: methodsListResponseSchema,
    failure: uiText("Falha ao carregar métodos"),
    policy: "local-first-read-through-sync",
    permission: { template: ["read"] },
  }),
  get: endpoint({
    method: "get",
    path: "/api/methods/:id",
    response: methodDetailSchema,
    failure: uiText("Falha ao carregar método"),
    policy: "local-first-read-through-sync",
    permission: { template: ["read"] },
  }),
  validationRecord: endpoint({
    method: "get",
    path: "/api/methods/:id/validation-record",
    query: z.object({ language: z.enum(PRIVACY_DOCUMENT_LANGUAGES) }),
    response: z.object({
      fileName: z.string(),
      language: z.enum(PRIVACY_DOCUMENT_LANGUAGES),
      html: z.string(),
    }),
    failure: uiText("Falha ao gerar o registro de validação"),
    policy: "cloud-only",
    permission: { template: ["read"] },
  }),
  recordLaboratoryValidation: endpoint({
    method: "post",
    path: "/api/methods/:id/laboratory-validation",
    body: LaboratoryMethodValidationSchema,
    response: z.object({ recordedAt: z.string() }),
    failure: uiText("Falha ao registrar a validação do laboratório"),
    policy: "cloud-only",
    permission: { template: ["publish"] },
  }),
  audit: endpoint({
    method: "get",
    path: "/api/methods/:id/audit",
    response: z.object({ data: z.array(methodAuditEntrySchema) }),
    failure: uiText("Falha ao carregar histórico"),
    policy: "cloud-only",
    permission: { template: ["read"] },
  }),
  create: endpoint({
    method: "post",
    path: "/api/methods",
    body: CreateMethodSchema,
    response: storedMethodSchema,
    status: 201,
    failure: uiText("Erro ao criar método"),
    policy: "cloud-only",
    permission: { template: ["create"] },
  }),
  update: endpoint({
    method: "put",
    path: "/api/methods/:id",
    body: UpdateMethodSchema,
    response: storedMethodSchema,
    failure: uiText("Erro ao atualizar método"),
    policy: "cloud-only",
    permission: { template: ["update"] },
  }),
  archive: endpoint({
    method: "post",
    path: "/api/methods/:id/archive",
    response: storedMethodSchema,
    failure: uiText("Erro ao arquivar método"),
    policy: "cloud-only",
    permission: { template: ["update"] },
  }),
  createNewVersion: endpoint({
    method: "post",
    path: "/api/methods/:id/new-version",
    response: storedMethodSchema,
    status: 201,
    failure: uiText("Erro ao criar nova versão"),
    policy: "cloud-only",
    permission: { template: ["create"] },
  }),
  technicalReview: endpoint({
    method: "post",
    path: "/api/methods/:id/technical-review",
    response: storedMethodSchema,
    failure: uiText("Erro ao revisar tecnicamente"),
    policy: "cloud-only",
    permission: { template: ["publish"] },
  }),
  qualityApprove: endpoint({
    method: "post",
    path: "/api/methods/:id/quality-approve",
    body: WorkflowRequestSchema,
    response: storedMethodSchema,
    failure: uiText("Erro ao aprovar qualidade"),
    policy: "cloud-only",
    permission: { template: ["publish"] },
  }),
  returnToDraft: endpoint({
    method: "post",
    path: "/api/methods/:id/return-to-draft",
    body: ReturnMethodToDraftSchema,
    response: storedMethodSchema,
    failure: uiText("Erro ao retornar para rascunho"),
    policy: "cloud-only",
    permission: { template: ["update"] },
  }),
  compileDraft: endpoint({
    method: "post",
    path: "/api/methods/compile",
    body: BuilderRequestSchema,
    response: builderResponseSchema,
    failure: uiText("Erro ao compilar rascunho do método"),
    policy: "cloud-only",
    permission: { template: ["read"] },
  }),
  previewDraft: endpoint({
    method: "post",
    path: "/api/methods/preview",
    body: BuilderRequestSchema,
    response: builderResponseSchema,
    failure: uiText("Erro ao executar preview do método"),
    policy: "cloud-only",
    permission: { template: ["read"] },
  }),
  publishDraft: endpoint({
    method: "post",
    path: "/api/methods/:id/publish",
    body: WorkflowRequestSchema,
    response: storedMethodSchema,
    failure: uiText("Erro ao publicar método"),
    policy: "cloud-only",
    permission: { template: ["publish"] },
  }),
  validateMonteCarlo: endpoint({
    method: "post",
    path: "/api/methods/:id/monte-carlo-validation",
    body: WorkflowRequestSchema,
    response: monteCarloRunSchema,
    failure: uiText("Erro ao validar o método por Monte Carlo"),
    policy: "cloud-only",
    permission: { template: ["update"] },
  }),
  monteCarloRun: endpoint({
    method: "get",
    path: "/api/methods/:id/monte-carlo-run",
    response: monteCarloRunSchema.nullable(),
    failure: uiText("Erro ao ler a validação por Monte Carlo"),
    policy: "cloud-only",
    permission: { template: ["read"] },
  }),
  unexaminedDoubtCalibrations: endpoint({
    method: "get",
    path: "/api/methods/:id/unexamined-doubt-calibrations",
    response: z.array(
      z.object({
        publicId: z.string(),
        code: z.string(),
        status: JobStatusSchema,
        doubts: z.array(z.string()),
      }),
    ),
    failure: uiText(
      "Erro ao ler as calibrações com dúvidas que a validação não examinou",
    ),
    policy: "cloud-only",
    permission: { template: ["read"] },
  }),
  cancelMonteCarlo: endpoint({
    method: "post",
    path: "/api/methods/:id/monte-carlo-run/cancel",
    response: monteCarloRunSchema,
    failure: uiText("Erro ao cancelar a validação por Monte Carlo"),
    policy: "cloud-only",
    permission: { template: ["update"] },
  }),
  requestApproval: endpoint({
    method: "post",
    path: "/api/methods/:id/request-approval",
    body: WorkflowRequestSchema,
    response: storedMethodSchema,
    failure: uiText("Erro ao solicitar aprovação"),
    policy: "cloud-only",
    permission: { template: ["update"] },
  }),
  listMethodTemplates: endpoint({
    method: "get",
    path: "/api/methods/templates",
    query: MethodTemplatesQuerySchema,
    response: z.array(methodTemplateEntrySchema),
    failure: uiText("Falha ao carregar o catálogo de modelos"),
    policy: "cloud-only",
    permission: { template: ["read"] },
  }),
  fromTemplate: endpoint({
    method: "post",
    path: "/api/methods/from-template",
    body: FromTemplateSchema,
    response: storedMethodSchema,
    status: 201,
    failure: uiText("Erro ao criar método a partir do modelo"),
    policy: "cloud-only",
    permission: { template: ["create"] },
  }),
} as const satisfies EndpointGroup;
