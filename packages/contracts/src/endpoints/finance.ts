import { uiText } from "@calibra-facil/shared/ui-text";
import { z } from "zod";
import { calendarDayInputSchema } from "@calibra-facil/schemas";
import {
  AUTOMATIC_SEND_MILESTONES,
  BILLING_BLOCKER_CODES,
  BILLING_BLOCKER_OWNERS,
  BILLING_BLOCKER_SCOPES,
  BILLING_DOCUMENT_EXPORT_STATUSES,
  BILLING_DOCUMENT_STATUSES,
  BILLING_INTEGRATION_STATES,
  BILLING_READINESS_STATUSES,
  BILLING_REVIEW_WARNING_CODES,
  CERTIFICATE_RELEASE_POLICY_MODES,
  CERTIFICATE_RELEASE_STATUSES,
  COMMERCIAL_AGREEMENT_STATUSES,
  FINANCIAL_PAYMENT_METHODS,
  OPERATIONS_TO_CASH_STAGES,
  RECEIVABLE_INSTALLMENT_STATUSES,
  REVENUE_LEAKAGE_CLASSES,
} from "@calibra-facil/shared";

import { CurrencyCodeSchema } from "@calibra-facil/schemas";
import {
  CUSTOMER_TAX_TREATMENTS,
  LEGAL_MENTION_KEYS,
  PARTY_KINDS,
  TAX_CATEGORIES,
  TAX_TREATMENTS,
  TAX_TYPES,
  TAX_WARNINGS,
  isValidExchangeRate,
  isValidRatePercent,
} from "@calibra-facil/shared/tax";

import {
  EINVOICE_FORMATS,
  EINVOICE_PROBLEM_CODES,
  parseEndpoint,
} from "@calibra-facil/einvoice/codes";
import { nullableNumber, nullableString } from "../common";
import { endpoint, routeId, type EndpointGroup } from "./define";

const agreementStatusSchema = z.enum(COMMERCIAL_AGREEMENT_STATUSES);
const documentStatusSchema = z.enum(BILLING_DOCUMENT_STATUSES);
const exportStatusSchema = z.enum(BILLING_DOCUMENT_EXPORT_STATUSES);
const installmentStatusSchema = z.enum(RECEIVABLE_INSTALLMENT_STATUSES);
const paymentMethodSchema = z.enum(FINANCIAL_PAYMENT_METHODS);

const certificateReleaseStatusSchema = z.enum(CERTIFICATE_RELEASE_STATUSES);

const policyModeSchema = z.enum(CERTIFICATE_RELEASE_POLICY_MODES);

const milestoneSchema = z.enum(AUTOMATIC_SEND_MILESTONES);

const ruleScopeSchema = z.enum([
  "customer",
  "agreement",
  "service",
  "organization",
]);

export const FINANCE_LIST_MAX_ROWS = 500;

const financeListLimit = z.coerce
  .number()
  .int()
  .min(1)
  .max(FINANCE_LIST_MAX_ROWS)
  .default(FINANCE_LIST_MAX_ROWS);

export const ListDocumentsQuerySchema = z.object({
  query: z.string().trim().optional(),
  customerId: z.coerce.number().int().positive().optional(),
  status: z.enum(BILLING_DOCUMENT_STATUSES).optional(),
  limit: financeListLimit,
});

const ListReceiptsQuerySchema = z.object({
  query: z.string().trim().optional(),
  status: z.enum(RECEIVABLE_INSTALLMENT_STATUSES).optional(),
  limit: financeListLimit,
});

const financeWindowSchema = z.object({
  total: z.number(),
  limit: z.number(),
});

export const EligibleJobsQuerySchema = z.object({
  query: z.string().trim().optional(),
  customerId: z.coerce.number().int().positive().optional(),
  mode: z.enum(["single", "consolidated"]).default("single"),
  limit: z.coerce.number().int().min(1).max(100).default(50),
});

export const CreateDocumentSchema = z.object({
  mode: z.enum(["single", "consolidated"]).default("single"),
  jobIds: z.array(z.number().int().positive()).min(1),
  dueDate: calendarDayInputSchema.optional(),
  notes: z.string().trim().max(5000).optional(),
  discountCents: z.number().int().min(0).default(0),
});

export const taxTypeSchema = z.enum(TAX_TYPES);
export const taxCategorySchema = z.enum(TAX_CATEGORIES);
const taxTreatmentSchema = z.enum(TAX_TREATMENTS);
const taxWarningSchema = z.enum(TAX_WARNINGS);

const ratePercentSchema = z
  .string()
  .trim()
  .refine(isValidRatePercent, {
    message: uiText(
      "Informe a alíquota com até 4 casas decimais, entre 0 e 100",
    ),
  });

export const TaxLineInputSchema = z.object({
  taxType: taxTypeSchema,
  category: taxCategorySchema,
  ratePercent: ratePercentSchema,
  jurisdiction: z.string().trim().max(10).nullable().default(null),
  exemptionReasonCode: z.string().trim().max(40).nullable().default(null),
  exemptionText: z.string().trim().max(300).nullable().default(null),
});

const UpdateDocumentItemSchema = z.object({
  id: z.number().int().positive(),
  description: z.string().trim().min(1).max(240),
  quantity: z.number().int().min(1).max(999).default(1),
  unitPriceCents: z.number().int().min(0),
  taxes: z.array(TaxLineInputSchema).max(4).optional(),
});

export const UpdateDocumentSchema = z.object({
  dueDate: calendarDayInputSchema.optional(),
  notes: z.string().trim().max(5000).optional(),
  discountCents: z.number().int().min(0).default(0),
  reason: z.string().trim().max(500).optional(),
  items: z.array(UpdateDocumentItemSchema).optional(),
  resetTaxes: z.boolean().optional(),
  taxCurrencyRate: z
    .string()
    .trim()
    .refine((value) => value === "" || isValidExchangeRate(value), {
      message: uiText("Informe a taxa de câmbio como um número positivo"),
    })
    .nullable()
    .optional(),
  taxCurrencyRateSource: z.string().trim().max(200).nullable().optional(),
  buyerReference: z.string().trim().max(200).nullable().optional(),
  purchaseOrderReference: z.string().trim().max(200).nullable().optional(),
});

export const einvoiceEndpointInputSchema = z
  .string()
  .trim()
  .refine((value) => value === "" || parseEndpoint(value) !== null, {
    message: uiText(
      "Informe o endereço Peppol como esquema:identificador, por exemplo 0208:0123456789",
    ),
  });

const ibanInputSchema = z
  .string()
  .trim()
  .transform((value) => value.replace(/\s+/g, "").toUpperCase())
  .refine(
    (value) => value === "" || /^[A-Z]{2}[0-9]{2}[A-Z0-9]{11,30}$/.test(value),
    {
      message: uiText("Informe um IBAN válido"),
    },
  );

export const EInvoiceSettingsInputSchema = z.object({
  paymentIban: ibanInputSchema.nullable(),
  paymentBic: z
    .string()
    .trim()
    .transform((value) => value.replace(/\s+/g, "").toUpperCase())
    .refine(
      (value) => value === "" || /^[A-Z0-9]{8}([A-Z0-9]{3})?$/.test(value),
      {
        message: uiText("Informe um BIC com 8 ou 11 caracteres"),
      },
    )
    .nullable(),
  paymentAccountName: z.string().trim().max(140).nullable(),
  einvoiceEndpoint: einvoiceEndpointInputSchema.nullable(),
});

export const einvoiceFormatSchema = z.enum(EINVOICE_FORMATS);

export const einvoiceProblemSchema = z.object({
  code: z.enum(EINVOICE_PROBLEM_CODES),
  line: nullableNumber,
});
export type EInvoiceProblemDto = z.infer<typeof einvoiceProblemSchema>;

export const einvoiceOptionsSchema = z.object({
  sellerCountry: z.string(),
  formats: z.array(
    z.object({
      format: einvoiceFormatSchema,
      problems: z.array(einvoiceProblemSchema),
    }),
  ),
});
export type EInvoiceOptionsDto = z.infer<typeof einvoiceOptionsSchema>;

export const TaxRegistrationInputSchema = z.object({
  country: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z]{2}$/),
  subdivision: z
    .string()
    .trim()
    .toUpperCase()
    .regex(/^[A-Z]{2}-[A-Z0-9]{1,3}$/)
    .nullable()
    .default(null),
  taxType: taxTypeSchema,
  registrationNumber: z.string().trim().max(60).nullable().default(null),
  ratePercent: ratePercentSchema.nullable().default(null),
  appliesToCalibration: z.boolean().default(true),
});

export const BillingMentionsInputSchema = z.object({
  mentions: z.partialRecord(
    z.enum(LEGAL_MENTION_KEYS),
    z.string().trim().max(600),
  ),
});

export const VoidDocumentSchema = z.object({
  reason: z.string().trim().min(3).max(500),
});

const AgreementServiceTermSchema = z.object({
  id: z.number().int().optional(),
  serviceId: z.number().int().positive(),
  unitId: z.number().int().positive().nullable().optional(),
  priceCents: z.number().int().nonnegative(),
  currency: CurrencyCodeSchema.optional(),
  tatDays: z.number().int().nonnegative().nullable().optional(),
  isActive: z.boolean().default(true),
});

export const CreateAgreementSchema = z.object({
  customerId: z.number().int().positive(),
  title: z.string().trim().min(3).max(120),
  agreementCode: z.string().trim().max(60).optional(),
  externalReference: z.string().trim().max(120).optional(),
  currency: CurrencyCodeSchema.optional(),
  effectiveFrom: calendarDayInputSchema,
  effectiveTo: calendarDayInputSchema.optional(),
  defaultPaymentTermDays: z.number().int().min(1).max(180).default(28),
  notes: z.string().trim().max(5000).optional(),
  unitIds: z.array(z.number().int().positive()).default([]),
  serviceTerms: z.array(AgreementServiceTermSchema).min(1),
});

export const UpdateAgreementSchema = CreateAgreementSchema.extend({
  status: agreementStatusSchema.optional(),
});

export const ListContractsQuerySchema = z.object({
  query: z.string().trim().optional(),
  customerId: z.coerce.number().int().positive().optional(),
  status: agreementStatusSchema.optional(),
});

export const RecordReceiptSchema = z.object({
  amountCents: z.number().int().positive(),
  paymentMethod: paymentMethodSchema,
  receivedAt: z.string().datetime().optional(),
  reference: z.string().trim().max(120).optional(),
  notes: z.string().trim().max(5000).optional(),
});

export const SendBillingReadinessSchema = z.object({
  serviceOrderIds: z.array(z.number().int().positive()).min(1).max(50),
});

const BillingReadinessQuerySchema = z.object({
  status: z.string().optional(),
  customerId: z.string().optional(),
});

const OperationsToCashQuerySchema = z.object({ stage: z.string().optional() });

const CustomerTimelineQuerySchema = z.object({ limit: z.string().optional() });

const RuleTargetShape = {
  customerId: z.number().int().positive().nullable().optional(),
  commercialAgreementId: z.number().int().positive().nullable().optional(),
  serviceCategory: z
    .string()
    .min(1)
    .max(200)
    .nullable()
    .optional()
    .transform((value) => (value === undefined ? null : value?.trim() || null)),
  priority: z.number().int().min(0).max(1000).optional(),
};

export const ReleaseByExceptionSchema = z.object({
  reason: z
    .string()
    .min(1, "Reason is required")
    .max(500)
    .transform((value) => value.trim())
    .refine((value) => value.length > 0, "Reason is required"),
});

export const CreatePolicySchema = z.object({
  mode: policyModeSchema,
  ...RuleTargetShape,
});

export const UpdatePolicySchema = z.object({
  mode: policyModeSchema.optional(),
  archived: z.boolean().optional(),
  priority: z.number().int().min(0).max(1000).optional(),
});

export const CreateRuleSchema = z.object({
  milestone: milestoneSchema,
  ...RuleTargetShape,
});

export const UpdateRuleSchema = z.object({
  milestone: milestoneSchema.optional(),
  archived: z.boolean().optional(),
  priority: z.number().int().min(0).max(1000).optional(),
});

const documentListItemSchema = z.object({
  id: z.number(),
  publicId: z.string(),
  documentNumber: nullableString,
  status: documentStatusSchema,
  customerId: z.number(),
  customerName: z.string(),
  unitId: z.number(),
  unitName: z.string(),
  issueDate: nullableString,
  dueDate: z.string(),
  subtotalCents: z.number(),
  discountCents: z.number(),
  taxCents: z.number(),
  totalCents: z.number(),
  currency: z.string(),
  exportStatus: exportStatusSchema,
  exportedAt: nullableString,
  createdAt: z.string(),
  updatedAt: z.string(),
});
export type BillingDocumentListItem = z.infer<typeof documentListItemSchema>;

const eligibleJobSchema = z.object({
  id: z.number(),
  publicId: z.string(),
  jobId: z.string(),
  customerId: z.number(),
  customerName: z.string(),
  unitId: z.number(),
  unitName: z.string(),
  serviceId: z.number(),
  serviceName: z.string(),
  servicePrice: nullableNumber,
  currency: z.string(),
  approvedAt: nullableString,
  amendedBy: nullableString,
  priceCents: z.number(),
  paymentTermDays: z.number(),
  snapshotId: z.number(),
});
export type FinanceEligibleJob = z.infer<typeof eligibleJobSchema>;

const installmentSchema = z.object({
  id: z.number(),
  documentId: z.number(),
  installmentNumber: z.number(),
  status: installmentStatusSchema,
  dueDate: z.string(),
  amountCents: z.number(),
  currency: z.string(),
  paidAt: nullableString,
  paymentMethod: paymentMethodSchema.nullable(),
  paymentReference: nullableString,
});

const taxLineSchema = z.object({
  taxType: taxTypeSchema,
  category: taxCategorySchema,
  ratePercent: z.string(),
  jurisdiction: nullableString,
  exemptionReasonCode: nullableString,
  exemptionText: nullableString,
});

const computedTaxLineSchema = taxLineSchema.extend({
  baseCents: z.number(),
  taxCents: z.number(),
});

const partySnapshotSchema = z.object({
  version: z.literal(2),
  name: z.string(),
  legalName: nullableString,
  tradeName: nullableString,
  kind: z.enum(PARTY_KINDS).nullable(),
  country: nullableString,
  address: z.object({
    street: nullableString,
    number: nullableString,
    complement: nullableString,
    locality: nullableString,
    city: nullableString,
    subdivision: nullableString,
    postalCode: nullableString,
    country: nullableString,
  }),
  identifiers: z.array(
    z.object({
      scheme: z.string(),
      value: z.string(),
      display: z.string(),
      issuingCountry: nullableString,
    }),
  ),
  taxRegistrations: z.array(
    z.object({
      country: z.string(),
      subdivision: nullableString,
      taxType: taxTypeSchema,
      registrationNumber: z.string(),
    }),
  ),
});
export type BillingPartySnapshotDto = z.infer<typeof partySnapshotSchema>;

export const documentDetailSchema = z.object({
  id: z.number(),
  publicId: z.string(),
  organizationId: z.string(),
  customerId: z.number(),
  customerName: z.string(),
  unitId: z.number(),
  unitName: z.string(),
  agreementId: nullableNumber,
  documentNumber: nullableString,
  status: documentStatusSchema,
  issueDate: nullableString,
  dueDate: z.string(),
  currency: z.string(),
  subtotalCents: z.number(),
  discountCents: z.number(),
  taxCents: z.number(),
  totalCents: z.number(),
  taxTreatment: taxTreatmentSchema,
  taxJurisdiction: nullableString,
  taxCurrency: nullableString,
  taxCurrencyRate: nullableString,
  taxCurrencyRateSource: nullableString,
  taxCurrencyTaxCents: nullableNumber,
  sellerCountry: z.string(),
  sellerSnapshot: partySnapshotSchema.nullable(),
  buyerSnapshot: partySnapshotSchema.nullable(),
  legalMentions: z.array(z.object({ key: z.string(), text: z.string() })),
  buyerReference: nullableString,
  purchaseOrderReference: nullableString,
  taxSummary: z.array(
    z.object({
      taxType: taxTypeSchema,
      category: taxCategorySchema,
      ratePercent: z.string(),
      jurisdiction: nullableString,
      baseCents: z.number(),
      taxCents: z.number(),
    }),
  ),
  taxWarnings: z.array(taxWarningSchema),
  taxCodes: z.array(
    z.object({ id: z.string(), lines: z.array(taxLineSchema) }),
  ),
  notes: nullableString,
  exportStatus: exportStatusSchema,
  exportedAt: nullableString,
  createdAt: z.string(),
  updatedAt: z.string(),
  voidReason: nullableString,
  items: z.array(
    z.object({
      id: z.number(),
      documentId: z.number(),
      jobId: nullableNumber,
      jobDisplayId: nullableString,
      jobCommercialSnapshotId: nullableNumber,
      snapshotServiceName: nullableString,
      snapshotPriceCents: nullableNumber,
      description: z.string(),
      quantity: z.number(),
      unitPriceCents: z.number(),
      totalCents: z.number(),
      sortOrder: z.number(),
      taxes: z.array(computedTaxLineSchema),
    }),
  ),
  installments: z.array(installmentSchema),
  receipts: z.array(
    z.object({
      id: z.number(),
      installmentId: z.number(),
      amountCents: z.number(),
      paymentMethod: paymentMethodSchema,
      reference: nullableString,
      notes: nullableString,
      receivedAt: z.string(),
    }),
  ),
  audit: z.array(
    z.object({
      id: z.number(),
      action: z.string(),
      changes: z.unknown(),
      reason: nullableString,
      performedBy: nullableString,
      performedAt: z.string(),
    }),
  ),
});
export type BillingDocumentDetails = z.infer<typeof documentDetailSchema>;

const taxRegistrationSchema = z.object({
  id: z.number(),
  country: z.string(),
  subdivision: nullableString,
  taxType: taxTypeSchema,
  registrationNumber: nullableString,
  ratePercent: nullableString,
  appliesToCalibration: z.boolean(),
});
export type TaxRegistrationDto = z.infer<typeof taxRegistrationSchema>;

const taxSettingsSchema = z.object({
  country: z.string(),
  registrations: z.array(taxRegistrationSchema),
  mentions: z.array(
    z.object({
      key: z.enum(LEGAL_MENTION_KEYS),
      defaultText: z.string(),
      text: nullableString,
    }),
  ),
  einvoice: z.object({
    formats: z.array(einvoiceFormatSchema),
    paymentIban: nullableString,
    paymentBic: nullableString,
    paymentAccountName: nullableString,
    einvoiceEndpoint: nullableString,
  }),
});
export type TaxSettingsDto = z.infer<typeof taxSettingsSchema>;

export const customerTaxTreatmentSchema = z.enum(CUSTOMER_TAX_TREATMENTS);

const documentRowSchema = z.object({
  id: z.number(),
  publicId: z.string(),
  organizationId: z.string(),
  customerId: z.number(),
  unitId: z.number(),
  documentNumber: nullableString,
  status: documentStatusSchema,
  dueDate: z.string(),
  currency: z.string(),
  subtotalCents: z.number(),
  discountCents: z.number(),
  totalCents: z.number(),
  createdAt: z.string(),
  updatedAt: z.string(),
});

const contractListItemSchema = z.object({
  id: z.number(),
  publicId: z.string(),
  customerId: z.number(),
  customerName: z.string(),
  status: agreementStatusSchema,
  agreementCode: nullableString,
  title: z.string(),
  currency: z.string(),
  effectiveFrom: z.string(),
  effectiveTo: nullableString,
  defaultPaymentTermDays: z.number(),
  updatedAt: z.string(),
});
export type ContractListItem = z.infer<typeof contractListItemSchema>;

const agreementRowSchema = z.object({
  id: z.number(),
  publicId: z.string(),
  organizationId: z.string(),
  customerId: z.number(),
  status: agreementStatusSchema,
  agreementCode: nullableString,
  title: z.string(),
  currency: z.string(),
  effectiveFrom: z.string(),
  effectiveTo: nullableString,
  defaultPaymentTermDays: z.number(),
  notes: nullableString,
  createdAt: z.string(),
  updatedAt: z.string(),
});

export const contractDetailSchema = contractListItemSchema.extend({
  organizationId: z.string(),
  externalReference: nullableString,
  notes: nullableString,
  createdAt: z.string(),
  customerCompliance: z
    .object({
      qualificationStatus: nullableString.optional(),
      qualityRequirementsAcknowledged: z.boolean().nullable().optional(),
      contractSignedAt: nullableString.optional(),
      contractNumber: nullableString.optional(),
    })
    .nullable(),
  unitIds: z.array(z.number()),
  serviceTerms: z.array(
    z.object({
      id: z.number(),
      serviceId: z.number(),
      unitId: nullableNumber,
      priceCents: z.number(),
      currency: z.string(),
      tatDays: nullableNumber,
      isActive: z.boolean(),
    }),
  ),
});
export type FinanceContractDetails = z.infer<typeof contractDetailSchema>;

const receiptRowSchema = z.object({
  installmentId: z.number(),
  documentId: z.number(),
  documentNumber: nullableString,
  documentStatus: documentStatusSchema,
  customerName: z.string(),
  dueDate: z.string(),
  amountCents: z.number(),
  currency: z.string().optional(),
  installmentStatus: installmentStatusSchema,
  paidAt: nullableString,
  paymentMethod: paymentMethodSchema.nullable(),
  paymentReference: nullableString,
});
export type ReceiptRow = z.infer<typeof receiptRowSchema>;

const erpExportRowSchema = z.object({
  id: z.number(),
  documentNumber: nullableString,
  customerName: z.string(),
  status: documentStatusSchema,
  exportStatus: exportStatusSchema,
  exportedAt: nullableString,
  totalCents: z.number(),
  currency: z.string(),
  dueDate: z.string(),
  issueDate: nullableString,
});
export type ErpExportRow = z.infer<typeof erpExportRowSchema>;

export const financeOverviewSchema = z.object({
  totals: z.object({
    issuedCents: z.number(),
    openCents: z.number(),
    overdueCents: z.number(),
    receivedCents: z.number(),
  }),
  counts: z.object({
    draftDocuments: z.number(),
    issuedDocuments: z.number(),
    overdueDocuments: z.number(),
    paidDocuments: z.number(),
  }),
  aging: z.record(z.string(), z.number()),
  recentDocuments: z.array(
    z.object({
      id: z.number(),
      publicId: z.string(),
      documentNumber: nullableString,
      status: documentStatusSchema,
      exportStatus: exportStatusSchema,
      totalCents: z.number(),
      currency: z.string().optional(),
      dueDate: z.string(),
      issueDate: nullableString,
      customerName: z.string(),
      unitName: z.string(),
    }),
  ),
  pendingExports: z.number(),
});
export type FinanceOverview = z.infer<typeof financeOverviewSchema>;

const billingReadinessStatusSchema = z.enum(BILLING_READINESS_STATUSES);
const billingBlockerSchema = z.object({
  code: z.enum(BILLING_BLOCKER_CODES),
  label: z.string(),
  owner: z.enum(BILLING_BLOCKER_OWNERS),
  fixAction: z.string(),
  scope: z.enum(BILLING_BLOCKER_SCOPES),
});
const integrationStateSchema = z.enum(BILLING_INTEGRATION_STATES);
const billingPreviewLineSchema = z.object({
  kind: z.enum(["own", "calibration"]),
  description: z.string(),
  jobNumber: nullableString,
  quantity: z.number(),
  unitPriceCents: nullableNumber,
  totalCents: nullableNumber,
  currency: nullableString,
});
const billingReviewWarningSchema = z.object({
  code: z.enum(BILLING_REVIEW_WARNING_CODES),
  label: z.string(),
});
const entityRefSchema = z.object({ id: z.number(), name: z.string() });

export const billingReadinessResponseSchema = z.object({
  billing: z.object({ integrationState: integrationStateSchema }),
  summary: z.object({
    ready: z.number(),
    blocked: z.number(),
    billed: z.number(),
    sent: z.number(),
  }),
  data: z.array(
    z.object({
      serviceOrderId: z.number(),
      serviceOrderNumber: z.string(),
      customer: entityRefSchema,
      unit: entityRefSchema,
      amountCents: z.number(),
      currency: z.string(),
      completedAt: nullableString,
      certificateRefs: z.array(
        z.object({
          jobId: z.number(),
          displayId: z.string(),
          status: z.string(),
        }),
      ),
      readinessStatus: billingReadinessStatusSchema,
      blockers: z.array(billingBlockerSchema),
      lines: z.array(billingPreviewLineSchema),
      warnings: z.array(billingReviewWarningSchema),
      existingBillingDocumentId: nullableNumber,
    }),
  ),
});
export type BillingReadinessResponse = z.infer<
  typeof billingReadinessResponseSchema
>;

const continuityStatusSchema = z.enum([
  "NOT_CONFIGURED",
  "NOT_SENT",
  "READY_FOR_BILLING",
  "BLOCKED",
  "SENT_TO_FINANCE",
  "INVOICE_AVAILABLE",
  "AWAITING_PAYMENT",
  "PARTIALLY_PAID",
  "PAID",
  "OVERDUE",
  "STATUS_UNAVAILABLE",
  "SYNCHRONIZED_WITH_WARNINGS",
  "VOID",
]);
const freshnessSchema = z.object({
  status: z.enum(["fresh", "stale", "unknown", "local_only"]),
  lastSyncedAt: nullableString,
  label: z.string(),
});
const providerEvidenceSchema = z.object({
  label: z.string(),
  integrationState: integrationStateSchema,
  reconnectPath: nullableString,
});
const fiscalDocumentSchema = z.object({
  availability: z.enum([
    "NONE",
    "PENDING",
    "AVAILABLE",
    "UNAVAILABLE",
    "WARNINGS",
  ]),
  label: z.string(),
  number: nullableString,
  issuedAt: nullableString,
  accessKey: nullableString,
  xmlAvailable: z.boolean(),
  consultationOnly: z.boolean(),
  lastSyncedAt: nullableString,
});
const timelineInstallmentSchema = z.object({
  id: z.number(),
  installmentNumber: z.number(),
  status: installmentStatusSchema,
  label: z.string(),
  amountCents: z.number(),
  currency: z.string(),
  dueDate: z.string(),
  paidAt: nullableString,
  paymentMethod: paymentMethodSchema.nullable(),
});
const timelineReceiptSchema = z.object({
  id: z.number(),
  installmentId: z.number(),
  receivedAt: z.string(),
  amountCents: z.number(),
  paymentMethod: paymentMethodSchema,
  reference: nullableString,
});

export const serviceOrderFinancialStatusSchema = z.object({
  serviceOrderId: z.number(),
  serviceOrderNumber: z.string(),
  status: continuityStatusSchema,
  label: z.string(),
  description: z.string(),
  readinessStatus: billingReadinessStatusSchema.nullable(),
  blockers: z.array(billingBlockerSchema),
  lines: z.array(billingPreviewLineSchema),
  warnings: z.array(billingReviewWarningSchema),
  amountCents: z.number(),
  currency: z.string(),
  billingDocument: z
    .object({
      id: z.number(),
      documentNumber: nullableString,
      status: documentStatusSchema,
      exportStatus: exportStatusSchema,
      issuedAt: nullableString,
      dueDate: z.string(),
      totalCents: z.number(),
      currency: z.string(),
    })
    .nullable(),
  installments: z.array(timelineInstallmentSchema),
  installmentsSummary: z.object({
    total: z.number(),
    totalCents: z.number(),
    paidCents: z.number(),
    openCents: z.number(),
    overdueCents: z.number(),
    paidCount: z.number(),
    openCount: z.number(),
    overdueCount: z.number(),
    voidCount: z.number(),
  }),
  receipts: z.array(timelineReceiptSchema),
  fiscalDocument: fiscalDocumentSchema,
  freshness: freshnessSchema,
  providerEvidence: providerEvidenceSchema.nullable(),
});
export type ServiceOrderFinancialStatus = z.infer<
  typeof serviceOrderFinancialStatusSchema
>;

export const customerFinancialTimelineSchema = z.object({
  customerId: z.number(),
  freshness: freshnessSchema,
  summary: z.object({
    scope: z.literal("recent_documents"),
    scopeLabel: z.string(),
    limit: z.number(),
    isTruncated: z.boolean(),
    documents: z.number(),
    totalDocuments: z.number(),
    openCents: z.number(),
    overdueCents: z.number(),
    receivedCents: z.number(),
  }),
  data: z.array(
    z.object({
      id: z.number(),
      documentNumber: nullableString,
      status: documentStatusSchema,
      exportStatus: exportStatusSchema,
      continuityStatus: continuityStatusSchema,
      label: z.string(),
      issueDate: nullableString,
      dueDate: z.string(),
      totalCents: z.number(),
      currency: z.string(),
      unit: entityRefSchema,
      installments: z.array(timelineInstallmentSchema),
      receipts: z.array(timelineReceiptSchema),
      fiscalDocuments: z.array(fiscalDocumentSchema),
      freshness: freshnessSchema,
      providerEvidence: providerEvidenceSchema.nullable(),
    }),
  ),
});
export type CustomerFinancialTimeline = z.infer<
  typeof customerFinancialTimelineSchema
>;

export const certificateReleaseSchema = z.object({
  status: certificateReleaseStatusSchema,
  appliedPolicy: z
    .object({ id: z.number(), mode: policyModeSchema })
    .nullable(),
  paymentState: z.unknown(),
  lastEvaluatedAt: z.string(),
  releasedByUserName: nullableString,
  releaseReason: nullableString,
});
export type CertificateReleaseDto = z.infer<typeof certificateReleaseSchema>;

const ruleBaseShape = {
  id: z.number(),
  customerId: nullableNumber,
  commercialAgreementId: nullableNumber,
  serviceCategory: nullableString,
  priority: z.number(),
  scope: ruleScopeSchema,
  archivedAt: nullableString,
  createdAt: z.string(),
  updatedAt: z.string(),
};

const policySchema = z.object({
  ...ruleBaseShape,
  mode: policyModeSchema,
  customerName: nullableString,
});
export type CertificateReleasePolicy = z.infer<typeof policySchema>;

const sendRuleSchema = z.object({
  ...ruleBaseShape,
  milestone: milestoneSchema,
  customerName: nullableString,
});
export type AutomaticSendRule = z.infer<typeof sendRuleSchema>;

const stageSchema = z.enum(OPERATIONS_TO_CASH_STAGES);
const stageBucketSchema = z.object({
  count: z.number(),
  totalCents: z.number(),
});

export const operationsToCashSchema = z.object({
  summary: z.object({
    stages: z.object({
      READY_TO_BILL: stageBucketSchema,
      SENT_TO_FINANCE: stageBucketSchema,
      INVOICED: stageBucketSchema,
      PARTIALLY_COLLECTED: stageBucketSchema,
      COLLECTED: stageBucketSchema,
    }),
    needsAttention: z.object({
      overdueCount: z.number(),
      blockedCount: z.number(),
      overdueCents: z.number(),
      blockedCents: z.number(),
    }),
  }),
  items: z.array(
    z.object({
      serviceOrderId: z.number(),
      serviceOrderNumber: z.string(),
      customer: entityRefSchema,
      unit: entityRefSchema,
      amountCents: z.number(),
      currency: z.string(),
      stage: stageSchema,
      isOverdue: z.boolean(),
      isBlocked: z.boolean(),
    }),
  ),
});
export type OperationsToCashEnvelope = z.infer<typeof operationsToCashSchema>;

const leakageClassSchema = z.enum(REVENUE_LEAKAGE_CLASSES);
const leakageBucketSchema = z.object({
  count: z.number(),
  totalCents: z.number(),
});

export const revenueLeakageSchema = z.object({
  summary: z.object({
    classes: z.object({
      STUCK_READY_TO_BILL: leakageBucketSchema,
      STUCK_SENT_TO_FINANCE: leakageBucketSchema,
      STUCK_INVOICED: leakageBucketSchema,
      LONG_OVERDUE: leakageBucketSchema,
      BLOCKED_TOO_LONG: leakageBucketSchema,
    }),
    totalAlerts: z.number(),
  }),
  alerts: z.array(
    z.object({
      serviceOrderId: z.number(),
      serviceOrderPublicId: z.string(),
      serviceOrderNumber: z.string(),
      customer: entityRefSchema,
      unit: entityRefSchema,
      amountCents: z.number(),
      currency: z.string(),
      classes: z.array(leakageClassSchema),
      ageInDays: nullableNumber,
    }),
  ),
});
export type RevenueLeakageEnvelope = z.infer<typeof revenueLeakageSchema>;

const forecastBucketSchema = z.object({
  confirmedCents: z.number(),
  projectedCents: z.number(),
  confirmedCount: z.number(),
});

export const cashForecastSchema = z.object({
  buckets: z.object({
    OVERDUE: forecastBucketSchema,
    THIS_WEEK: forecastBucketSchema,
    NEXT_WEEK: forecastBucketSchema,
    IN_30_DAYS: forecastBucketSchema,
    IN_60_DAYS: forecastBucketSchema,
    IN_90_DAYS: forecastBucketSchema,
  }),
  totals: z.object({
    confirmedCents: z.number(),
    projectedCents: z.number(),
    overdueCents: z.number(),
  }),
});
export type CashForecastEnvelope = z.infer<typeof cashForecastSchema>;

const marginRowSchema = z.object({
  entityId: z.number(),
  entityName: z.string(),
  revenueCents: z.number(),
  outsourcedCostCents: z.number(),
  partsCostCents: z.number(),
  marginCents: z.number(),
  marginPercent: nullableNumber,
  serviceOrderCount: z.number(),
});

export const marginDashboardsSchema = z.object({
  byCustomer: z.array(marginRowSchema),
  byService: z.array(marginRowSchema),
});
export type MarginEnvelope = z.infer<typeof marginDashboardsSchema>;

export const UpdateLabCurrencySchema = z.object({
  currency: CurrencyCodeSchema,
});

export const labCurrencySchema = z.object({
  currency: z.string(),
  erpSupported: z.boolean(),
});
export type LabCurrency = z.infer<typeof labCurrencySchema>;

const dataSchema = <TShape extends z.ZodType>(shape: TShape) =>
  z.object({ data: shape });
const idResultSchema = dataSchema(z.object({ id: z.number() }));

const DESKTOP_LABEL = "Financeiro";

export const financeEndpoints = {
  getLabCurrency: endpoint({
    method: "get",
    path: "/api/finance/currency",
    response: labCurrencySchema,
    failure: uiText("Erro ao carregar a moeda do laboratório"),
    policy: "cloud-only",
    desktopLabel: "Moeda do laboratório",
  }),
  updateLabCurrency: endpoint({
    method: "put",
    path: "/api/finance/currency",
    body: UpdateLabCurrencySchema,
    response: labCurrencySchema,
    failure: uiText("Falha ao salvar a moeda do laboratório"),
    policy: "cloud-only",
    desktopLabel: "Moeda do laboratório",
    permission: { organization: ["update"] },
  }),
  getOverview: endpoint({
    method: "get",
    path: "/api/finance/overview",
    response: financeOverviewSchema,
    failure: uiText("Erro ao carregar visão geral financeira"),
    policy: "cloud-only",
    desktopLabel: DESKTOP_LABEL,
    permission: { financial: ["read"] },
  }),
  listDocuments: endpoint({
    method: "get",
    path: "/api/finance/documents",
    query: ListDocumentsQuerySchema,
    response: z.object({
      data: z.array(documentListItemSchema),
      window: financeWindowSchema,
    }),
    failure: uiText("Erro ao carregar documentos"),
    policy: "cloud-only",
    desktopLabel: DESKTOP_LABEL,
    permission: { financial: ["read"] },
  }),
  getDocument: endpoint({
    method: "get",
    path: "/api/finance/documents/:id",
    response: dataSchema(documentDetailSchema),
    failure: uiText("Erro ao carregar documento"),
    policy: "cloud-only",
    desktopLabel: DESKTOP_LABEL,
    permission: { financial: ["read"] },
  }),
  getDocumentPdf: endpoint({
    method: "get",
    path: "/api/finance/documents/:id/pdf",
    params: z.object({ id: routeId }),
    response: z.unknown(),
    failure: uiText("Erro ao gerar o PDF do documento"),
    policy: "cloud-only",
    desktopLabel: DESKTOP_LABEL,
    permission: { financial: ["read"] },
  }),
  getDocumentEInvoiceOptions: endpoint({
    method: "get",
    path: "/api/finance/documents/:id/einvoice",
    params: z.object({ id: routeId }),
    response: dataSchema(einvoiceOptionsSchema),
    failure: uiText("Erro ao verificar a fatura eletrônica"),
    policy: "cloud-only",
    desktopLabel: DESKTOP_LABEL,
    permission: { financial: ["read"] },
  }),
  getDocumentEInvoice: endpoint({
    method: "get",
    path: "/api/finance/documents/:id/einvoice/:format",
    params: z.object({ id: routeId, format: einvoiceFormatSchema }),
    response: z.unknown(),
    failure: uiText("Erro ao gerar a fatura eletrônica"),
    policy: "cloud-only",
    desktopLabel: DESKTOP_LABEL,
    permission: { financial: ["read"] },
  }),
  getTaxSettings: endpoint({
    method: "get",
    path: "/api/finance/tax-settings",
    response: dataSchema(taxSettingsSchema),
    failure: uiText("Erro ao carregar as configurações de impostos"),
    policy: "cloud-only",
    desktopLabel: DESKTOP_LABEL,
    permission: { financial: ["read"] },
  }),
  updateBillingMentions: endpoint({
    method: "put",
    path: "/api/finance/tax-settings/mentions",
    body: BillingMentionsInputSchema,
    response: dataSchema(taxSettingsSchema),
    failure: uiText("Erro ao salvar as menções legais"),
    policy: "cloud-only",
    desktopLabel: DESKTOP_LABEL,
    permission: { settings: ["update"] },
  }),
  updateEInvoiceSettings: endpoint({
    method: "put",
    path: "/api/finance/tax-settings/einvoice",
    body: EInvoiceSettingsInputSchema,
    response: dataSchema(taxSettingsSchema),
    failure: uiText("Erro ao salvar os dados da fatura eletrônica"),
    policy: "cloud-only",
    desktopLabel: DESKTOP_LABEL,
    permission: { settings: ["update"] },
  }),
  createTaxRegistration: endpoint({
    method: "post",
    path: "/api/finance/tax-settings/registrations",
    body: TaxRegistrationInputSchema,
    response: dataSchema(taxSettingsSchema),
    status: 201,
    failure: uiText("Erro ao salvar o registro fiscal"),
    policy: "cloud-only",
    desktopLabel: DESKTOP_LABEL,
    permission: { settings: ["update"] },
  }),
  updateTaxRegistration: endpoint({
    method: "put",
    path: "/api/finance/tax-settings/registrations/:id",
    params: z.object({ id: routeId }),
    body: TaxRegistrationInputSchema,
    response: dataSchema(taxSettingsSchema),
    failure: uiText("Erro ao salvar o registro fiscal"),
    policy: "cloud-only",
    desktopLabel: DESKTOP_LABEL,
    permission: { settings: ["update"] },
  }),
  deleteTaxRegistration: endpoint({
    method: "delete",
    path: "/api/finance/tax-settings/registrations/:id",
    params: z.object({ id: routeId }),
    response: dataSchema(taxSettingsSchema),
    failure: uiText("Erro ao remover o registro fiscal"),
    policy: "cloud-only",
    desktopLabel: DESKTOP_LABEL,
    permission: { settings: ["update"] },
  }),
  updateDocument: endpoint({
    method: "put",
    path: "/api/finance/documents/:id",
    params: z.object({ id: routeId }),
    body: UpdateDocumentSchema,
    response: dataSchema(documentDetailSchema),
    failure: uiText("Erro ao atualizar documento"),
    policy: "cloud-only",
    desktopLabel: DESKTOP_LABEL,
    permission: { financial: ["document_create"] },
  }),
  issueDocument: endpoint({
    method: "post",
    path: "/api/finance/documents/:id/issue",
    params: z.object({ id: routeId }),
    response: dataSchema(documentDetailSchema),
    failure: uiText("Erro ao emitir documento"),
    policy: "cloud-only",
    desktopLabel: DESKTOP_LABEL,
    permission: { financial: ["document_issue"] },
  }),
  voidDocument: endpoint({
    method: "post",
    path: "/api/finance/documents/:id/void",
    params: z.object({ id: routeId }),
    body: VoidDocumentSchema,
    response: dataSchema(documentDetailSchema),
    failure: uiText("Erro ao anular documento"),
    policy: "cloud-only",
    desktopLabel: DESKTOP_LABEL,
    permission: { financial: ["document_void"] },
  }),
  listEligibleJobs: endpoint({
    method: "get",
    path: "/api/finance/documents/eligible-jobs",
    query: EligibleJobsQuerySchema,
    response: dataSchema(z.array(eligibleJobSchema)),
    failure: uiText("Erro ao carregar as calibrações a cobrar"),
    policy: "cloud-only",
    desktopLabel: DESKTOP_LABEL,
    permission: { financial: ["document_create"] },
  }),
  createDocument: endpoint({
    method: "post",
    path: "/api/finance/documents",
    body: CreateDocumentSchema,
    response: dataSchema(documentRowSchema),
    status: 201,
    failure: uiText("Erro ao criar documento"),
    policy: "cloud-only",
    desktopLabel: DESKTOP_LABEL,
    permission: { financial: ["document_create"] },
  }),
  listContracts: endpoint({
    method: "get",
    path: "/api/finance/contracts",
    query: ListContractsQuerySchema,
    response: dataSchema(z.array(contractListItemSchema)),
    failure: uiText("Erro ao carregar contratos"),
    policy: "cloud-only",
    desktopLabel: DESKTOP_LABEL,
    permission: { financial: ["read"] },
  }),
  getContract: endpoint({
    method: "get",
    path: "/api/finance/contracts/:id",
    params: z.object({ id: routeId }),
    response: dataSchema(contractDetailSchema),
    failure: uiText("Erro ao carregar contrato"),
    policy: "cloud-only",
    desktopLabel: DESKTOP_LABEL,
    permission: { financial: ["read"] },
  }),
  createContract: endpoint({
    method: "post",
    path: "/api/finance/contracts",
    body: CreateAgreementSchema,
    response: dataSchema(agreementRowSchema),
    status: 201,
    failure: uiText("Erro ao criar contrato"),
    policy: "cloud-only",
    desktopLabel: DESKTOP_LABEL,
    permission: { financial: ["contract_create"] },
  }),
  activateContract: endpoint({
    method: "post",
    path: "/api/finance/contracts/:id/activate",
    params: z.object({ id: routeId }),
    response: dataSchema(agreementRowSchema),
    failure: uiText("Erro ao ativar contrato"),
    policy: "cloud-only",
    desktopLabel: DESKTOP_LABEL,
    permission: { financial: ["contract_update"] },
  }),
  cancelContract: endpoint({
    method: "post",
    path: "/api/finance/contracts/:id/cancel",
    params: z.object({ id: routeId }),
    response: dataSchema(agreementRowSchema),
    failure: uiText("Erro ao cancelar contrato"),
    policy: "cloud-only",
    desktopLabel: DESKTOP_LABEL,
    permission: { financial: ["contract_update"] },
  }),
  listReceipts: endpoint({
    method: "get",
    path: "/api/finance/receipts",
    query: ListReceiptsQuerySchema,
    response: z.object({
      data: z.array(receiptRowSchema),
      window: financeWindowSchema.extend({ overdueCents: z.number() }),
    }),
    failure: uiText("Erro ao carregar recebimentos"),
    policy: "cloud-only",
    desktopLabel: DESKTOP_LABEL,
    permission: { financial: ["read"] },
  }),
  receiveInstallment: endpoint({
    method: "post",
    path: "/api/finance/installments/:id/receive",
    params: z.object({ id: routeId }),
    body: RecordReceiptSchema,
    response: dataSchema(
      z.object({
        id: z.number(),
        installmentId: z.number(),
        amountCents: z.number(),
        paymentMethod: paymentMethodSchema,
        receivedAt: z.string(),
      }),
    ),
    status: 201,
    failure: uiText("Erro ao registrar recebimento"),
    policy: "cloud-only",
    desktopLabel: DESKTOP_LABEL,
    permission: { financial: ["receipt_record"] },
  }),
  listErpExports: endpoint({
    method: "get",
    path: "/api/finance/erp/exports",
    response: dataSchema(z.array(erpExportRowSchema)),
    failure: uiText("Erro ao carregar fila ERP"),
    policy: "cloud-only",
    desktopLabel: DESKTOP_LABEL,
    permission: { financial: ["read"] },
  }),
  exportErpDocument: endpoint({
    method: "post",
    path: "/api/finance/erp/documents/:id/export",
    params: z.object({ id: routeId }),
    response: z.object({ data: z.unknown() }),
    failure: uiText("Erro ao exportar documento"),
    policy: "cloud-only",
    desktopLabel: DESKTOP_LABEL,
    permission: { financial: ["export"] },
  }),
  listBillingReadiness: endpoint({
    method: "get",
    path: "/api/finance/billing-readiness",
    query: BillingReadinessQuerySchema,
    response: billingReadinessResponseSchema,
    failure: uiText("Erro ao carregar fila de faturamento"),
    policy: "cloud-only",
    desktopLabel: DESKTOP_LABEL,
    permission: { financial: ["read"] },
  }),
  sendBillingReadiness: endpoint({
    method: "post",
    path: "/api/finance/billing-readiness/send",
    body: SendBillingReadinessSchema,
    response: z.object({ data: z.array(z.unknown()) }),
    failure: uiText("Erro ao enviar para o financeiro"),
    policy: "cloud-only",
    desktopLabel: DESKTOP_LABEL,
    permission: { financial: ["export"] },
  }),
  getServiceOrderStatus: endpoint({
    method: "get",
    path: "/api/finance/service-orders/:serviceOrderId/status",
    params: z.object({ serviceOrderId: routeId }),
    response: dataSchema(serviceOrderFinancialStatusSchema),
    failure: uiText("Erro ao carregar status financeiro da OS"),
    policy: "cloud-only",
    desktopLabel: DESKTOP_LABEL,
    permission: { financial: ["read"] },
  }),
  getCustomerTimeline: endpoint({
    method: "get",
    path: "/api/finance/customers/:customerId/timeline",
    query: CustomerTimelineQuerySchema,
    response: dataSchema(customerFinancialTimelineSchema),
    failure: uiText("Erro ao carregar linha do tempo financeira"),
    policy: "cloud-only",
    desktopLabel: DESKTOP_LABEL,
    permission: { financial: ["read"] },
  }),
  getCertificateRelease: endpoint({
    method: "get",
    path: "/api/finance/certificate-releases/:calibrationJobId",
    params: z.object({ calibrationJobId: routeId }),
    response: dataSchema(certificateReleaseSchema),
    failure: uiText("Erro ao carregar status de liberação"),
    policy: "cloud-only",
    desktopLabel: DESKTOP_LABEL,
    permission: { financial: ["read"] },
  }),
  releaseCertificateByException: endpoint({
    method: "post",
    path: "/api/finance/certificate-releases/:calibrationJobId/release-by-exception",
    params: z.object({ calibrationJobId: routeId }),
    body: ReleaseByExceptionSchema,
    response: dataSchema(certificateReleaseSchema),
    failure: uiText("Erro ao liberar certificado com exceção"),
    policy: "cloud-only",
    desktopLabel: DESKTOP_LABEL,
    permission: { financial: ["export"] },
  }),
  listCertificateReleasePolicies: endpoint({
    method: "get",
    path: "/api/finance/certificate-release-policies",
    response: dataSchema(z.array(policySchema)),
    failure: uiText("Erro ao carregar políticas de liberação"),
    policy: "cloud-only",
    desktopLabel: DESKTOP_LABEL,
    permission: { financial: ["read"] },
  }),
  createCertificateReleasePolicy: endpoint({
    method: "post",
    path: "/api/finance/certificate-release-policies",
    body: CreatePolicySchema,
    response: dataSchema(policySchema.omit({ customerName: true })),
    failure: uiText("Erro ao criar política de liberação"),
    policy: "cloud-only",
    desktopLabel: DESKTOP_LABEL,
    permission: { financial: ["contract_create"] },
  }),
  updateCertificateReleasePolicy: endpoint({
    method: "put",
    path: "/api/finance/certificate-release-policies/:id",
    params: z.object({ id: routeId }),
    body: UpdatePolicySchema,
    response: idResultSchema,
    failure: uiText("Erro ao atualizar política de liberação"),
    policy: "cloud-only",
    desktopLabel: DESKTOP_LABEL,
    permission: { financial: ["contract_update"] },
  }),
  listAutomaticSendRules: endpoint({
    method: "get",
    path: "/api/finance/automatic-send-rules",
    response: dataSchema(z.array(sendRuleSchema)),
    failure: uiText("Erro ao carregar regras de envio automático"),
    policy: "cloud-only",
    desktopLabel: DESKTOP_LABEL,
    permission: { financial: ["read"] },
  }),
  createAutomaticSendRule: endpoint({
    method: "post",
    path: "/api/finance/automatic-send-rules",
    body: CreateRuleSchema,
    response: dataSchema(sendRuleSchema.omit({ customerName: true })),
    failure: uiText("Erro ao criar regra de envio automático"),
    policy: "cloud-only",
    desktopLabel: DESKTOP_LABEL,
    permission: { financial: ["contract_create"] },
  }),
  updateAutomaticSendRule: endpoint({
    method: "put",
    path: "/api/finance/automatic-send-rules/:id",
    params: z.object({ id: routeId }),
    body: UpdateRuleSchema,
    response: idResultSchema,
    failure: uiText("Erro ao atualizar regra de envio automático"),
    policy: "cloud-only",
    desktopLabel: DESKTOP_LABEL,
    permission: { financial: ["contract_update"] },
  }),
  getOperationsToCash: endpoint({
    method: "get",
    path: "/api/finance/operations-to-cash",
    query: OperationsToCashQuerySchema,
    response: operationsToCashSchema,
    failure: uiText("Erro ao carregar painel operação-ao-caixa"),
    policy: "cloud-only",
    desktopLabel: DESKTOP_LABEL,
    permission: { financial: ["read"] },
  }),
  getRevenueLeakage: endpoint({
    method: "get",
    path: "/api/finance/revenue-leakage",
    response: revenueLeakageSchema,
    failure: uiText("Erro ao carregar alertas de receita"),
    policy: "cloud-only",
    desktopLabel: DESKTOP_LABEL,
    permission: { financial: ["read"] },
  }),
  getCashForecast: endpoint({
    method: "get",
    path: "/api/finance/cash-forecast",
    response: cashForecastSchema,
    failure: uiText("Erro ao carregar previsão de caixa"),
    policy: "cloud-only",
    desktopLabel: DESKTOP_LABEL,
    permission: { financial: ["read"] },
  }),
  getMarginDashboards: endpoint({
    method: "get",
    path: "/api/finance/margin-dashboards",
    response: marginDashboardsSchema,
    failure: uiText("Erro ao carregar painel de margens"),
    policy: "cloud-only",
    desktopLabel: DESKTOP_LABEL,
    permission: { financial: ["read"] },
  }),
} as const satisfies EndpointGroup;
