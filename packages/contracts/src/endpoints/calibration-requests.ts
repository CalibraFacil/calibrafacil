import { uiText } from "@calibra-facil/shared/ui-text";
import { z } from "zod";
import {
  ApproveCalibrationRequestSchema,
  CalibrationRequestChannelSchema,
  ConvertCalibrationRequestSchema,
  LabCreateCalibrationRequestSchema,
  ListCalibrationRequestsQuerySchema,
  RejectCalibrationRequestSchema,
  ReviewCalibrationRequestSchema,
  CalibrationRequestDeliveryMethodSchema,
  AddressSchema,
} from "@calibra-facil/schemas";
import { CALIBRATION_REQUEST_STATUSES } from "@calibra-facil/schemas/machines";

import { nullableNumber, nullableString, paginationSchema } from "../common";
import { endpoint, routeId, type EndpointGroup } from "./define";

const calibrationRequestStatusSchema = z.enum(CALIBRATION_REQUEST_STATUSES);
export type CalibrationRequestStatus = z.infer<
  typeof calibrationRequestStatusSchema
>;

const calibrationRequestListItemSchema = z.object({
  id: z.number(),
  publicId: z.string(),
  status: calibrationRequestStatusSchema,
  channel: CalibrationRequestChannelSchema.default("portal"),
  observations: nullableString,
  requestedDueDate: nullableString,
  submittedAt: z.string(),
  reviewedAt: nullableString,
  approvedAt: nullableString,
  rejectedAt: nullableString,
  convertedAt: nullableString,
  customerId: z.number(),
  customerName: z.string(),
  submittedByName: nullableString,
  itemCount: z.number(),
});
export type CalibrationRequestListItem = z.infer<
  typeof calibrationRequestListItemSchema
>;

export const calibrationRequestsListResponseSchema = z.object({
  data: z.array(calibrationRequestListItemSchema),
  pagination: paginationSchema,
});
export type CalibrationRequestsListData = z.infer<
  typeof calibrationRequestsListResponseSchema
>;

const calibrationRequestItemSchema = z.object({
  id: z.number(),
  assetId: z.number(),
  assetPublicId: z.string(),
  assetName: z.string(),
  assetTag: z.string(),
  assetSerialNumber: z.string(),
  assetManufacturer: nullableString,
  assetModel: nullableString,
  assetTypeId: nullableNumber,
  assetTypeName: nullableString,
  assetTypeSlug: nullableString,
  convertedJobId: nullableNumber,
  convertedJobPublicId: nullableString,
  convertedJobCode: nullableString,
  convertedJobStatus: nullableString,
  convertedServiceName: nullableString,
});
export type CalibrationRequestItem = z.infer<
  typeof calibrationRequestItemSchema
>;

export const calibrationRequestDetailSchema = z.object({
  id: z.number(),
  publicId: z.string(),
  status: calibrationRequestStatusSchema,
  channel: CalibrationRequestChannelSchema.default("portal"),
  observations: nullableString,
  internalNotes: nullableString,
  requestedDueDate: nullableString,
  deliveryMethod: CalibrationRequestDeliveryMethodSchema,
  onsiteAddress: AddressSchema.nullable(),
  preferredVisitDate: nullableString,
  submittedAt: z.string(),
  reviewedAt: nullableString,
  approvedAt: nullableString,
  rejectedAt: nullableString,
  rejectionReason: nullableString,
  convertedAt: nullableString,
  customerId: z.number(),
  customerPublicId: z.string(),
  customerName: z.string(),
  submittedBy: z.string(),
  submittedByName: nullableString,
  reviewedBy: nullableString,
  reviewedByName: nullableString,
  approvedBy: nullableString,
  approvedByName: nullableString,
  rejectedBy: nullableString,
  rejectedByName: nullableString,
  convertedBy: nullableString,
  convertedByName: nullableString,
  items: z.array(calibrationRequestItemSchema),
});
export type CalibrationRequestDetail = z.infer<
  typeof calibrationRequestDetailSchema
>;

const successSchema = z.object({ success: z.literal(true) });

export const calibrationRequestCreateResponseSchema = z.object({
  id: z.number(),
  publicId: z.string(),
  status: calibrationRequestStatusSchema,
});

const convertResponseSchema = z.object({
  success: z.literal(true),
  jobs: z.array(
    z.object({
      requestItemId: z.number(),
      jobId: z.number(),
      jobPublicId: z.string(),
      jobCode: z.string(),
      status: z.string(),
    }),
  ),
});

const DESKTOP_LABEL = "Solicitações de calibração";

export const calibrationRequestEndpoints = {
  list: endpoint({
    method: "get",
    path: "/api/calibration-requests",
    query: ListCalibrationRequestsQuerySchema,
    response: calibrationRequestsListResponseSchema,
    failure: uiText("Falha ao carregar solicitações"),
    policy: "cloud-only",
    desktopLabel: DESKTOP_LABEL,
    permission: { request: ["read"] },
  }),
  create: endpoint({
    method: "post",
    path: "/api/calibration-requests",
    body: LabCreateCalibrationRequestSchema,
    response: calibrationRequestCreateResponseSchema,
    status: 201,
    failure: uiText("Erro ao registrar solicitação"),
    policy: "cloud-only",
    desktopLabel: DESKTOP_LABEL,
    permission: { request: ["create"] },
  }),
  get: endpoint({
    method: "get",
    path: "/api/calibration-requests/:id",
    params: z.object({ id: routeId }),
    response: calibrationRequestDetailSchema,
    failure: uiText("Falha ao carregar solicitação"),
    policy: "cloud-only",
    desktopLabel: DESKTOP_LABEL,
    permission: { request: ["read"] },
  }),
  review: endpoint({
    method: "post",
    path: "/api/calibration-requests/:id/review",
    params: z.object({ id: routeId }),
    body: ReviewCalibrationRequestSchema,
    response: successSchema,
    failure: uiText("Erro ao revisar"),
    policy: "cloud-only",
    desktopLabel: DESKTOP_LABEL,
    permission: { request: ["update"] },
  }),
  approve: endpoint({
    method: "post",
    path: "/api/calibration-requests/:id/approve",
    params: z.object({ id: routeId }),
    body: ApproveCalibrationRequestSchema,
    response: successSchema,
    failure: uiText("Erro ao aprovar"),
    policy: "cloud-only",
    desktopLabel: DESKTOP_LABEL,
    permission: { request: ["update"] },
  }),
  reject: endpoint({
    method: "post",
    path: "/api/calibration-requests/:id/reject",
    params: z.object({ id: routeId }),
    body: RejectCalibrationRequestSchema,
    response: successSchema,
    failure: uiText("Erro ao rejeitar"),
    policy: "cloud-only",
    desktopLabel: DESKTOP_LABEL,
    permission: { request: ["update"] },
  }),
  convert: endpoint({
    method: "post",
    path: "/api/calibration-requests/:id/convert",
    params: z.object({ id: routeId }),
    body: ConvertCalibrationRequestSchema,
    response: convertResponseSchema,
    failure: uiText("Erro ao converter"),
    policy: "cloud-only",
    desktopLabel: DESKTOP_LABEL,
    permission: {
      request: ["convert"],
      calibration: ["create"],
    },
  }),
} as const satisfies EndpointGroup;
