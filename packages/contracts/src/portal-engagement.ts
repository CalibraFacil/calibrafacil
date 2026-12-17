import { CALIBRATION_REQUEST_STATUSES } from "@calibra-facil/schemas/machines/calibration-request";
import { NOTIFICATION_STATUSES } from "@calibra-facil/schemas/machines/tenancy";
import { OOT_NOTIFICATION_STATUSES } from "@calibra-facil/schemas/machines/quality";
import {
  VISIT_RESCHEDULE_REQUEST_STATUSES,
  VISIT_STATUSES,
} from "@calibra-facil/schemas/machines/visits";
import { CalibrationRequestDeliveryMethodSchema } from "@calibra-facil/schemas/calibration-request-input";
import {
  DigestFrequencySchema,
  NotificationPrioritySchema,
} from "@calibra-facil/schemas/notification-preferences";
import { VisitReschedulePreferredPeriodSchema } from "@calibra-facil/schemas/visit-reschedule";
import { AddressSchema } from "@calibra-facil/schemas/address";
import { ServiceOrderStatusSchema } from "@calibra-facil/schemas/service-orders";
import { z } from "zod";

import { nullableNumber, nullableString, paginationSchema } from "./common";
import { portalNotificationContentSchema } from "./notification-content";

const portalNotificationItemSchema = z.object({
  id: z.number(),
  type: z.string(),
  priority: NotificationPrioritySchema,
  status: z.enum(NOTIFICATION_STATUSES),
  content: portalNotificationContentSchema,
  actionUrl: nullableString,
  createdAt: z.string(),
  readAt: nullableString,
});

export const portalNotificationFeedResponseSchema = z.object({
  data: z.array(portalNotificationItemSchema),
  nextCursor: nullableNumber,
});
export type PortalNotificationFeedResponse = z.infer<
  typeof portalNotificationFeedResponseSchema
>;

export const portalNotificationCountResponseSchema = z.object({
  count: z.number(),
});
export type PortalNotificationCountResponse = z.infer<
  typeof portalNotificationCountResponseSchema
>;

export const portalNotificationMarkReadResponseSchema = z.object({
  updatedIds: z.array(z.number()),
});
export type PortalNotificationMarkReadResponse = z.infer<
  typeof portalNotificationMarkReadResponseSchema
>;

const notificationChannelsSchema = z.object({
  inApp: z.boolean(),
  email: z.boolean(),
});

export const portalNotificationPreferencesResponseSchema = z.object({
  digestFrequency: DigestFrequencySchema,
  emailEnabled: z.boolean(),
  preferences: z.record(z.string(), notificationChannelsSchema),
});
export type PortalNotificationPreferencesResponse = z.infer<
  typeof portalNotificationPreferencesResponseSchema
>;

const portalOotNotificationSchema = z.object({
  id: z.string(),
  ncNumber: z.string(),
  certificateNumber: nullableString,
  affectedScope: nullableString,
  status: z.enum(OOT_NOTIFICATION_STATUSES),
  sentAt: nullableString,
  acknowledgedAt: nullableString,
  acknowledgedVia: z.enum(["email_link", "portal_link", "manual"]).nullable(),
  createdAt: z.string(),
  assetName: nullableString,
  assetTag: nullableString,
  unitName: nullableString,
});

export const portalOotNotificationsResponseSchema = z.object({
  data: z.array(portalOotNotificationSchema),
  counts: z.object({ total: z.number(), pending: z.number() }),
});
export type PortalOotNotificationsResponse = z.infer<
  typeof portalOotNotificationsResponseSchema
>;

export const portalOotAcknowledgeResponseSchema = z.object({
  message: z.string(),
});
export type PortalOotAcknowledgeResponse = z.infer<
  typeof portalOotAcknowledgeResponseSchema
>;

const visitStatusSchema = z.enum(VISIT_STATUSES);

const rescheduleRequestSchema = z.object({
  id: z.number(),
  status: z.enum(VISIT_RESCHEDULE_REQUEST_STATUSES),
  reason: nullableString,
  preferredWindows: z.array(
    z.object({
      date: z.string(),
      period: VisitReschedulePreferredPeriodSchema,
      note: z.string().optional(),
    }),
  ),
  resolutionNote: nullableString,
  createdAt: z.string(),
  resolvedAt: nullableString,
});

export const portalVisitSchema = z.object({
  id: z.number(),
  status: visitStatusSchema,
  scheduledAt: nullableString,
  scheduledEndAt: nullableString,
  address: AddressSchema.nullable(),
  customerName: z.string(),
  technicianName: nullableString,
  sourceRequestId: nullableNumber,
  sourceRequestPublicId: nullableString,
  cancelReason: nullableString,
  assetCount: z.number(),
  customerConfirmedAt: nullableString,
  rescheduleRequest: rescheduleRequestSchema.nullable(),
});
export type PortalVisit = z.infer<typeof portalVisitSchema>;

export const portalVisitsResponseSchema = z.object({
  data: z.array(portalVisitSchema),
});
export type PortalVisitsResponse = z.infer<typeof portalVisitsResponseSchema>;

export const portalVisitConfirmResponseSchema = z.object({
  ok: z.literal(true),
  customerConfirmedAt: z.string(),
});
export type PortalVisitConfirmResponse = z.infer<
  typeof portalVisitConfirmResponseSchema
>;

export const portalVisitRescheduleResponseSchema = z.object({
  ok: z.literal(true),
  requestId: z.number(),
});
export type PortalVisitRescheduleResponse = z.infer<
  typeof portalVisitRescheduleResponseSchema
>;

const portalRequestStatusValueSchema = z.enum(CALIBRATION_REQUEST_STATUSES);

const portalRequestListItemSchema = z.object({
  id: z.number(),
  publicId: z.string(),
  status: portalRequestStatusValueSchema,
  observations: nullableString,
  requestedDueDate: nullableString,
  submittedAt: z.string(),
  reviewedAt: nullableString,
  approvedAt: nullableString,
  convertedAt: nullableString,
  customerName: z.string(),
  itemCount: z.number(),
});

export const portalRequestsResponseSchema = z.object({
  data: z.array(portalRequestListItemSchema),
  pagination: paginationSchema,
});
export type PortalRequestsResponse = z.infer<
  typeof portalRequestsResponseSchema
>;

export const portalRequestDetailSchema = z.object({
  id: z.number(),
  publicId: z.string(),
  status: portalRequestStatusValueSchema,
  observations: nullableString,
  requestedDueDate: nullableString,
  deliveryMethod: CalibrationRequestDeliveryMethodSchema,
  invoiceRemittanceNumber: nullableString,
  invoiceRemittanceKey: nullableString,
  invoiceRemittanceIssuedAt: nullableString,
  carrierName: nullableString,
  onsiteAddress: AddressSchema.nullable(),
  preferredVisitDate: nullableString,
  visit: z
    .object({
      status: visitStatusSchema,
      scheduledAt: nullableString,
      technicianName: nullableString,
    })
    .nullable(),
  submittedAt: z.string(),
  reviewedAt: nullableString,
  approvedAt: nullableString,
  rejectedAt: nullableString,
  rejectionReason: nullableString,
  convertedAt: nullableString,
  customerName: z.string(),
  items: z.array(
    z.object({
      id: z.number(),
      assetId: z.number(),
      assetName: z.string(),
      assetTag: z.string(),
      assetSerialNumber: z.string(),
      assetManufacturer: nullableString,
      assetModel: nullableString,
      assetTypeName: nullableString,
      assetTypeSlug: nullableString,
      convertedJobId: nullableNumber,
      convertedJobCode: nullableString,
      convertedJobStatus: nullableString,
      convertedServiceName: nullableString,
    }),
  ),
});
export type PortalRequestDetail = z.infer<typeof portalRequestDetailSchema>;

export const portalRequestBatchResponseSchema = z.object({
  created: z.array(
    z.object({
      id: z.number(),
      publicId: z.string(),
      status: portalRequestStatusValueSchema,
      customerId: z.number(),
      unitId: z.number().nullable().optional(),
      itemCount: z.number(),
    }),
  ),
});
export type PortalRequestBatchResponse = z.infer<
  typeof portalRequestBatchResponseSchema
>;

const serviceOrderStatusValueSchema = z.string();

const portalServiceOrderListItemSchema = z.object({
  id: z.number(),
  publicId: z.string(),
  serviceOrderNumber: z.string(),
  status: ServiceOrderStatusSchema,
  statusLabel: z.string(),
  openedAt: z.string(),
  readyAt: nullableString,
  assetName: z.string(),
  assetSerialNumber: nullableString,
});

export const portalServiceOrdersResponseSchema = z.object({
  data: z.array(portalServiceOrderListItemSchema),
  pagination: paginationSchema,
});
export type PortalServiceOrdersResponse = z.infer<
  typeof portalServiceOrdersResponseSchema
>;

const portalQuoteItemSchema = z.object({
  id: z.number(),
  type: z.string(),
  description: z.string(),
  quantity: z.union([z.string(), z.number()]),
  unit: z.string(),
  unitPriceCents: z.number(),
  totalPriceCents: z.number(),
  warrantyCovered: z.boolean(),
  optional: z.boolean().optional(),
});

const portalOrderDocumentSchema = z.object({
  id: z.number(),
  documentNumber: z.string(),
  version: z.number(),
  pdfR2Key: nullableString,
});

export const portalServiceOrderDetailSchema = z.object({
  id: z.number(),
  serviceOrderNumber: z.string(),
  currency: z.string().optional(),
  status: serviceOrderStatusValueSchema,
  openedAt: z.string(),
  evaluatedAt: nullableString.optional(),
  repairStartedAt: nullableString.optional(),
  repairFinishedAt: nullableString.optional(),
  readyAt: nullableString.optional(),
  deliveredAt: nullableString.optional(),
  deliveredToName: nullableString.optional(),
  deliveryNotes: nullableString.optional(),
  claimedDefect: nullableString,
  intakeCondition: nullableString,
  accessories: nullableString,
  clientVisibleNotes: nullableString,
  markNumbers: z
    .object({
      repair: z.array(z.string()),
      appliedSealing: z.array(z.string()),
      removedSealing: z.array(z.string()),
    })
    .optional(),
  warrantyUntil: nullableString.optional(),
  warrantyTerms: nullableString.optional(),
  assetSnapshot: z
    .object({
      assetName: nullableString.optional(),
      assetType: nullableString.optional(),
      assetTypeSlug: nullableString.optional(),
      manufacturer: nullableString.optional(),
      model: nullableString.optional(),
      serialNumber: nullableString.optional(),
      patrimonyNumber: nullableString.optional(),
    })
    .nullable()
    .optional(),
  intakeDocuments: z.array(portalOrderDocumentSchema).optional(),
  deliveryDocuments: z.array(portalOrderDocumentSchema).optional(),
  certificateLinks: z
    .array(
      z.object({
        id: z.number(),
        certificateJobId: z.number(),
        jobId: nullableString.optional(),
      }),
    )
    .optional(),
  events: z
    .array(
      z.object({
        id: z.number(),
        eventType: z.string(),
        createdAt: z.string(),
      }),
    )
    .optional(),
  evaluations: z
    .array(
      z.object({
        id: z.number(),
        diagnosis: nullableString,
        detectedIssues: nullableString,
        clientVisibleNotes: nullableString,
        evaluatedAt: nullableString,
      }),
    )
    .optional(),
  execution: z
    .object({
      id: z.number(),
      startedAt: nullableString,
      finishedAt: nullableString,
      servicePerformed: nullableString,
      partsUsedSummary: nullableString,
      technicalNotes: nullableString,
      result: nullableString,
      calibrationRequiredAfterRepair: z.boolean().optional(),
      items: z
        .array(
          z.object({
            id: z.number(),
            type: z.string(),
            description: z.string(),
            quantity: z.union([z.string(), z.number()]),
            unit: z.string(),
            unitPriceCents: z.number(),
            totalPriceCents: z.number(),
          }),
        )
        .optional(),
    })
    .nullable()
    .optional(),
  quotes: z
    .array(
      z.object({
        id: z.number(),
        quoteNumber: z.string(),
        version: z.number(),
        status: z.string(),
        totalCents: z.number(),
        validUntil: nullableString,
        clientMessage: nullableString,
        warrantyTerms: nullableString,
        approvedOptionalItemIds: z.array(z.number()).optional(),
        items: z.array(portalQuoteItemSchema).optional(),
      }),
    )
    .optional(),
});
export type PortalServiceOrderDetail = z.infer<
  typeof portalServiceOrderDetailSchema
>;

export const portalServiceOrderDetailResponseSchema = z.object({
  data: portalServiceOrderDetailSchema,
});
export type PortalServiceOrderDetailResponse = z.infer<
  typeof portalServiceOrderDetailResponseSchema
>;

export const portalFinancialSummarySchema = z.object({
  state: z
    .enum(["INVOICE_AVAILABLE", "PAYMENT_PENDING", "PAID", "OVERDUE"])
    .nullable(),
  visible: z.boolean(),
  dueDate: nullableString,
  paidAt: nullableString,
  openAmountCents: z.number(),
  overdueAmountCents: z.number(),
  currency: z.string().optional(),
  lastUpdatedAt: nullableString,
  freshness: z.enum(["fresh", "stale", "unknown"]),
  documents: z.array(
    z.object({
      kind: z.enum(["invoice", "fiscal_document", "receipt"]),
      label: z.string(),
      availableAt: nullableString,
      href: nullableString,
    }),
  ),
});
export type PortalFinancialSummary = z.infer<
  typeof portalFinancialSummarySchema
>;

export const portalFinancialSummaryResponseSchema = z.object({
  data: portalFinancialSummarySchema,
});
export type PortalFinancialSummaryResponse = z.infer<
  typeof portalFinancialSummaryResponseSchema
>;

export const portalServiceOrderNfseSchema = z.object({
  publicId: z.string(),
  nfseNumber: nullableString,
  accessKey: z.string(),
  issuedAt: nullableString,
  serviceAmountCents: z.number().nullable(),
  xmlUrl: nullableString,
  pdfUrl: nullableString,
  consultUrl: nullableString,
});
export type PortalServiceOrderNfse = z.infer<
  typeof portalServiceOrderNfseSchema
>;

export const portalServiceOrderNfseResponseSchema = z.object({
  data: z.array(portalServiceOrderNfseSchema),
});
export type PortalServiceOrderNfseResponse = z.infer<
  typeof portalServiceOrderNfseResponseSchema
>;

export const portalQuoteDecisionResponseSchema = z.object({
  ok: z.literal(true),
});
export type PortalQuoteDecisionResponse = z.infer<
  typeof portalQuoteDecisionResponseSchema
>;
