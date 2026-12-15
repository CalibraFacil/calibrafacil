import { uiText } from "@calibra-facil/shared/ui-text";
import { z } from "zod";
import {
  AuditLogQuerySchema,
  CreateCustomerSchema,
  CreatePortalInvitationSchema,
  ListCustomersQuerySchema,
  UpdateComplianceSchema,
  UpdateCustomerSchema,
  QualificationStatusSchema,
  AssetOotImpactDecisionSchema,
  AddressSchema,
  CertificateLanguageSchema,
  PartyIdentifierSchema,
} from "@calibra-facil/schemas";
import { ASSET_OOT_EVENT_STATUSES } from "@calibra-facil/schemas/machines";
import {
  CUSTOMER_TAX_TREATMENTS,
  PARTY_KINDS,
} from "@calibra-facil/shared/tax";

import { nullableNumber, nullableString, paginationSchema } from "../common";
import { endpoint, type EndpointGroup } from "./define";

const customerComplianceSchema = z.object({
  qualificationStatus: QualificationStatusSchema.optional(),
  qualificationDate: z.string().optional(),
  qualificationExpiresAt: z.string().optional(),
  contractAgreementId: z.number().optional(),
  contractNumber: z.string().optional(),
  contractSignedAt: z.string().optional(),
  contractExpiresAt: z.string().optional(),
  qualityRequirementsAcknowledged: z.boolean().optional(),
  qualityRequirementsAcknowledgedAt: z.string().optional(),
  notes: z.string().optional(),
});

const customerSchema = z.object({
  id: z.number(),
  publicId: z.string(),
  name: z.string(),
  tradeName: nullableString.optional(),
  taxId: nullableString,
  country: nullableString.optional(),
  identifiers: z.array(PartyIdentifierSchema).optional(),
  email: nullableString,
  phone: nullableString,
  address: AddressSchema.nullable(),
  authOrganizationId: nullableString,
  hasPortalAccess: z.boolean().optional(),
  groupId: nullableNumber.optional(),
  groupName: nullableString.optional(),
  certificateLanguage: CertificateLanguageSchema.nullable().optional(),
  partyKind: z.enum(PARTY_KINDS).nullable().optional(),
  taxTreatment: z.enum(CUSTOMER_TAX_TREATMENTS).optional(),
  taxExemptionReason: nullableString.optional(),
  buyerReference: nullableString.optional(),
  einvoiceEndpoint: nullableString.optional(),
  compliance: customerComplianceSchema.nullable(),
  createdAt: z.string(),
  updatedAt: z.string(),
});
export type CustomerRecord = z.infer<typeof customerSchema>;

export const customersListResponseSchema = z.object({
  data: z.array(customerSchema),
  pagination: paginationSchema,
});
export type CustomersListResponse = z.infer<typeof customersListResponseSchema>;

const activeCommercialAgreementSchema = z.object({
  id: z.number(),
  publicId: z.string(),
  agreementCode: nullableString,
  title: z.string(),
  effectiveFrom: z.string(),
  effectiveTo: nullableString,
  currency: z.string(),
  defaultPaymentTermDays: z.number(),
});

export const customerDetailSchema = customerSchema.extend({
  financialSummary: z.object({
    openDocumentsCount: z.number(),
    overdueDocumentsCount: z.number(),
    openBalanceCents: z.number(),
    overdueBalanceCents: z.number(),
    overdueBalanceFlag: z.boolean(),
  }),
  activeCommercialAgreement: activeCommercialAgreementSchema
    .nullable()
    .optional(),
  group: z.object({ id: z.number(), name: z.string() }).nullable().optional(),
});
export type CustomerDetail = z.infer<typeof customerDetailSchema>;

export const customerTaxExemptionSchema = z.object({
  id: z.number(),
  customerId: z.number(),
  jurisdiction: z.string(),
  certificateNumber: z.string(),
  reason: nullableString,
  validFrom: nullableString,
  validUntil: nullableString,
  fileName: nullableString,
  fileSizeBytes: nullableNumber,
  createdAt: z.string(),
});
export type CustomerTaxExemption = z.infer<typeof customerTaxExemptionSchema>;

export const CustomerTaxExemptionInputSchema = z.object({
  jurisdiction: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z]{2}(-[A-Z0-9]{1,3})?$/),
  certificateNumber: z.string().trim().min(1).max(80),
  reason: z.string().trim().max(300).nullable().optional(),
  validFrom: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .nullable()
    .optional(),
  validUntil: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .nullable()
    .optional(),
});

const customerCreatedSchema = customerSchema.extend({
  invitationId: nullableString,
});

export const portalMemberSchema = z.object({
  id: z.string(),
  userId: z.string(),
  role: z.string(),
  createdAt: z.string(),
  userName: z.string(),
  userEmail: z.string(),
  userImage: nullableString,
});
export type CustomerPortalMember = z.infer<typeof portalMemberSchema>;

export const portalInvitationSchema = z.object({
  id: z.string(),
  email: z.string(),
  role: nullableString,
  status: z.string(),
  expiresAt: z.string(),
  createdAt: z.string(),
  inviterName: z.string(),
  inviterEmail: z.string(),
});
export type CustomerPortalInvitation = z.infer<typeof portalInvitationSchema>;

const customerAuditEntrySchema = z.object({
  id: z.number(),
  action: z.string(),
  changes: z.unknown(),
  performedAt: z.string(),
  reason: nullableString,
  performedByName: z.string(),
  performedByEmail: z.string(),
});
export type CustomerAuditLogEntry = z.infer<typeof customerAuditEntrySchema>;

const customerOotEventSchema = z.object({
  id: z.number(),
  status: z.enum(ASSET_OOT_EVENT_STATUSES),
  detectedAt: z.string(),
  assetId: z.number(),
  assetPublicId: z.string(),
  assetTag: z.string(),
  assetName: z.string(),
  jobId: z.number(),
  jobPublicId: z.string(),
  jobIdentifier: z.string(),
  assessmentDecision: AssetOotImpactDecisionSchema.nullable(),
  assessmentCreatedAt: nullableString,
});
export type CustomerOotEvent = z.infer<typeof customerOotEventSchema>;

const cnpjLookupResultSchema = z.object({
  taxId: z.string(),
  name: z.string(),
  tradeName: nullableString,
  email: nullableString,
  phone: nullableString,
  status: nullableString,
  address: z.object({
    cep: nullableString,
    street: nullableString,
    number: nullableString,
    complement: nullableString,
    neighbourhood: nullableString,
    city: nullableString,
    state: nullableString,
  }),
});
export type CnpjLookupResult = z.infer<typeof cnpjLookupResultSchema>;

const successSchema = z.object({ success: z.literal(true) });

const DESKTOP_LABEL = "Clientes";

export const customerEndpoints = {
  list: endpoint({
    method: "get",
    path: "/api/customers",
    query: ListCustomersQuerySchema,
    response: customersListResponseSchema,
    failure: uiText("Falha ao carregar clientes"),
    policy: "local-first-read-through-sync",
    permission: { client: ["read"] },
  }),
  lookupCnpj: endpoint({
    method: "get",
    path: "/api/customers/cnpj-lookup/:cnpj",
    response: cnpjLookupResultSchema,
    failure: uiText("Falha ao consultar o CNPJ"),
    policy: "cloud-only",
    desktopLabel: "Consulta de CNPJ",
    permission: { client: ["read"] },
  }),
  ootEvents: endpoint({
    method: "get",
    path: "/api/customers/:id/oot-events",
    response: z.object({ data: z.array(customerOotEventSchema) }),
    failure: uiText("Falha ao carregar eventos fora de tolerância"),
    policy: "cloud-only",
    desktopLabel: "Eventos fora de tolerância",
    permission: { client: ["read"] },
  }),
  create: endpoint({
    method: "post",
    path: "/api/customers",
    body: CreateCustomerSchema,
    response: customerCreatedSchema,
    status: 201,
    failure: uiText("Erro ao criar cliente"),
    policy: "cloud-only",
    desktopLabel: DESKTOP_LABEL,
    permission: { client: ["create"] },
  }),
  get: endpoint({
    method: "get",
    path: "/api/customers/:id",
    response: customerDetailSchema,
    failure: uiText("Falha ao carregar cliente"),
    policy: "local-first-read-through-sync",
    permission: { client: ["read"] },
  }),
  update: endpoint({
    method: "put",
    path: "/api/customers/:id",
    body: UpdateCustomerSchema,
    response: customerSchema,
    failure: uiText("Falha ao atualizar cliente"),
    policy: "cloud-only",
    desktopLabel: DESKTOP_LABEL,
    permission: { client: ["update"] },
  }),
  listTaxExemptions: endpoint({
    method: "get",
    path: "/api/customers/:id/tax-exemptions",
    response: z.object({ data: z.array(customerTaxExemptionSchema) }),
    failure: uiText("Falha ao carregar os certificados de isenção"),
    policy: "cloud-only",
    desktopLabel: DESKTOP_LABEL,
    permission: { client: ["read"] },
  }),
  createTaxExemption: endpoint({
    method: "post",
    path: "/api/customers/:id/tax-exemptions",
    response: z.object({ data: customerTaxExemptionSchema }),
    status: 201,
    failure: uiText("Erro ao salvar o certificado de isenção"),
    policy: "cloud-only",
    desktopLabel: DESKTOP_LABEL,
    permission: { client: ["update"] },
  }),
  deleteTaxExemption: endpoint({
    method: "delete",
    path: "/api/customers/:id/tax-exemptions/:exemptionId",
    response: z.object({ data: z.object({ id: z.number() }) }),
    failure: uiText("Erro ao remover o certificado de isenção"),
    policy: "cloud-only",
    desktopLabel: DESKTOP_LABEL,
    permission: { client: ["update"] },
  }),
  getTaxExemptionFileUrl: endpoint({
    method: "get",
    path: "/api/customers/:id/tax-exemptions/:exemptionId/file",
    response: z.object({ url: z.string(), fileName: z.string() }),
    failure: uiText("Falha ao abrir o certificado de isenção"),
    policy: "cloud-only",
    desktopLabel: DESKTOP_LABEL,
    permission: { client: ["read"] },
  }),
  auditLog: endpoint({
    method: "get",
    path: "/api/customers/:id/audit-log",
    query: AuditLogQuerySchema,
    response: z.object({
      data: z.array(customerAuditEntrySchema),
      pagination: paginationSchema,
    }),
    failure: uiText("Falha ao carregar historico"),
    policy: "cloud-only",
    desktopLabel: DESKTOP_LABEL,
    permission: { client: ["manage_portal"] },
  }),
  updateCompliance: endpoint({
    method: "put",
    path: "/api/customers/:id/compliance",
    body: UpdateComplianceSchema,
    response: customerSchema,
    failure: uiText("Falha ao atualizar conformidade"),
    policy: "cloud-only",
    desktopLabel: DESKTOP_LABEL,
    permission: { client: ["update"] },
  }),
  listMembers: endpoint({
    method: "get",
    path: "/api/customers/:id/members",
    response: z.array(portalMemberSchema),
    failure: uiText("Falha ao carregar usuarios"),
    policy: "cloud-only",
    desktopLabel: DESKTOP_LABEL,
    permission: { client: ["manage_portal"] },
  }),
  listInvitations: endpoint({
    method: "get",
    path: "/api/customers/:id/invitations",
    response: z.array(portalInvitationSchema),
    failure: uiText("Falha ao carregar convites"),
    policy: "cloud-only",
    desktopLabel: DESKTOP_LABEL,
    permission: { client: ["manage_portal"] },
  }),
  createInvitation: endpoint({
    method: "post",
    path: "/api/customers/:id/invitations",
    body: CreatePortalInvitationSchema,
    response: z.object({
      id: z.string(),
      email: z.string(),
      role: z.string(),
    }),
    status: 201,
    failure: uiText("Falha ao enviar convite"),
    policy: "cloud-only",
    desktopLabel: DESKTOP_LABEL,
    permission: { client: ["manage_portal"] },
  }),
  resendInvitation: endpoint({
    method: "post",
    path: "/api/customers/:id/invitations/:invId/resend",
    response: z.object({ id: z.string().optional(), email: z.string() }),
    failure: uiText("Falha ao reenviar convite"),
    policy: "cloud-only",
    desktopLabel: DESKTOP_LABEL,
    permission: { client: ["manage_portal"] },
  }),
  cancelInvitation: endpoint({
    method: "delete",
    path: "/api/customers/:id/invitations/:invId",
    response: successSchema,
    failure: uiText("Falha ao cancelar convite"),
    policy: "cloud-only",
    desktopLabel: DESKTOP_LABEL,
    permission: { client: ["manage_portal"] },
  }),
  removeMember: endpoint({
    method: "delete",
    path: "/api/customers/:id/members/:memberId",
    response: successSchema,
    failure: uiText("Falha ao remover usuário"),
    policy: "cloud-only",
    desktopLabel: DESKTOP_LABEL,
    permission: { client: ["manage_portal"] },
  }),
} as const satisfies EndpointGroup;
