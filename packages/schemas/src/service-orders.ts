import { uiText } from "@calibra-facil/shared/ui-text";
import {
  SERVICE_ORDER_CLOSING_REASONS,
  SERVICE_ORDER_DELIVERY_METHODS,
  SERVICE_ORDER_EXECUTION_RESULTS,
  SERVICE_ORDER_INTAKE_TYPES,
  SERVICE_ORDER_ITEM_TYPES,
  SERVICE_ORDER_MANUAL_APPROVAL_EVIDENCE_TYPES,
  SERVICE_ORDER_PRIORITIES,
  SERVICE_ORDER_RECOMMENDED_ACTIONS,
  SERVICE_ORDER_STATUSES,
} from "@calibra-facil/shared/service-orders";
import { quoteLinesProblem } from "@calibra-facil/shared/quote-optionals";
import { z } from "zod";
import { calendarDayInputSchema } from "./calendar-day";
import { queryFlag } from "./query-flag";
const nullableText = z.string().trim().max(5000).optional().nullable();
const moneyCents = z.coerce.number().int().min(0).max(999999999);
const signedMoneyCents = z.coerce.number().int().min(-999999999).max(999999999);
const positiveQuantity = z.coerce.number().positive().max(999999);

export const ServiceOrderStatusSchema = z.enum(SERVICE_ORDER_STATUSES);
export const ServiceOrderPrioritySchema = z.enum(SERVICE_ORDER_PRIORITIES);
const ServiceOrderIntakeTypeSchema = z.enum(SERVICE_ORDER_INTAKE_TYPES);
const ServiceOrderDeliveryMethodSchema = z.enum(SERVICE_ORDER_DELIVERY_METHODS);
const ServiceOrderClosingReasonSchema = z.enum(SERVICE_ORDER_CLOSING_REASONS);
const ServiceOrderRecommendedActionSchema = z.enum(
  SERVICE_ORDER_RECOMMENDED_ACTIONS,
);
const ServiceOrderItemTypeSchema = z.enum(SERVICE_ORDER_ITEM_TYPES);
const ServiceOrderExecutionResultSchema = z.enum(
  SERVICE_ORDER_EXECUTION_RESULTS,
);
const ServiceOrderManualApprovalEvidenceTypeSchema = z.enum(
  SERVICE_ORDER_MANUAL_APPROVAL_EVIDENCE_TYPES,
);

const ServiceOrderSignatureDataSchema = z.object({
  signerName: z.string().trim().min(1).max(160),
  signedAt: z.string().datetime().optional(),
  dataUrl: z.string().trim().min(1).max(500000),
});

const ServiceOrderAssetSnapshotInputSchema = z.object({
  observedIdentification: z.string().trim().max(500).optional(),
  photos: z.array(z.string().trim().min(1).max(2048)).default([]),
});

const ServiceOrderInputBaseSchema = z.object({
  customerId: z.coerce.number().int().positive(),
  clientContactId: z.coerce.number().int().positive().optional().nullable(),
  clientContactSnapshot: z.record(z.string(), z.unknown()).optional(),
  assetId: z.coerce.number().int().positive(),
  intakeType: ServiceOrderIntakeTypeSchema.default("counter"),
  isExternalService: z.boolean().optional().default(false),
  sourceServiceOrderId: z.coerce
    .number()
    .int()
    .positive()
    .optional()
    .nullable(),
  priority: ServiceOrderPrioritySchema.default("normal"),
  responsibleTechnicianId: z.string().trim().min(1).optional().nullable(),
  claimedDefect: z.string().trim().min(1).max(5000),
  intakeCondition: z.string().trim().min(1).max(5000),
  accessories: z.string().trim().max(5000).optional().nullable(),
  removedSealingMarkNumber: z.string().trim().max(120).optional().nullable(),
  affixedSealingMarkNumber: z.string().trim().max(120).optional().nullable(),
  inmetroRepairMarkNumber: z.string().trim().max(120).optional().nullable(),
  invoiceRemittanceNumber: z.string().trim().max(120).optional().nullable(),
  invoiceRemittanceKey: z.string().trim().max(80).optional().nullable(),
  invoiceRemittanceIssuedAt: calendarDayInputSchema.optional().nullable(),
  carrierName: z.string().trim().max(200).optional().nullable(),
  carrierDocument: z.string().trim().max(80).optional().nullable(),
  thirdPartyName: z.string().trim().max(200).optional().nullable(),
  thirdPartyDocument: z.string().trim().max(80).optional().nullable(),
  thirdPartyPhone: z.string().trim().max(80).optional().nullable(),
  deliveryMethod: ServiceOrderDeliveryMethodSchema.default("pickup_at_lab"),
  internalNotes: nullableText,
  clientVisibleNotes: nullableText,
  evaluationFeeCents: moneyCents.default(0),
  warrantyUntil: calendarDayInputSchema.optional().nullable(),
  warrantyTerms: nullableText,
  serviceStartedAt: z.string().datetime().optional().nullable(),
  assetSnapshot: ServiceOrderAssetSnapshotInputSchema.optional(),
  signatureData: ServiceOrderSignatureDataSchema.optional().nullable(),
});

export const CreateServiceOrderSchema = ServiceOrderInputBaseSchema.superRefine(
  (input, ctx) => {
    if (input.intakeType === "warranty_return" && !input.sourceServiceOrderId) {
      ctx.addIssue({
        code: "custom",
        path: ["sourceServiceOrderId"],
        message: uiText("OS de garantia deve referenciar a OS de origem"),
      });
    }
  },
);

export const UpdateServiceOrderSchema = ServiceOrderInputBaseSchema.omit({
  customerId: true,
  assetId: true,
  assetSnapshot: true,
  signatureData: true,
})
  .partial()
  .extend({
    status: ServiceOrderStatusSchema.optional(),
  });

export const ListServiceOrdersQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  query: z.string().trim().optional(),
  status: ServiceOrderStatusSchema.optional(),
  customerId: z.coerce.number().int().positive().optional(),
  assetId: z.coerce.number().int().positive().optional(),
  technicianId: z.string().trim().optional(),
  unitId: z.coerce.number().int().positive().optional(),
  warranty: queryFlag.optional(),
  awaitingApproval: queryFlag.optional(),
  readyForPickup: queryFlag.optional(),
  overdue: queryFlag.optional(),
});

export const AssignServiceOrderTechnicianSchema = z.object({
  technicianId: z.string().trim().min(1, uiText("Técnico é obrigatório")),
});

export const CreateServiceOrderEvaluationSchema = z.object({
  technicianId: z.string().trim().min(1).optional(),
  diagnosis: z.string().trim().min(1).max(10000),
  detectedIssues: z.string().trim().max(10000).optional().nullable(),
  recommendedAction: ServiceOrderRecommendedActionSchema,
  requiresQuote: z.boolean().default(true),
  requiresClientApproval: z.boolean().default(true),
  calibrationRecommended: z.boolean().default(false),
  photos: z.array(z.string().trim().min(1).max(2048)).default([]),
  internalNotes: nullableText,
  clientVisibleNotes: nullableText,
});

export const UpdateServiceOrderEvaluationSchema =
  CreateServiceOrderEvaluationSchema.partial().extend({
    revisionReason: z.string().trim().min(1).max(2000).optional(),
  });

const ServiceOrderPricedItemSchema = z.object({
  id: z.number().int().positive().optional(),
  type: ServiceOrderItemTypeSchema,
  description: z.string().trim().min(1).max(500),
  materialId: z.number().int().positive().optional().nullable(),
  quantity: positiveQuantity,
  unit: z.string().trim().min(1).max(32).default("un"),
  unitCostCents: moneyCents.optional(),
  unitPriceCents: signedMoneyCents,
  taxable: z.boolean().default(true),
  warrantyCovered: z.boolean().default(false),
  warrantyUntil: calendarDayInputSchema.optional().nullable(),
  warrantyTerms: nullableText,
  notes: nullableText,
});

const ServiceOrderQuoteItemInputSchema = ServiceOrderPricedItemSchema.extend({
  optional: z.boolean().default(false),
});

const QUOTE_LINES_PROBLEM_MESSAGES = {
  no_required_line: uiText(
    "O orçamento precisa de ao menos um item que não seja opcional.",
  ),
  optional_not_allowed: uiText(
    "Só peças, serviços e serviços externos podem ser opcionais.",
  ),
} as const;

function refineQuoteLines(
  items: ReadonlyArray<z.infer<typeof ServiceOrderQuoteItemInputSchema>>,
  ctx: z.RefinementCtx,
) {
  const problem = quoteLinesProblem(items);
  if (problem) {
    ctx.addIssue({
      code: "custom",
      path: ["items"],
      message: QUOTE_LINES_PROBLEM_MESSAGES[problem],
    });
  }
}

const ServiceOrderQuoteFieldsSchema = z.object({
  validUntil: z.string().datetime().optional().nullable(),
  paymentTerms: z.string().trim().max(1000).optional().nullable(),
  deliveryEstimate: z.string().trim().max(500).optional().nullable(),
  warrantyTerms: nullableText,
  clientMessage: nullableText,
  internalNotes: nullableText,
  items: z.array(ServiceOrderQuoteItemInputSchema).min(1),
});

export const CreateServiceOrderQuoteSchema =
  ServiceOrderQuoteFieldsSchema.superRefine((value, ctx) =>
    refineQuoteLines(value.items, ctx),
  );

export const UpdateServiceOrderQuoteDraftSchema =
  ServiceOrderQuoteFieldsSchema.partial()
    .extend({
      items: z.array(ServiceOrderQuoteItemInputSchema).optional(),
    })
    .superRefine((value, ctx) => {
      if (value.items) refineQuoteLines(value.items, ctx);
    });

const OptionalItemIdsSchema = z
  .array(z.number().int().positive())
  .max(500)
  .default([]);

export const SendServiceOrderQuoteSchema = z.object({
  clientMessage: nullableText,
  expiresAt: z.string().datetime().optional().nullable(),
});

export const ApproveServiceOrderQuoteManuallySchema = z.object({
  approvedByName: z.string().trim().min(1).max(160),
  approvedAt: z.string().datetime().optional(),
  manualApprovalEvidenceType: ServiceOrderManualApprovalEvidenceTypeSchema,
  manualApprovalEvidenceText: z.string().trim().min(3).max(5000),
  optionalItemIds: OptionalItemIdsSchema,
});

export const RejectServiceOrderQuoteManuallySchema = z.object({
  rejectionReason: z.string().trim().min(1).max(5000),
});

export const ApproveServiceOrderQuotePortalSchema = z.object({
  acceptedTerms: z.boolean().default(true),
  optionalItemIds: OptionalItemIdsSchema,
});

export const RejectServiceOrderQuotePortalSchema = z.object({
  rejectionReason: z.string().trim().max(5000).optional().nullable(),
});

export const RedeemServiceOrderAccessCodeSchema = z.object({
  code: z.string().trim().min(1).max(32),
});

export const RedeemServiceOrderAccessCodeResponseSchema = z.object({
  data: z.object({
    token: z.string().min(16),
    accessUrl: z.string().url(),
  }),
});

export const PublicServiceOrderAccessViewSchema = z.object({
  serviceOrderNumber: z.string(),
  currency: z.string().optional(),
  status: z.string(),
  statusLabel: z.string().optional(),
  openedAt: z.string().nullable().optional(),
  claimedDefect: z.string().nullable().optional(),
  assetSnapshot: z
    .object({
      assetName: z.string().nullable().optional(),
      manufacturer: z.string().nullable().optional(),
      model: z.string().nullable().optional(),
      serialNumber: z.string().nullable().optional(),
      inventoryCode: z.string().nullable().optional(),
      displaySpecs: z
        .array(z.object({ label: z.string(), value: z.string() }))
        .nullable()
        .optional(),
    })
    .nullable()
    .optional(),
  evaluations: z
    .array(
      z.object({
        id: z.number(),
        diagnosis: z.string().nullable().optional(),
        clientVisibleNotes: z.string().nullable().optional(),
        evaluatedAt: z.string().nullable().optional(),
      }),
    )
    .default([]),
  quotes: z
    .array(
      z.object({
        id: z.number(),
        quoteNumber: z.string(),
        version: z.number(),
        status: z.string(),
        totalCents: z.number(),
        approvedOptionalItemIds: z.array(z.number()).default([]),
        validUntil: z.string().nullable().optional(),
        clientMessage: z.string().nullable().optional(),
        warrantyTerms: z.string().nullable().optional(),
        items: z
          .array(
            z.object({
              id: z.number(),
              type: z.string().optional(),
              optional: z.boolean().default(false),
              code: z.string().nullable().optional(),
              description: z.string(),
              quantity: z.union([z.string(), z.number()]).optional(),
              unit: z.string().nullable().optional(),
              unitPriceCents: z.number(),
              totalPriceCents: z.number(),
            }),
          )
          .default([]),
      }),
    )
    .default([]),
});

export type PublicServiceOrderAccessView = z.infer<
  typeof PublicServiceOrderAccessViewSchema
>;

export const StartServiceOrderExecutionSchema = z.object({
  notes: nullableText,
});

export const UpdateServiceOrderExecutionSchema = z.object({
  servicePerformed: nullableText,
  partsUsedSummary: nullableText,
  technicalNotes: nullableText,
  calibrationRequiredAfterRepair: z.boolean().optional(),
  result: ServiceOrderExecutionResultSchema.optional(),
  items: z.array(ServiceOrderPricedItemSchema).optional(),
});

export const FinishServiceOrderExecutionSchema =
  UpdateServiceOrderExecutionSchema.extend({
    servicePerformed: z.string().trim().min(1).max(10000),
    result: ServiceOrderExecutionResultSchema,
  });

export const DeliverServiceOrderSchema = z.object({
  deliveryMethod: ServiceOrderDeliveryMethodSchema,
  deliveredToName: z.string().trim().min(1).max(200),
  deliveredToDocument: z.string().trim().max(80).optional().nullable(),
  deliveryNotes: nullableText,
  inmetroRepairMarkNumber: z.string().trim().max(120).optional().nullable(),
});

export const UpdateServiceOrderRepairMarkSchema = z.object({
  inmetroRepairMarkNumber: z.string().trim().max(120).optional().nullable(),
  inmetroRepairMarkIssuedAt: z.string().datetime().optional().nullable(),
  inmetroRepairMarkAppliedAt: z.string().datetime().optional().nullable(),
  inmetroRepairMarkNotes: nullableText,
});

export const IssueServiceOrderDeliveryDocumentSchema = z.object({
  technicianSignatureData:
    ServiceOrderSignatureDataSchema.optional().nullable(),
  clientSignatureData: ServiceOrderSignatureDataSchema.optional().nullable(),
});

export const CloseServiceOrderSchema = z.object({
  closingReason: ServiceOrderClosingReasonSchema,
  notes: nullableText,
  createBillingDocument: z.boolean().default(false),
  dueDate: calendarDayInputSchema.optional(),
});

export const CancelServiceOrderSchema = z.object({
  reason: z.string().trim().min(3).max(5000),
});

export const ReopenServiceOrderSchema = z.object({
  reason: z.string().trim().min(3).max(5000),
});

export const UpdateServiceOrderSettingsSchema = z.object({
  numberingTemplate: z
    .string()
    .trim()
    .min(1)
    .max(120)
    .default("OS-{YYYY}-{SEQ}"),
  numberingScope: z.enum(["organization", "unit"]).default("unit"),
  nextNumber: z.coerce.number().int().min(1).optional(),
  defaultIntakeTerms: nullableText,
  defaultQuoteTerms: nullableText,
  requirePhotoOnIntake: z.boolean().default(false),
  requireInvoiceOrJustification: z.boolean().default(false),
  allowPublicQuoteApproval: z.boolean().default(true),
  requirePortalLoginForApproval: z.boolean().default(false),
  autoEmailOnOpen: z.boolean().default(true),
  autoEmailOnQuoteSent: z.boolean().default(true),
  autoEmailOnReady: z.boolean().default(true),
  autoEmailOnClose: z.boolean().default(false),
  showValuesInPortal: z.boolean().default(true),
  defaultQuoteValidityDays: z.coerce.number().int().min(1).max(365).default(15),
  defaultWarrantyTerms: nullableText,
});
