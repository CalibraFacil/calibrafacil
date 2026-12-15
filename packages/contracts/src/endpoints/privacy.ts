import { uiText } from "@calibra-facil/shared/ui-text";
import { z } from "zod";
import {
  DATA_SUBJECT_KINDS,
  DATA_SUBJECT_REQUEST_KINDS,
  DATA_SUBJECT_REQUEST_STATUSES,
  LEGAL_HOLD_STATUSES,
  LEGAL_HOLD_SUBJECT_KINDS,
  MARKETING_BASES,
  MARKETING_CONSENT_BASES,
  MARKETING_CONSENT_SOURCES,
  MARKETING_CONSENT_STATUSES,
  PRIVACY_REGIMES,
  RETENTION_KEPT_REASONS,
  RETENTION_RECORD_CLASSES,
  RETENTION_SWEEP_ACTIONS,
} from "@calibra-facil/shared/country/privacy-vocabulary";
import {
  CustomerContactInputSchema,
  DataSubjectRequestInputSchema,
  DataSubjectRequestRejectInputSchema,
  LegalHoldInputSchema,
  LegalHoldReleaseInputSchema,
  MarketingConsentInputSchema,
  PrivacyNoticeInputSchema,
  PrivacyOfficerInputSchema,
  RetentionPolicyInputSchema,
  RetentionRecordClassSchema,
} from "@calibra-facil/schemas";

import { nullableString } from "../common";
import { endpoint, routeId, type EndpointGroup } from "./define";

export const PRIVACY_DOCUMENT_KINDS = ["dpa", "subprocessors"] as const;
export type PrivacyDocumentKind = (typeof PRIVACY_DOCUMENT_KINDS)[number];

export const PRIVACY_DOCUMENT_LANGUAGES = [
  "pt-BR",
  "en",
  "fr-CA",
  "es",
  "de",
  "fr-FR",
  "it",
  "nl",
  "pl",
  "pt-PT",
] as const;
export type PrivacyDocumentLanguage =
  (typeof PRIVACY_DOCUMENT_LANGUAGES)[number];

export const privacyOfficerSchema = z.object({
  name: nullableString,
  title: nullableString,
  email: nullableString,
  phone: nullableString,
});
export type PrivacyOfficer = z.infer<typeof privacyOfficerSchema>;

export const retentionClassSettingSchema = z.object({
  recordClass: z.enum(RETENTION_RECORD_CLASSES),
  regulated: z.boolean(),
  sweepAction: z.enum(RETENTION_SWEEP_ACTIONS),
  clock: z.enum(["record_date", "end_of_year", "last_activity"]),
  defaultYears: z.number(),
  basis: z.enum([
    "legal_minimum",
    "accreditation",
    "lab_policy",
    "storage_limitation",
  ]),
  confidence: z.enum(["high", "medium", "low"]),
  minimum: z
    .object({ years: z.number(), kind: z.enum(["legal", "product"]) })
    .nullable(),
  overrideYears: z.number().nullable(),
  effectiveYears: z.number(),
  sweepEnabled: z.boolean(),
});
export type RetentionClassSetting = z.infer<typeof retentionClassSettingSchema>;

export const retentionSweepClassSummarySchema = z.object({
  recordClass: z.enum(RETENTION_RECORD_CLASSES),
  years: z.number(),
  dueBefore: z.string(),
  due: z.number(),
  held: z.number(),
  anonymised: z.number(),
  deleted: z.number(),
  action: z.enum(RETENTION_SWEEP_ACTIONS),
  applied: z.boolean(),
});
export type RetentionSweepClassSummary = z.infer<
  typeof retentionSweepClassSummarySchema
>;

export const retentionSweepRunSchema = z.object({
  mode: z.enum(["report", "apply"]),
  startedAt: z.string(),
  finishedAt: z.string(),
  classes: z.array(retentionSweepClassSummarySchema),
});
export type RetentionSweepRun = z.infer<typeof retentionSweepRunSchema>;

export const privacySettingsSchema = z.object({
  country: nullableString,
  subdivision: nullableString,
  regime: z.enum(PRIVACY_REGIMES),
  authority: z.string(),
  marketingBasis: z.enum(MARKETING_BASES),
  impliedConsentMonths: z
    .object({ purchase: z.number(), inquiry: z.number() })
    .nullable(),
  privacyOfficerRequired: z.boolean(),
  privacyOfficerPublished: z.boolean(),
  privacyNoticeRequired: z.boolean(),
  requestResponseDays: z.number(),
  officer: privacyOfficerSchema,
  notice: z.object({ text: nullableString, updatedAt: nullableString }),
  retention: z.array(retentionClassSettingSchema),
  lastSweep: retentionSweepRunSchema.nullable(),
  documentLanguages: z.array(z.enum(PRIVACY_DOCUMENT_LANGUAGES)),
});
export type PrivacySettings = z.infer<typeof privacySettingsSchema>;

export const subprocessorSchema = z.object({
  key: z.string(),
  service: z.string(),
  purpose: z.enum(["object_storage", "email", "pdf_rendering", "erp"]),
  provider: z.string(),
  host: nullableString,
  selfHosted: z.boolean(),
});
export type Subprocessor = z.infer<typeof subprocessorSchema>;

export const privacyDocumentSchema = z.object({
  fileName: z.string(),
  language: z.enum(PRIVACY_DOCUMENT_LANGUAGES),
  html: z.string(),
});
export type PrivacyDocument = z.infer<typeof privacyDocumentSchema>;

export const legalHoldSchema = z.object({
  id: z.number(),
  subjectKind: z.enum(LEGAL_HOLD_SUBJECT_KINDS),
  subjectId: z.string(),
  subjectLabel: nullableString,
  reason: z.string(),
  status: z.enum(LEGAL_HOLD_STATUSES),
  placedAt: z.string(),
  placedBy: nullableString,
  releasedAt: nullableString,
  releasedBy: nullableString,
  releaseReason: nullableString,
});
export type LegalHold = z.infer<typeof legalHoldSchema>;

export const dataSubjectSchema = z.object({
  subjectKind: z.enum(DATA_SUBJECT_KINDS),
  subjectId: z.string(),
  name: nullableString,
  email: nullableString,
  customerName: nullableString,
  anonymised: z.boolean(),
});
export type DataSubject = z.infer<typeof dataSubjectSchema>;

export const dataSubjectRecordCountSchema = z.object({
  record: z.string(),
  count: z.number(),
});

export const dataSubjectKeptSchema = z.object({
  record: z.string(),
  count: z.number(),
  reason: z.enum(RETENTION_KEPT_REASONS),
});
export type DataSubjectKept = z.infer<typeof dataSubjectKeptSchema>;

export const dataSubjectPlanSchema = z.object({
  erase: z.array(dataSubjectRecordCountSchema),
  keep: z.array(dataSubjectKeptSchema),
  holds: z.array(legalHoldSchema),
});
export type DataSubjectPlan = z.infer<typeof dataSubjectPlanSchema>;

export const dataSubjectRequestSchema = z.object({
  id: z.string(),
  kind: z.enum(DATA_SUBJECT_REQUEST_KINDS),
  subject: dataSubjectSchema,
  channel: nullableString,
  notes: nullableString,
  status: z.enum(DATA_SUBJECT_REQUEST_STATUSES),
  receivedAt: z.string(),
  dueAt: z.string(),
  completedAt: nullableString,
  rejectedAt: nullableString,
  rejectionReason: nullableString,
  outcome: z
    .object({
      erased: z.array(dataSubjectRecordCountSchema),
      kept: z.array(dataSubjectKeptSchema),
      exported: z.array(dataSubjectRecordCountSchema).optional(),
    })
    .nullable(),
});
export type DataSubjectRequest = z.infer<typeof dataSubjectRequestSchema>;

export const dataSubjectRequestDetailSchema = dataSubjectRequestSchema.extend({
  plan: dataSubjectPlanSchema,
});
export type DataSubjectRequestDetail = z.infer<
  typeof dataSubjectRequestDetailSchema
>;

export const dataSubjectExportSchema = z.object({
  fileName: z.string(),
  json: z.record(z.string(), z.unknown()),
  html: z.string(),
});
export type DataSubjectExport = z.infer<typeof dataSubjectExportSchema>;

const PRIVACY_LABEL = "Privacidade e retenção";

export const privacyEndpoints = {
  settings: endpoint({
    method: "get",
    path: "/api/privacy/settings",
    response: privacySettingsSchema,
    failure: uiText("Falha ao carregar as configurações de privacidade"),
    policy: "cloud-only",
    desktopLabel: PRIVACY_LABEL,
    permission: { settings: ["read"] },
  }),
  updateOfficer: endpoint({
    method: "put",
    path: "/api/privacy/officer",
    body: PrivacyOfficerInputSchema,
    response: privacyOfficerSchema,
    failure: uiText("Falha ao salvar o responsável pela privacidade"),
    policy: "cloud-only",
    desktopLabel: PRIVACY_LABEL,
    permission: { settings: ["update"] },
  }),
  updateNotice: endpoint({
    method: "put",
    path: "/api/privacy/notice",
    body: PrivacyNoticeInputSchema,
    response: z.object({ text: nullableString, updatedAt: nullableString }),
    failure: uiText("Falha ao salvar o aviso de privacidade"),
    policy: "cloud-only",
    desktopLabel: PRIVACY_LABEL,
    permission: { settings: ["update"] },
  }),
  noticeTemplate: endpoint({
    method: "get",
    path: "/api/privacy/notice-template",
    query: z.object({ language: z.enum(PRIVACY_DOCUMENT_LANGUAGES) }),
    response: z.object({ text: z.string() }),
    failure: uiText("Falha ao carregar o modelo do aviso"),
    policy: "cloud-only",
    desktopLabel: PRIVACY_LABEL,
    permission: { settings: ["read"] },
  }),
  updateRetention: endpoint({
    method: "put",
    path: "/api/privacy/retention/:recordClass",
    params: z.object({ recordClass: RetentionRecordClassSchema }),
    body: RetentionPolicyInputSchema,
    response: retentionClassSettingSchema,
    failure: uiText("Falha ao salvar a retenção"),
    policy: "cloud-only",
    desktopLabel: PRIVACY_LABEL,
    permission: { settings: ["update"] },
  }),
  runRetentionReport: endpoint({
    method: "post",
    path: "/api/privacy/retention/report",
    response: retentionSweepRunSchema,
    failure: uiText("Falha ao gerar o relatório de retenção"),
    policy: "cloud-only",
    desktopLabel: PRIVACY_LABEL,
    permission: { settings: ["update"] },
  }),
  subprocessors: endpoint({
    method: "get",
    path: "/api/privacy/subprocessors",
    response: z.object({ subprocessors: z.array(subprocessorSchema) }),
    failure: uiText("Falha ao carregar os suboperadores"),
    policy: "cloud-only",
    desktopLabel: PRIVACY_LABEL,
    permission: { settings: ["read"] },
  }),
  document: endpoint({
    method: "get",
    path: "/api/privacy/documents/:document",
    params: z.object({ document: z.enum(PRIVACY_DOCUMENT_KINDS) }),
    query: z.object({ language: z.enum(PRIVACY_DOCUMENT_LANGUAGES) }),
    response: privacyDocumentSchema,
    failure: uiText("Falha ao gerar o documento"),
    policy: "cloud-only",
    desktopLabel: PRIVACY_LABEL,
    permission: { settings: ["read"] },
  }),
  legalHolds: endpoint({
    method: "get",
    path: "/api/privacy/legal-holds",
    query: z.object({
      subjectKind: z.enum(LEGAL_HOLD_SUBJECT_KINDS).optional(),
      subjectId: z.string().min(1).max(120).optional(),
      status: z.enum(LEGAL_HOLD_STATUSES).optional(),
    }),
    response: z.object({ holds: z.array(legalHoldSchema) }),
    failure: uiText("Falha ao carregar as retenções legais"),
    policy: "cloud-only",
    desktopLabel: PRIVACY_LABEL,
    permission: { settings: ["read"] },
  }),
  placeLegalHold: endpoint({
    method: "post",
    path: "/api/privacy/legal-holds",
    body: LegalHoldInputSchema,
    response: legalHoldSchema,
    status: 201,
    failure: uiText("Falha ao registrar a retenção legal"),
    policy: "cloud-only",
    desktopLabel: PRIVACY_LABEL,
    permission: { settings: ["update"] },
  }),
  releaseLegalHold: endpoint({
    method: "post",
    path: "/api/privacy/legal-holds/:id/release",
    params: z.object({ id: routeId }),
    body: LegalHoldReleaseInputSchema,
    response: legalHoldSchema,
    failure: uiText("Falha ao liberar a retenção legal"),
    policy: "cloud-only",
    desktopLabel: PRIVACY_LABEL,
    permission: { settings: ["update"] },
  }),
  subjects: endpoint({
    method: "get",
    path: "/api/privacy/subjects",
    query: z.object({ q: z.string().trim().min(2).max(200) }),
    response: z.object({ subjects: z.array(dataSubjectSchema) }),
    failure: uiText("Falha ao buscar titulares"),
    policy: "cloud-only",
    desktopLabel: PRIVACY_LABEL,
    permission: { settings: ["read"] },
  }),
  requests: endpoint({
    method: "get",
    path: "/api/privacy/requests",
    response: z.object({ requests: z.array(dataSubjectRequestSchema) }),
    failure: uiText("Falha ao carregar os pedidos de titulares"),
    policy: "cloud-only",
    desktopLabel: PRIVACY_LABEL,
    permission: { settings: ["read"] },
  }),
  createRequest: endpoint({
    method: "post",
    path: "/api/privacy/requests",
    body: DataSubjectRequestInputSchema,
    response: dataSubjectRequestDetailSchema,
    status: 201,
    failure: uiText("Falha ao registrar o pedido"),
    policy: "cloud-only",
    desktopLabel: PRIVACY_LABEL,
    permission: { settings: ["update"] },
  }),
  request: endpoint({
    method: "get",
    path: "/api/privacy/requests/:id",
    params: z.object({ id: z.string().uuid() }),
    response: dataSubjectRequestDetailSchema,
    failure: uiText("Falha ao carregar o pedido"),
    policy: "cloud-only",
    desktopLabel: PRIVACY_LABEL,
    permission: { settings: ["read"] },
  }),
  completeRequest: endpoint({
    method: "post",
    path: "/api/privacy/requests/:id/complete",
    params: z.object({ id: z.string().uuid() }),
    response: dataSubjectRequestDetailSchema,
    failure: uiText("Falha ao concluir o pedido"),
    policy: "cloud-only",
    desktopLabel: PRIVACY_LABEL,
    permission: { settings: ["update"] },
  }),
  rejectRequest: endpoint({
    method: "post",
    path: "/api/privacy/requests/:id/reject",
    params: z.object({ id: z.string().uuid() }),
    body: DataSubjectRequestRejectInputSchema,
    response: dataSubjectRequestDetailSchema,
    failure: uiText("Falha ao recusar o pedido"),
    policy: "cloud-only",
    desktopLabel: PRIVACY_LABEL,
    permission: { settings: ["update"] },
  }),
  requestExport: endpoint({
    method: "get",
    path: "/api/privacy/requests/:id/export",
    params: z.object({ id: z.string().uuid() }),
    response: dataSubjectExportSchema,
    failure: uiText("Falha ao exportar os dados"),
    policy: "cloud-only",
    desktopLabel: PRIVACY_LABEL,
    permission: { settings: ["update"] },
  }),
} as const satisfies EndpointGroup;

export const customerContactSchema = z.object({
  id: z.number(),
  publicId: z.string(),
  name: nullableString,
  email: nullableString,
  phone: nullableString,
  jobTitle: nullableString,
  isPrimary: z.boolean(),
  marketingStatus: z.enum(MARKETING_CONSENT_STATUSES).nullable(),
  marketingBasis: z.enum(MARKETING_CONSENT_BASES).nullable(),
  marketingRecordedAt: nullableString,
  marketingAllowed: z.boolean(),
  marketingReason: z.string(),
  anonymisedAt: nullableString,
  onLegalHold: z.boolean(),
  updatedAt: z.string(),
});
export type CustomerContact = z.infer<typeof customerContactSchema>;

export const customerContactConsentSchema = z.object({
  id: z.number(),
  status: z.enum(MARKETING_CONSENT_STATUSES),
  basis: z.enum(MARKETING_CONSENT_BASES).nullable(),
  source: z.enum(MARKETING_CONSENT_SOURCES),
  sourceDetail: nullableString,
  recordedAt: z.string(),
  recordedBy: nullableString,
});
export type CustomerContactConsent = z.infer<
  typeof customerContactConsentSchema
>;

const CONTACTS_LABEL = "Contatos do cliente";
const customerParams = z.object({ id: z.string().min(1) });
const contactParams = z.object({
  id: z.string().min(1),
  contactId: routeId,
});

export const customerContactEndpoints = {
  list: endpoint({
    method: "get",
    path: "/api/customers/:id/contacts",
    params: customerParams,
    response: z.object({ contacts: z.array(customerContactSchema) }),
    failure: uiText("Falha ao carregar os contatos"),
    policy: "cloud-only",
    desktopLabel: CONTACTS_LABEL,
    permission: { client: ["read"] },
  }),
  create: endpoint({
    method: "post",
    path: "/api/customers/:id/contacts",
    params: customerParams,
    body: CustomerContactInputSchema,
    response: customerContactSchema,
    status: 201,
    failure: uiText("Falha ao salvar o contato"),
    policy: "cloud-only",
    desktopLabel: CONTACTS_LABEL,
    permission: { client: ["update"] },
  }),
  update: endpoint({
    method: "put",
    path: "/api/customers/:id/contacts/:contactId",
    params: contactParams,
    body: CustomerContactInputSchema,
    response: customerContactSchema,
    failure: uiText("Falha ao salvar o contato"),
    policy: "cloud-only",
    desktopLabel: CONTACTS_LABEL,
    permission: { client: ["update"] },
  }),
  delete: endpoint({
    method: "delete",
    path: "/api/customers/:id/contacts/:contactId",
    params: contactParams,
    response: z.object({ deleted: z.literal(true) }),
    failure: uiText("Falha ao remover o contato"),
    policy: "cloud-only",
    desktopLabel: CONTACTS_LABEL,
    permission: { client: ["update"] },
  }),
  consentHistory: endpoint({
    method: "get",
    path: "/api/customers/:id/contacts/:contactId/marketing-consent",
    params: contactParams,
    response: z.object({ events: z.array(customerContactConsentSchema) }),
    failure: uiText("Falha ao carregar o histórico de consentimento"),
    policy: "cloud-only",
    desktopLabel: CONTACTS_LABEL,
    permission: { client: ["read"] },
  }),
  recordConsent: endpoint({
    method: "post",
    path: "/api/customers/:id/contacts/:contactId/marketing-consent",
    params: contactParams,
    body: MarketingConsentInputSchema,
    response: customerContactSchema,
    status: 201,
    failure: uiText("Falha ao registrar o consentimento"),
    policy: "cloud-only",
    desktopLabel: CONTACTS_LABEL,
    permission: { client: ["update"] },
  }),
} as const satisfies EndpointGroup;
