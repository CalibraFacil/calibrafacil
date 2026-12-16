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
  MARK_JOB_NOT_APPLICABLE_REASONS,
  MARK_NOTICE_KINDS,
  MARK_NOTICE_STATUSES,
  MARK_NUMBER_MISSING_REASONS,
  MARK_SEALING_POINT_SOURCES,
  MARK_STATUSES,
} from "@calibra-facil/shared/marks";
import { MARK_TYPE_IDS } from "@calibra-facil/shared/country/mark-ids";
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
import { markAuthorizationSchema } from "./marks-shared";
import type {
  MarkOverviewDto,
  MarkLotSummaryDto,
  MarkLotDetailDto,
  MarkDeclarationDto,
  MarkNoticeDto,
  MarkAccountabilityItemDto,
  MarkAccountabilityDetailDto,
} from "./marks-dto";

export type { MarkAuthorizationDto } from "./marks-shared";
export type {
  MarkEventDto,
  MarkHolderDto,
  MarkRowDto,
  MarkStockDto,
  MarkOverviewDto,
  MarkLotSummaryDto,
  MarkLotDetailDto,
  MarkDeclarationDto,
  MarkNoticeDto,
  MarkAccountabilityItemDto,
  MarkAccountabilityDetailDto,
} from "./marks-dto";

const markTypeSchema = z.enum(MARK_TYPE_IDS);
const markStatusSchema = z.enum(MARK_STATUSES);
const accountabilityStatusSchema = z.enum(MARK_ACCOUNTABILITY_STATUSES);
const noticeStatusSchema = z.enum(MARK_NOTICE_STATUSES);

const publicRouteId = z.string().trim().min(1).max(64);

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

export const jobMarksSchema = z.object({
  applicable: z.boolean(),
  notApplicableReason: z.enum(MARK_JOB_NOT_APPLICABLE_REASONS).nullable(),
  allowedActions: z.array(z.enum(MARK_ENTRY_ACTIONS)),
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
    response: dataSchema(z.custom<MarkOverviewDto>()),
    failure: uiText("Erro ao carregar as marcas"),
    policy: "cloud-only",
    desktopLabel: DESKTOP_LABEL,
    permission: READ,
  }),
  listLots: endpoint({
    method: "get",
    path: "/api/marks/lots",
    query: ListMarkLotsQuerySchema,
    response: dataSchema(z.custom<MarkLotSummaryDto[]>()),
    failure: uiText("Erro ao carregar as cartelas e os pacotes"),
    policy: "cloud-only",
    desktopLabel: DESKTOP_LABEL,
    permission: READ,
  }),
  getLot: endpoint({
    method: "get",
    path: "/api/marks/lots/:id",
    params: z.object({ id: publicRouteId }),
    response: dataSchema(z.custom<MarkLotDetailDto>()),
    failure: uiText("Erro ao carregar a cartela"),
    policy: "cloud-only",
    desktopLabel: DESKTOP_LABEL,
    permission: READ,
  }),
  receiveLot: endpoint({
    method: "post",
    path: "/api/marks/lots",
    body: ReceiveMarkLotInputSchema,
    response: dataSchema(z.custom<MarkLotSummaryDto>()),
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
    response: dataSchema(z.custom<MarkDeclarationDto>()),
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
    response: dataSchema(z.custom<MarkAccountabilityItemDto[]>()),
    failure: uiText("Erro ao carregar a prestação de contas"),
    policy: "cloud-only",
    desktopLabel: DESKTOP_LABEL,
    permission: READ,
  }),
  getAccountability: endpoint({
    method: "get",
    path: "/api/marks/accountability/:id",
    params: z.object({ id: publicRouteId }),
    response: dataSchema(z.custom<MarkAccountabilityDetailDto>()),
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
    response: dataSchema(z.custom<MarkAccountabilityItemDto>()),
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
    response: dataSchema(z.custom<MarkAccountabilityItemDto>()),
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
    response: dataSchema(z.custom<MarkAccountabilityItemDto>()),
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
    response: dataSchema(z.custom<MarkAccountabilityItemDto>()),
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
    response: dataSchema(z.custom<MarkNoticeDto[]>()),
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
    response: dataSchema(z.custom<MarkNoticeDto>()),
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
    response: dataSchema(z.custom<MarkNoticeDto>()),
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
