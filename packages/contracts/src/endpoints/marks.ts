import { uiText } from "@calibra-facil/shared/ui-text";
import { z } from "zod";
import {
  MARK_ACCOUNTABILITY_STATUSES,
  MARK_CONTROL_STUB_PLACES,
  MARK_DELIVERY_WARNINGS,
  MARK_ENTRY_ACTIONS,
  MARK_ENTRY_ORIGINS,
  MARK_ENTRY_SOURCES,
  MARK_FOUND_CONDITIONS,
  MARK_HANDOVER_METHODS,
  MARK_NOTICE_KINDS,
  MARK_NOTICE_STATUSES,
  MARK_NUMBER_MISSING_REASONS,
  MARK_SEALING_POINT_SOURCES,
  MARK_STATUSES,
  MARK_TRACKINGS,
  SUPPLY_MODELS,
} from "@calibra-facil/shared/marks";
import {
  MARK_NUMBER_SCHEMES,
  MARK_TYPE_IDS,
} from "@calibra-facil/shared/country/marks";
import { LEGAL_METROLOGY_AUTHORIZATION_KINDS } from "@calibra-facil/shared/country/types";
import {
  CloseMarksInputSchema,
  CollectMarksInputSchema,
  DistributeMarksInputSchema,
  MarkAccountabilityExportQuerySchema,
  MarkAccountabilityReasonInputSchema,
  MarkAccountabilityReportedInputSchema,
  MarkAccountabilityUnavailableInputSchema,
  MarkNoticeCommunicatedInputSchema,
  MarkNoticeDismissInputSchema,
  ReceiveMarkLotInputSchema,
  RecordMarkEntriesInputSchema,
  ReinstateMarksInputSchema,
  RevertMarkEntryInputSchema,
  SealingPointsInputSchema,
} from "@calibra-facil/schemas/marks";
import { nullableNumber, nullableString } from "../common";
import { endpoint, routeId, type EndpointGroup } from "./define";

const markTypeSchema = z.enum(MARK_TYPE_IDS);
const markStatusSchema = z.enum(MARK_STATUSES);
const supplyModelSchema = z.enum(SUPPLY_MODELS);
const authorizationKindSchema = z.enum(LEGAL_METROLOGY_AUTHORIZATION_KINDS);
const accountabilityStatusSchema = z.enum(MARK_ACCOUNTABILITY_STATUSES);
const noticeStatusSchema = z.enum(MARK_NOTICE_STATUSES);

const publicRouteId = z.string().trim().min(1).max(64);

export const markAuthorizationSchema = z.object({
  id: z.number(),
  kind: authorizationKindSchema,
  number: z.string(),
  authority: nullableString,
  validUntil: nullableString,
  markSupply: z.record(z.string(), z.string()),
  sealIdentifiers: z.array(z.string()),
});
export type MarkAuthorizationDto = z.infer<typeof markAuthorizationSchema>;

export const markStockSchema = z.object({
  authorizationId: z.number(),
  markType: markTypeSchema,
  supplyModel: supplyModelSchema.nullable(),
  available: z.number(),
  withTechnicians: z.number(),
  openLots: z.number(),
  usedLast90Days: z.number(),
  weeksLeft: nullableNumber,
});
export type MarkStockDto = z.infer<typeof markStockSchema>;

export const markHolderSchema = z.object({
  userId: z.string(),
  name: z.string(),
  active: z.boolean(),
  counts: z.array(z.object({ markType: markTypeSchema, count: z.number() })),
  nextRepairMark: nullableString,
});
export type MarkHolderDto = z.infer<typeof markHolderSchema>;

export const markOverviewSchema = z.object({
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
    legacySeries: z.array(
      z.object({ authorizationId: z.number(), text: z.string() }),
    ),
  }),
  pendingReportCount: z.number(),
});
export type MarkOverviewDto = z.infer<typeof markOverviewSchema>;

export const markLotSummarySchema = z.object({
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

export const markRowSchema = z.object({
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
  appliedJob: z
    .object({
      kind: z.enum(["service_order", "calibration_job"]),
      publicId: z.string(),
      label: z.string(),
    })
    .nullable(),
});
export type MarkRowDto = z.infer<typeof markRowSchema>;

export const markEventSchema = z.object({
  id: z.number(),
  command: z.string(),
  fromStatus: nullableString,
  toStatus: nullableString,
  actorName: nullableString,
  occurredAt: z.string(),
  note: nullableString,
  markDisplayNumber: nullableString,
});
export type MarkEventDto = z.infer<typeof markEventSchema>;

export const markLotDetailSchema = markLotSummarySchema.extend({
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

export const markDeclarationSchema = z.object({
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

export const markEntrySchema = z.object({
  id: z.number(),
  clientEntryId: z.string(),
  action: z.enum(MARK_ENTRY_ACTIONS),
  origin: z.enum(MARK_ENTRY_ORIGINS),
  markType: markTypeSchema,
  markId: nullableNumber,
  markStatus: markStatusSchema.nullable(),
  numberText: nullableString,
  displayNumber: nullableString,
  numberMissingReason: z.enum(MARK_NUMBER_MISSING_REASONS).nullable(),
  sealingPointId: nullableNumber,
  sealingPointText: nullableString,
  foundCondition: z.enum(MARK_FOUND_CONDITIONS).nullable(),
  irregularitySuspected: z.boolean(),
  controlStubOn: z.enum(MARK_CONTROL_STUB_PLACES).nullable(),
  pendingSupply: z.boolean(),
  performedByUserId: nullableString,
  performedByName: nullableString,
  performedAt: z.string(),
  photoAttachmentId: nullableNumber,
  source: z.enum(MARK_ENTRY_SOURCES),
  revertedAt: nullableString,
});
export type MarkEntryDto = z.infer<typeof markEntrySchema>;

export const sealingPointSchema = z.object({
  id: z.number(),
  code: nullableString,
  label: z.string(),
  position: z.number(),
  source: z.enum(MARK_SEALING_POINT_SOURCES),
});
export type SealingPointDto = z.infer<typeof sealingPointSchema>;

export const heldMarkSchema = z.object({
  id: z.number(),
  markType: markTypeSchema,
  number: z.string(),
  displayNumber: z.string(),
});
export type HeldMarkDto = z.infer<typeof heldMarkSchema>;

export const markNoticeSchema = z.object({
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
  job: z.object({
    kind: z.enum(["service_order", "calibration_job"]),
    publicId: z.string(),
    label: z.string(),
  }),
  customerName: nullableString,
  assetLabel: nullableString,
  markType: markTypeSchema,
  numberText: nullableString,
  foundCondition: z.enum(MARK_FOUND_CONDITIONS).nullable(),
  photoAttachmentIds: z.array(z.number()),
});
export type MarkNoticeDto = z.infer<typeof markNoticeSchema>;

export const jobMarksSchema = z.object({
  applicable: z.boolean(),
  job: z
    .object({
      kind: z.enum(["service_order", "calibration_job"]),
      id: z.number(),
      publicId: z.string(),
      label: z.string(),
    })
    .nullable(),
  authorization: markAuthorizationSchema.nullable(),
  markTypes: z.array(markTypeSchema),
  assetId: nullableNumber,
  modelKey: nullableString,
  modelLabel: nullableString,
  sealingPoints: z.array(sealingPointSchema),
  catalogPoints: z.array(z.object({ code: nullableString, label: z.string() })),
  catalogPlan: z
    .object({
      approvalLabel: z.string(),
      annexLabel: z.string(),
      title: z.string(),
      pdfUrl: nullableString,
      pdfPage: nullableNumber,
    })
    .nullable(),
  pointSuggestions: z.array(z.string()),
  entries: z.array(markEntrySchema),
  heldMarks: z.array(heldMarkSchema),
  noSealRemovedDeclared: z.boolean(),
  servicePerformed: z.boolean(),
  accountability: z
    .object({
      id: z.number(),
      publicId: z.string(),
      status: accountabilityStatusSchema,
      dueOn: nullableString,
    })
    .nullable(),
  notices: z.array(
    z.object({
      id: z.number(),
      publicId: z.string(),
      kind: z.enum(MARK_NOTICE_KINDS),
      status: noticeStatusSchema,
      entryId: z.number(),
    }),
  ),
  deliveryWarnings: z.array(z.enum(MARK_DELIVERY_WARNINGS)),
});
export type JobMarksDto = z.infer<typeof jobMarksSchema>;

export const JobMarksQuerySchema = z
  .object({
    serviceOrderId: z.coerce.number().int().positive().optional(),
    calibrationJobId: z.coerce.number().int().positive().optional(),
  })
  .refine(
    (value) =>
      (value.serviceOrderId === undefined) !==
      (value.calibrationJobId === undefined),
    { message: "serviceOrderId xor calibrationJobId" },
  );

export const markAccountabilityItemSchema = z.object({
  id: z.number(),
  publicId: z.string(),
  status: accountabilityStatusSchema,
  serviceDate: z.string(),
  dueOn: nullableString,
  overdue: z.boolean(),
  job: z.object({
    kind: z.enum(["service_order", "calibration_job"]),
    publicId: z.string(),
    label: z.string(),
  }),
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

export const markAccountabilityFieldSchema = z.object({
  key: z.string(),
  value: nullableString,
  authorityWord: nullableString,
});

export const markAccountabilityDetailSchema =
  markAccountabilityItemSchema.extend({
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

export const ListMarkAccountabilityQuerySchema = z.object({
  status: accountabilityStatusSchema.optional(),
});

export const ListMarkNoticesQuerySchema = z.object({
  status: noticeStatusSchema.optional(),
});

export const ListMarkLotsQuerySchema = z.object({
  markType: markTypeSchema.optional(),
});

export const DeliveryWarningsQuerySchema = z.object({
  serviceOrderId: z.coerce.number().int().positive(),
});

export const markAttachmentSchema = z.object({
  id: z.number(),
  filename: z.string(),
  contentType: z.string(),
  sizeBytes: z.number(),
});
export type MarkAttachmentDto = z.infer<typeof markAttachmentSchema>;

const dataSchema = <TShape extends z.ZodType>(shape: TShape) =>
  z.object({ data: shape });

const DESKTOP_LABEL = "Marcas de reparo e de selagem";
const READ = { mark: ["read"] } as const;

export const markEndpoints = {
  getOverview: endpoint({
    method: "get",
    path: "/api/marks/overview",
    response: dataSchema(markOverviewSchema),
    failure: uiText("Erro ao carregar as marcas"),
    policy: "cloud-only",
    desktopLabel: DESKTOP_LABEL,
    permission: READ,
  }),
  listLots: endpoint({
    method: "get",
    path: "/api/marks/lots",
    query: ListMarkLotsQuerySchema,
    response: dataSchema(z.array(markLotSummarySchema)),
    failure: uiText("Erro ao carregar as cartelas e os pacotes"),
    policy: "cloud-only",
    desktopLabel: DESKTOP_LABEL,
    permission: READ,
  }),
  getLot: endpoint({
    method: "get",
    path: "/api/marks/lots/:id",
    params: z.object({ id: publicRouteId }),
    response: dataSchema(markLotDetailSchema),
    failure: uiText("Erro ao carregar a cartela"),
    policy: "cloud-only",
    desktopLabel: DESKTOP_LABEL,
    permission: READ,
  }),
  receiveLot: endpoint({
    method: "post",
    path: "/api/marks/lots",
    body: ReceiveMarkLotInputSchema,
    response: dataSchema(markLotSummarySchema),
    status: 201,
    failure: uiText("Erro ao receber as marcas"),
    policy: "cloud-only",
    desktopLabel: DESKTOP_LABEL,
    permission: { mark: ["receive"] },
  }),
  distributeMarks: endpoint({
    method: "post",
    path: "/api/marks/distribute",
    body: DistributeMarksInputSchema,
    response: dataSchema(z.object({ moved: z.number() })),
    failure: uiText("Erro ao distribuir as marcas"),
    policy: "cloud-only",
    desktopLabel: DESKTOP_LABEL,
    permission: { mark: ["distribute"] },
  }),
  collectMarks: endpoint({
    method: "post",
    path: "/api/marks/collect",
    body: CollectMarksInputSchema,
    response: dataSchema(z.object({ moved: z.number() })),
    failure: uiText("Erro ao recolher as marcas"),
    policy: "cloud-only",
    desktopLabel: DESKTOP_LABEL,
    permission: { mark: ["distribute"] },
  }),
  closeMarks: endpoint({
    method: "post",
    path: "/api/marks/close",
    body: CloseMarksInputSchema,
    response: dataSchema(markDeclarationSchema),
    failure: uiText("Erro ao registrar as marcas"),
    policy: "cloud-only",
    desktopLabel: DESKTOP_LABEL,
    permission: { mark: ["close"] },
  }),
  reinstateMarks: endpoint({
    method: "post",
    path: "/api/marks/reinstate",
    body: ReinstateMarksInputSchema,
    response: dataSchema(z.object({ moved: z.number() })),
    failure: uiText("Erro ao reativar as marcas"),
    policy: "cloud-only",
    desktopLabel: DESKTOP_LABEL,
    permission: { mark: ["receive"] },
  }),
  listForJob: endpoint({
    method: "get",
    path: "/api/marks/job",
    query: JobMarksQuerySchema,
    response: dataSchema(jobMarksSchema),
    failure: uiText("Erro ao carregar as marcas do serviço"),
    policy: "local-first-read-through-sync",
    permission: READ,
  }),
  recordEntries: endpoint({
    method: "post",
    path: "/api/marks/entries",
    body: RecordMarkEntriesInputSchema,
    response: dataSchema(jobMarksSchema),
    failure: uiText("Erro ao salvar as marcas"),
    policy: "local-command-sync",
    permission: READ,
  }),
  revertEntry: endpoint({
    method: "post",
    path: "/api/marks/entries/:id/revert",
    params: z.object({ id: routeId }),
    body: RevertMarkEntryInputSchema,
    response: dataSchema(jobMarksSchema),
    failure: uiText("Erro ao desfazer a marca aposta"),
    policy: "cloud-only",
    desktopLabel: DESKTOP_LABEL,
    permission: { mark: ["apply"] },
  }),
  saveSealingPoints: endpoint({
    method: "put",
    path: "/api/marks/sealing-points/:assetId",
    params: z.object({ assetId: routeId }),
    body: SealingPointsInputSchema,
    response: dataSchema(z.array(sealingPointSchema)),
    failure: uiText("Erro ao salvar os pontos de selagem"),
    policy: "cloud-only",
    desktopLabel: DESKTOP_LABEL,
    permission: { mark: ["apply"] },
  }),
  getDeliveryWarnings: endpoint({
    method: "get",
    path: "/api/marks/delivery-warnings",
    query: DeliveryWarningsQuerySchema,
    response: dataSchema(
      z.object({
        warnings: z.array(z.enum(MARK_DELIVERY_WARNINGS)),
        dueOn: nullableString,
      }),
    ),
    failure: uiText("Erro ao verificar as marcas da entrega"),
    policy: "cloud-only",
    desktopLabel: DESKTOP_LABEL,
    permission: READ,
  }),
  listAccountability: endpoint({
    method: "get",
    path: "/api/marks/accountability",
    query: ListMarkAccountabilityQuerySchema,
    response: dataSchema(z.array(markAccountabilityItemSchema)),
    failure: uiText("Erro ao carregar a prestação de contas"),
    policy: "cloud-only",
    desktopLabel: DESKTOP_LABEL,
    permission: READ,
  }),
  getAccountability: endpoint({
    method: "get",
    path: "/api/marks/accountability/:id",
    params: z.object({ id: publicRouteId }),
    response: dataSchema(markAccountabilityDetailSchema),
    failure: uiText("Erro ao carregar o serviço"),
    policy: "cloud-only",
    desktopLabel: DESKTOP_LABEL,
    permission: READ,
  }),
  markAccountabilityReported: endpoint({
    method: "post",
    path: "/api/marks/accountability/:id/reported",
    params: z.object({ id: routeId }),
    body: MarkAccountabilityReportedInputSchema,
    response: dataSchema(markAccountabilityItemSchema),
    failure: uiText("Erro ao marcar como lançada"),
    policy: "cloud-only",
    desktopLabel: DESKTOP_LABEL,
    permission: { mark: ["report"] },
  }),
  waiveAccountability: endpoint({
    method: "post",
    path: "/api/marks/accountability/:id/waive",
    params: z.object({ id: routeId }),
    body: MarkAccountabilityReasonInputSchema,
    response: dataSchema(markAccountabilityItemSchema),
    failure: uiText("Erro ao dispensar o lançamento"),
    policy: "cloud-only",
    desktopLabel: DESKTOP_LABEL,
    permission: { mark: ["report"] },
  }),
  reopenAccountability: endpoint({
    method: "post",
    path: "/api/marks/accountability/:id/reopen",
    params: z.object({ id: routeId }),
    body: MarkAccountabilityReasonInputSchema,
    response: dataSchema(markAccountabilityItemSchema),
    failure: uiText("Erro ao reabrir o lançamento"),
    policy: "cloud-only",
    desktopLabel: DESKTOP_LABEL,
    permission: { mark: ["report"] },
  }),
  noteAuthorityUnavailable: endpoint({
    method: "post",
    path: "/api/marks/accountability/:id/unavailable",
    params: z.object({ id: routeId }),
    body: MarkAccountabilityUnavailableInputSchema,
    response: dataSchema(markAccountabilityItemSchema),
    failure: uiText("Erro ao registrar a indisponibilidade"),
    policy: "cloud-only",
    desktopLabel: DESKTOP_LABEL,
    permission: { mark: ["report"] },
  }),
  exportAccountability: endpoint({
    method: "get",
    path: "/api/marks/accountability-export",
    query: MarkAccountabilityExportQuerySchema,
    response: z.unknown(),
    failure: uiText("Erro ao exportar a prestação de contas"),
    policy: "cloud-only",
    desktopLabel: DESKTOP_LABEL,
    permission: { mark: ["export"] },
  }),
  listNotices: endpoint({
    method: "get",
    path: "/api/marks/notices",
    query: ListMarkNoticesQuerySchema,
    response: dataSchema(z.array(markNoticeSchema)),
    failure: uiText("Erro ao carregar as comunicações ao órgão"),
    policy: "cloud-only",
    desktopLabel: DESKTOP_LABEL,
    permission: READ,
  }),
  communicateNotice: endpoint({
    method: "post",
    path: "/api/marks/notices/:id/communicated",
    params: z.object({ id: routeId }),
    body: MarkNoticeCommunicatedInputSchema,
    response: dataSchema(markNoticeSchema),
    failure: uiText("Erro ao registrar a comunicação"),
    policy: "cloud-only",
    desktopLabel: DESKTOP_LABEL,
    permission: { mark: ["report"] },
  }),
  dismissNotice: endpoint({
    method: "post",
    path: "/api/marks/notices/:id/dismiss",
    params: z.object({ id: routeId }),
    body: MarkNoticeDismissInputSchema,
    response: dataSchema(markNoticeSchema),
    failure: uiText("Erro ao descartar a comunicação"),
    policy: "cloud-only",
    desktopLabel: DESKTOP_LABEL,
    permission: { mark: ["report"] },
  }),
  uploadAttachment: endpoint({
    method: "post",
    path: "/api/marks/attachments",
    response: dataSchema(markAttachmentSchema),
    status: 201,
    failure: uiText("Erro ao enviar o arquivo"),
    policy: "cloud-only",
    desktopLabel: DESKTOP_LABEL,
    permission: READ,
  }),
  getAttachmentUrl: endpoint({
    method: "get",
    path: "/api/marks/attachments/:id/url",
    params: z.object({ id: routeId }),
    response: dataSchema(z.object({ url: z.string() })),
    failure: uiText("Erro ao abrir o arquivo"),
    policy: "cloud-only",
    desktopLabel: DESKTOP_LABEL,
    permission: READ,
  }),
} as const satisfies EndpointGroup;
