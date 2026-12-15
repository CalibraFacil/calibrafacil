import { z } from "zod";
import { uiText } from "@calibra-facil/shared/ui-text";
import { isCalendarDayKey } from "@calibra-facil/shared/calendar-date";
import {
  MARK_CONTROL_STUB_PLACES,
  MARK_ENTRY_ACTIONS,
  MARK_FOUND_CONDITIONS,
  MARK_HANDOVER_METHODS,
  MARK_NUMBER_MISSING_REASONS,
  MARK_SPOIL_REASONS,
  MAX_MARK_LOT_SIZE,
  SUPPLY_MODELS,
} from "@calibra-facil/shared/marks";
import { MARK_TYPE_IDS } from "@calibra-facil/shared/country/marks";
import { MARK_CLOSE_COMMANDS } from "./machines/marks";

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .nullish()
    .transform((value) => (value ? value : null));

const optionalDay = z
  .string()
  .trim()
  .refine(isCalendarDayKey, uiText("Data inválida"))
  .nullish()
  .transform((value) => value ?? null);

const requiredDay = z
  .string()
  .trim()
  .refine(isCalendarDayKey, uiText("Data inválida"));

const optionalId = z
  .number()
  .int()
  .positive()
  .nullish()
  .transform((value) => value ?? null);

const optionalCents = z
  .number()
  .int()
  .nonnegative()
  .nullish()
  .transform((value) => value ?? null);

export const MarkTypeIdSchema = z.enum(MARK_TYPE_IDS);
export const SupplyModelSchema = z.enum(SUPPLY_MODELS);
export const MarkCloseCommandSchema = z.enum(MARK_CLOSE_COMMANDS);

export const MarkSupplySettingSchema = z
  .record(z.string(), SupplyModelSchema)
  .default({});

export const ReceiveMarkLotInputSchema = z.object({
  authorizationId: z.number().int().positive(),
  markType: MarkTypeIdSchema,
  supplyModel: SupplyModelSchema,
  rememberSupplyModel: z.boolean().default(false),
  firstNumber: optionalText(40),
  lastNumber: optionalText(40),
  quantity: z
    .number()
    .int()
    .positive(uiText("Informe a quantidade"))
    .max(MAX_MARK_LOT_SIZE, uiText("Uma faixa tem no máximo 5.000 números")),
  authorityRequestRef: optionalText(80),
  authorityRequestDate: optionalDay,
  authorityRequestQuantity: z
    .number()
    .int()
    .positive()
    .nullish()
    .transform((value) => value ?? null),
  feeSlipNumber: optionalText(80),
  feeAmountCents: optionalCents,
  feePaidOn: optionalDay,
  feeProofAttachmentId: optionalId,
  handoverMethod: z
    .enum(MARK_HANDOVER_METHODS)
    .nullish()
    .transform((value) => value ?? null),
  handoverOn: optionalDay,
  handoverBy: optionalText(120),
  handoverTrackingCode: optionalText(80),
  handoverReceiptAttachmentId: optionalId,
  supplierName: optionalText(200),
  supplierTaxId: optionalText(40),
  invoiceNumber: optionalText(60),
  invoiceDate: optionalDay,
  invoiceAttachmentId: optionalId,
  invoiceFiledWithAuthorityOn: optionalDay,
  packLotCode: optionalText(80),
  conformityReportAttachmentId: optionalId,
  validFrom: optionalDay,
  validUntil: optionalDay,
  receivedOn: requiredDay,
  notes: optionalText(2000),
  distributeToUserId: optionalText(120),
  confirmsLegacySeries: optionalText(80),
});
export type ReceiveMarkLotInput = z.infer<typeof ReceiveMarkLotInputSchema>;

const markIds = z
  .array(z.number().int().positive())
  .min(1, uiText("Selecione ao menos uma marca"))
  .max(MAX_MARK_LOT_SIZE);

export const DistributeMarksInputSchema = z.object({
  markIds,
  holderUserId: z.string().trim().min(1, uiText("Escolha o técnico")),
  on: optionalDay,
});
export type DistributeMarksInput = z.infer<typeof DistributeMarksInputSchema>;

export const CollectMarksInputSchema = z.object({ markIds, on: optionalDay });
export type CollectMarksInput = z.infer<typeof CollectMarksInputSchema>;

export const CloseMarksInputSchema = z
  .object({
    markIds,
    command: MarkCloseCommandSchema,
    on: requiredDay,
    spoilReason: z
      .enum(MARK_SPOIL_REASONS)
      .nullish()
      .transform((value) => value ?? null),
    reason: optionalText(1000),
    policeReportNumber: optionalText(80),
    evidenceAttachmentId: optionalId,
    sentToAuthorityOn: optionalDay,
  })
  .refine((value) => value.command !== "spoil" || value.spoilReason !== null, {
    message: uiText("Informe o motivo"),
    path: ["spoilReason"],
  })
  .refine((value) => value.command !== "cancel" || value.reason !== null, {
    message: uiText("Informe o motivo"),
    path: ["reason"],
  });
export type CloseMarksInput = z.infer<typeof CloseMarksInputSchema>;

export const ReinstateMarksInputSchema = z.object({
  markIds,
  reason: z.string().trim().min(3, uiText("Informe o motivo")).max(1000),
});
export type ReinstateMarksInput = z.infer<typeof ReinstateMarksInputSchema>;

export const MarkEntryInputSchema = z
  .object({
    clientEntryId: z.string().trim().min(8).max(64),
    action: z.enum(MARK_ENTRY_ACTIONS),
    markType: MarkTypeIdSchema,
    numberText: optionalText(40),
    numberMissingReason: z
      .enum(MARK_NUMBER_MISSING_REASONS)
      .nullish()
      .transform((value) => value ?? null),
    sealingPointId: optionalId,
    sealingPointText: optionalText(200),
    foundCondition: z
      .enum(MARK_FOUND_CONDITIONS)
      .nullish()
      .transform((value) => value ?? null),
    irregularitySuspected: z.boolean().default(false),
    controlStubOn: z
      .enum(MARK_CONTROL_STUB_PLACES)
      .nullish()
      .transform((value) => value ?? null),
    pendingSupply: z.boolean().default(false),
    performedByUserId: optionalText(120),
    performedAt: z
      .string()
      .datetime({ offset: true })
      .nullish()
      .transform((value) => value ?? null),
    photoAttachmentId: optionalId,
  })
  .refine(
    (value) =>
      value.action !== "removed" ||
      value.numberText !== null ||
      value.numberMissingReason !== null,
    {
      message: uiText("Informe o número ou por que ele falta"),
      path: ["numberText"],
    },
  )
  .refine(
    (value) =>
      value.action !== "applied" ||
      value.pendingSupply ||
      value.numberText !== null,
    {
      message: uiText("Informe o número da marca aposta"),
      path: ["numberText"],
    },
  )
  .refine(
    (value) => value.action !== "removed" || value.foundCondition !== null,
    {
      message: uiText("Informe como a marca foi encontrada"),
      path: ["foundCondition"],
    },
  );
export type MarkEntryInput = z.infer<typeof MarkEntryInputSchema>;

export const RecordMarkEntriesInputSchema = z
  .object({
    serviceOrderId: optionalId,
    calibrationJobId: optionalId,
    entries: z.array(MarkEntryInputSchema).max(60).default([]),
    noSealRemovedDeclared: z
      .boolean()
      .nullish()
      .transform((value) => value ?? null),
    serviceNotPerformed: z
      .boolean()
      .nullish()
      .transform((value) => value ?? null),
  })
  .refine(
    (value) =>
      (value.serviceOrderId === null) !== (value.calibrationJobId === null),
    { message: uiText("Indique o serviço"), path: ["serviceOrderId"] },
  );
export type RecordMarkEntriesInput = z.infer<
  typeof RecordMarkEntriesInputSchema
>;

export const RevertMarkEntryInputSchema = z.object({
  reason: z.string().trim().min(3, uiText("Informe o motivo")).max(1000),
});

export const MarkAccountabilityReportedInputSchema = z.object({
  authorityRef: optionalText(120),
  evidenceAttachmentId: optionalId,
});

export const MarkAccountabilityUnavailableInputSchema = z.object({
  evidenceAttachmentId: optionalId,
  note: optionalText(1000),
});

export const MarkAccountabilityReasonInputSchema = z.object({
  reason: z.string().trim().min(3, uiText("Informe o motivo")).max(1000),
});

export const MarkNoticeCommunicatedInputSchema = z.object({
  channel: z
    .string()
    .trim()
    .min(2, uiText("Informe como foi comunicado"))
    .max(120),
  communicatedOn: requiredDay,
  proofAttachmentId: optionalId,
});

export const MarkNoticeDismissInputSchema = z.object({
  reason: z.string().trim().min(3, uiText("Informe o motivo")).max(1000),
});

export const SealingPointsInputSchema = z.object({
  points: z
    .array(
      z.object({
        code: optionalText(12),
        label: z.string().trim().min(1, uiText("Descreva o ponto")).max(200),
      }),
    )
    .max(40),
});
export type SealingPointsInput = z.infer<typeof SealingPointsInputSchema>;

export const MarkAccountabilityExportQuerySchema = z.object({
  from: requiredDay,
  to: requiredDay,
  authorizationId: z.coerce.number().int().positive().optional(),
});
