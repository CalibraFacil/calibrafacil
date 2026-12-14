import { uiText } from "@calibra-facil/shared/ui-text";
import { z } from "zod";
import { AddressSchema } from "./address";
import { CALIBRATION_REQUEST_STATUSES } from "./machines/calibration-request";

export const CalibrationRequestStatusSchema = z.enum(
  CALIBRATION_REQUEST_STATUSES,
);

export const CalibrationRequestDeliveryMethodSchema = z.enum([
  "dropoff",
  "carrier",
  "onsite",
]);

export const CreateCalibrationRequestSchema = z.object({
  assetIds: z
    .array(z.coerce.number().min(1, uiText("Instrumento inválido")))
    .min(1, uiText("Selecione pelo menos um instrumento"))
    .max(100, uiText("Selecione no máximo 100 instrumentos por solicitação"))
    .refine((assetIds) => new Set(assetIds).size === assetIds.length, {
      message: uiText("Não repita instrumentos na mesma solicitação"),
    }),
  observations: z.string().trim().max(2000).optional(),
  requestedDueDate: z
    .string()
    .refine((value) => !Number.isNaN(new Date(value).getTime()), {
      message: uiText("Prazo solicitado inválido"),
    })
    .optional()
    .nullable(),
  deliveryMethod: CalibrationRequestDeliveryMethodSchema.default("dropoff"),
  invoiceRemittanceNumber: z.string().trim().max(60).optional().nullable(),
  invoiceRemittanceKey: z
    .string()
    .trim()
    .max(60)
    .optional()
    .nullable()
    .refine((value) => !value || /^\d{44}$/.test(value.replace(/\D/g, "")), {
      message: uiText("A chave de acesso deve ter 44 dígitos"),
    }),
  carrierName: z.string().trim().max(120).optional().nullable(),
  invoiceRemittanceIssuedAt: z
    .string()
    .refine((value) => !Number.isNaN(new Date(value).getTime()), {
      message: uiText("Data de emissão inválida"),
    })
    .optional()
    .nullable(),
  onsiteAddress: AddressSchema.optional().nullable(),
  preferredVisitDate: z
    .string()
    .refine((value) => !Number.isNaN(new Date(value).getTime()), {
      message: uiText("Data preferida inválida"),
    })
    .optional()
    .nullable(),
});

export const ListCalibrationRequestsQuerySchema = z.object({
  page: z.coerce.number().min(1).default(1),
  limit: z.coerce.number().min(1).max(100).default(20),
  query: z.string().optional(),
  status: CalibrationRequestStatusSchema.optional(),
  customerId: z.coerce.number().optional(),
});
