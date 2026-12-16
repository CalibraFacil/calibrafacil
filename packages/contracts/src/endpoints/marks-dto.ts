import { z } from "zod";
import {
  MARK_ACCOUNTABILITY_STATUSES,
  MARK_ENTRY_ACTIONS,
  MARK_FOUND_CONDITIONS,
  MARK_HANDOVER_METHODS,
  MARK_NOTICE_KINDS,
  MARK_NOTICE_STATUSES,
  MARK_NUMBER_MISSING_REASONS,
  MARK_STATUSES,
  MARK_TRACKINGS,
  SUPPLY_MODELS,
} from "@calibra-facil/shared/marks";
import {
  MARK_NUMBER_SCHEMES,
  MARK_TYPE_IDS,
} from "@calibra-facil/shared/country/mark-ids";
import { LEGAL_METROLOGY_AUTHORIZATION_KINDS } from "@calibra-facil/shared/country/types";
import { nullableNumber, nullableString } from "../common";
import { jobLinkSchema, markAuthorizationSchema } from "./marks-shared";

const markTypeSchema = z.enum(MARK_TYPE_IDS);
const markStatusSchema = z.enum(MARK_STATUSES);
const supplyModelSchema = z.enum(SUPPLY_MODELS);
const authorizationKindSchema = z.enum(LEGAL_METROLOGY_AUTHORIZATION_KINDS);
const accountabilityStatusSchema = z.enum(MARK_ACCOUNTABILITY_STATUSES);
const noticeStatusSchema = z.enum(MARK_NOTICE_STATUSES);

const markStockSchema = z.object({
  authorizationId: z.number(),
  markType: markTypeSchema,
  supplyModel: supplyModelSchema.nullable(),
  available: z.number(),
  withTechnicians: z.number(),
  openLots: z.number(),
  usedLast90Days: z.number(),
  forecast: z.discriminatedUnion("kind", [
    z.object({ kind: z.literal("no_use") }),
    z.object({
      kind: z.literal("too_little_history"),
      used: z.number(),
      minimum: z.number(),
    }),
    z.object({ kind: z.literal("weeks"), weeks: z.number() }),
  ]),
});
export type MarkStockDto = z.infer<typeof markStockSchema>;

const markHolderSchema = z.object({
  userId: z.string(),
  name: z.string(),
  active: z.boolean(),
  counts: z.array(z.object({ markType: markTypeSchema, count: z.number() })),
  nextRepairMark: nullableString,
});
export type MarkHolderDto = z.infer<typeof markHolderSchema>;

const markOverviewSchema = z.object({
  authorizations: z.array(markAuthorizationSchema),
  stock: z.array(markStockSchema),
  holders: z.array(markHolderSchema),
  pending: z.object({
    overdueReports: z.number(),
    dueSoonReports: z.number(),
    firstOverdue: z
      .object({
        id: z.number(),
        publicId: z.string(),
        jobLabel: z.string(),
        customerName: nullableString,
        dueOn: nullableString,
      })
      .nullable(),
    pendingNotices: z.number(),
    firstNotice: z
      .object({
        id: z.number(),
        publicId: z.string(),
        jobLabel: z.string(),
        customerName: nullableString,
      })
      .nullable(),
    spoiledNotSent: z.array(
      z.object({ id: z.number(), displayNumber: z.string() }),
    ),
    heldByFormerMembers: z.number(),
    authorizationsExpiredWithMarks: z.number(),
    returnsDueSoon: z.number(),
  }),
  pendingReportCount: z.number(),
});
export type MarkOverviewDto = z.infer<typeof markOverviewSchema>;

const markLotSummarySchema = z.object({
  id: z.number(),
  publicId: z.string(),
  authorizationId: z.number(),
  markType: markTypeSchema,
  tracking: z.enum(MARK_TRACKINGS),
  numberScheme: z.enum(MARK_NUMBER_SCHEMES).nullable(),
  firstNumber: nullableString,
  lastNumber: nullableString,
  firstDisplay: nullableString,
  lastDisplay: nullableString,
  quantity: z.number(),
  remaining: nullableNumber,
  available: z.number(),
  withTechnicians: z.number(),
  supplyModel: supplyModelSchema,
  receivedOn: z.string(),
});
export type MarkLotSummaryDto = z.infer<typeof markLotSummarySchema>;

const markRowSchema = z.object({
  id: z.number(),
  number: z.string(),
  displayNumber: z.string(),
  status: markStatusSchema,
  holderUserId: nullableString,
  holderName: nullableString,
  heldSince: nullableString,
  closedReason: nullableString,
  closedOn: nullableString,
  sentToAuthorityOn: nullableString,
  appliedJob: jobLinkSchema.nullable(),
});
export type MarkRowDto = z.infer<typeof markRowSchema>;

const markEventSchema = z.object({
  id: z.number(),
  command: z.string(),
  fromStatus: nullableString,
  toStatus: nullableString,
  actorName: nullableString,
  occurredAt: z.string(),
  note: nullableString,
  marks: z
    .object({ first: z.string(), last: z.string(), count: z.number() })
    .nullable(),
});
export type MarkEventDto = z.infer<typeof markEventSchema>;

const markLotDetailSchema = markLotSummarySchema.extend({
  authorityRequestRef: nullableString,
  authorityRequestDate: nullableString,
  authorityRequestQuantity: nullableNumber,
  feeSlipNumber: nullableString,
  feeAmountCents: nullableNumber,
  feePaidOn: nullableString,
  handoverMethod: z.enum(MARK_HANDOVER_METHODS).nullable(),
  handoverOn: nullableString,
  handoverBy: nullableString,
  handoverTrackingCode: nullableString,
  supplierName: nullableString,
  supplierTaxId: nullableString,
  invoiceNumber: nullableString,
  invoiceDate: nullableString,
  invoiceFiledWithAuthorityOn: nullableString,
  packLotCode: nullableString,
  validFrom: nullableString,
  validUntil: nullableString,
  returnDueOn: nullableString,
  receivedByName: nullableString,
  notes: nullableString,
  attachments: z.array(
    z.object({ id: z.number(), role: z.string(), filename: z.string() }),
  ),
  marks: z.array(markRowSchema),
  events: z.array(markEventSchema),
});
export type MarkLotDetailDto = z.infer<typeof markLotDetailSchema>;

const markDeclarationSchema = z.object({
  command: z.string(),
  on: z.string(),
  reason: nullableString,
  policeReportNumber: nullableString,
  laboratoryName: z.string(),
  authorizationNumber: nullableString,
  marks: z.array(
    z.object({
      markType: markTypeSchema,
      displayNumber: z.string(),
      reason: nullableString,
    }),
  ),
});
export type MarkDeclarationDto = z.infer<typeof markDeclarationSchema>;

const markNoticeSchema = z.object({
  id: z.number(),
  publicId: z.string(),
  kind: z.enum(MARK_NOTICE_KINDS),
  status: noticeStatusSchema,
  entryId: z.number(),
  channel: nullableString,
  communicatedOn: nullableString,
  communicatedByName: nullableString,
  dismissReason: nullableString,
  createdAt: z.string(),
  job: jobLinkSchema,
  customerName: nullableString,
  assetLabel: nullableString,
  markType: markTypeSchema,
  numberText: nullableString,
  foundCondition: z.enum(MARK_FOUND_CONDITIONS).nullable(),
  photoAttachmentIds: z.array(z.number()),
});
export type MarkNoticeDto = z.infer<typeof markNoticeSchema>;

const markAccountabilityItemSchema = z.object({
  id: z.number(),
  publicId: z.string(),
  status: accountabilityStatusSchema,
  serviceDate: z.string(),
  dueOn: nullableString,
  overdue: z.boolean(),
  job: jobLinkSchema,
  customerName: nullableString,
  assetLabel: nullableString,
  reportedAt: nullableString,
  reportedByName: nullableString,
  authorityRef: nullableString,
  unavailableNotedAt: nullableString,
});
export type MarkAccountabilityItemDto = z.infer<
  typeof markAccountabilityItemSchema
>;

const markAccountabilityFieldSchema = z.object({
  key: z.string(),
  value: nullableString,
  authorityWord: nullableString,
});

const markAccountabilityDetailSchema = markAccountabilityItemSchema.extend({
  authorizationKind: authorizationKindSchema.nullable(),
  servicePerformed: z.boolean(),
  noSealRemovedDeclared: z.boolean(),
  waiveReason: nullableString,
  unavailableNote: nullableString,
  fields: z.array(markAccountabilityFieldSchema),
  seals: z.array(
    z.object({
      action: z.enum(MARK_ENTRY_ACTIONS),
      markType: markTypeSchema,
      number: nullableString,
      missingReason: z.enum(MARK_NUMBER_MISSING_REASONS).nullable(),
      sealingPoint: nullableString,
    }),
  ),
  events: z.array(markEventSchema),
});
export type MarkAccountabilityDetailDto = z.infer<
  typeof markAccountabilityDetailSchema
>;
