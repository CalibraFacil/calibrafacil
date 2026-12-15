import { uiText } from "@calibra-facil/shared/ui-text";
import { z } from "zod";
import {
  BILLING_CREDIT_NOTE_STATUSES,
  BILLING_DOCUMENT_STATUSES,
  CREDIT_NOTE_REASON_CODES,
  CREDIT_NOTE_SCOPES,
} from "@calibra-facil/shared";
import {
  CREDIT_NOTE_INSTRUMENTS,
  CREDIT_NOTE_REFUSALS,
} from "@calibra-facil/shared/country/credit-notes";
import {
  TAX_CATEGORIES,
  TAX_TREATMENTS,
  TAX_TYPES,
} from "@calibra-facil/shared/tax";
import { nullableNumber, nullableString } from "../common";
import { endpoint, routeId, type EndpointGroup } from "./define";
import { einvoiceFormatSchema, einvoiceOptionsSchema } from "./finance";

const creditNoteStatusSchema = z.enum(BILLING_CREDIT_NOTE_STATUSES);
const creditNoteScopeSchema = z.enum(CREDIT_NOTE_SCOPES);
const creditNoteReasonCodeSchema = z.enum(CREDIT_NOTE_REASON_CODES);
const creditNoteInstrumentSchema = z.enum(CREDIT_NOTE_INSTRUMENTS);
const taxTypeSchema = z.enum(TAX_TYPES);
const taxCategorySchema = z.enum(TAX_CATEGORIES);

export const creditNoteRuleSchema = z.discriminatedUnion("allowed", [
  z.object({
    allowed: z.literal(true),
    instrument: creditNoteInstrumentSchema,
    series: z.string(),
    voidIssued: z.boolean(),
  }),
  z.object({
    allowed: z.literal(false),
    refusal: z.enum(CREDIT_NOTE_REFUSALS),
  }),
]);
export type CreditNoteRuleDto = z.infer<typeof creditNoteRuleSchema>;

const creditLineInputSchema = z.union([
  z.object({
    itemId: z.number().int().positive(),
    quantity: z.number().int().positive(),
  }),
  z.object({
    itemId: z.number().int().positive(),
    amountCents: z.number().int().positive(),
  }),
]);

export const CreateCreditNoteSchema = z.discriminatedUnion("scope", [
  z.object({
    scope: z.literal("full"),
    reasonCode: creditNoteReasonCodeSchema,
    reason: z.string().trim().min(3).max(500),
    notes: z.string().trim().max(2000).optional(),
  }),
  z.object({
    scope: z.literal("partial"),
    lines: z.array(creditLineInputSchema).min(1).max(200),
    reasonCode: creditNoteReasonCodeSchema,
    reason: z.string().trim().min(3).max(500),
    notes: z.string().trim().max(2000).optional(),
  }),
]);
export type CreateCreditNoteInput = z.infer<typeof CreateCreditNoteSchema>;

export const VoidCreditNoteSchema = z.object({
  reason: z.string().trim().min(3).max(500),
});

export const ListCreditNotesQuerySchema = z.object({
  status: creditNoteStatusSchema.optional(),
  customerId: z.coerce.number().int().positive().optional(),
  documentId: z.coerce.number().int().positive().optional(),
  query: z.string().trim().max(120).optional(),
});

const creditTaxLineSchema = z.object({
  taxType: taxTypeSchema,
  category: taxCategorySchema,
  ratePercent: z.string(),
  jurisdiction: nullableString,
  exemptionReasonCode: nullableString,
  exemptionText: nullableString,
  baseCents: z.number(),
  taxCents: z.number(),
});

const taxSummaryLineSchema = z.object({
  taxType: taxTypeSchema,
  category: taxCategorySchema,
  ratePercent: z.string(),
  jurisdiction: nullableString,
  baseCents: z.number(),
  taxCents: z.number(),
});

export const creditNoteListItemSchema = z.object({
  id: z.number(),
  publicId: z.string(),
  creditNoteNumber: nullableString,
  status: creditNoteStatusSchema,
  instrument: creditNoteInstrumentSchema,
  scope: creditNoteScopeSchema,
  reasonCode: creditNoteReasonCodeSchema,
  documentId: z.number(),
  documentPublicId: z.string(),
  documentNumber: nullableString,
  customerId: z.number(),
  customerName: z.string(),
  unitId: z.number(),
  unitName: z.string(),
  issueDate: nullableString,
  currency: z.string(),
  subtotalCents: z.number(),
  taxCents: z.number(),
  totalCents: z.number(),
  createdAt: z.string(),
});
export type CreditNoteListItem = z.infer<typeof creditNoteListItemSchema>;

export const creditNoteDetailSchema = creditNoteListItemSchema.extend({
  reason: z.string(),
  notes: nullableString,
  discountCents: z.number(),
  taxTreatment: z.enum(TAX_TREATMENTS),
  taxCurrency: nullableString,
  taxCurrencyRate: nullableString,
  taxCurrencyRateSource: nullableString,
  taxCurrencyTaxCents: nullableNumber,
  legalMentions: z.array(z.object({ key: z.string(), text: z.string() })),
  sellerCountry: z.string(),
  rule: creditNoteRuleSchema,
  voidReason: nullableString,
  document: z.object({
    id: z.number(),
    publicId: z.string(),
    documentNumber: nullableString,
    issueDate: nullableString,
    status: z.enum(BILLING_DOCUMENT_STATUSES),
    totalCents: z.number(),
  }),
  items: z.array(
    z.object({
      id: z.number(),
      originalItemId: z.number(),
      description: z.string(),
      quantity: z.number(),
      unitPriceCents: z.number(),
      totalCents: z.number(),
      creditedQuantity: z.number(),
      taxes: z.array(creditTaxLineSchema),
    }),
  ),
  taxSummary: z.array(taxSummaryLineSchema),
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
export type CreditNoteDetails = z.infer<typeof creditNoteDetailSchema>;

export const DOCUMENT_CREDIT_BLOCKS = [
  "not_issued",
  "fully_credited",
  "country_refuses",
] as const;

export const documentCreditSchema = z.object({
  documentId: z.number(),
  sellerCountry: z.string(),
  rule: creditNoteRuleSchema,
  creditable: z.boolean(),
  block: z.enum(DOCUMENT_CREDIT_BLOCKS).nullable(),
  fullAvailable: z.boolean(),
  currency: z.string(),
  totalCents: z.number(),
  creditedTotalCents: z.number(),
  pendingTotalCents: z.number(),
  remainingTotalCents: z.number(),
  items: z.array(
    z.object({
      itemId: z.number(),
      description: z.string(),
      quantity: z.number(),
      unitPriceCents: z.number(),
      netCents: z.number(),
      remainingQuantity: z.number(),
      remainingNetCents: z.number(),
    }),
  ),
  creditNotes: z.array(creditNoteListItemSchema),
});
export type DocumentCreditDto = z.infer<typeof documentCreditSchema>;

const dataSchema = <TShape extends z.ZodType>(shape: TShape) =>
  z.object({ data: shape });

const DESKTOP_LABEL = "Notas de crédito";

export const creditNoteEndpoints = {
  listCreditNotes: endpoint({
    method: "get",
    path: "/api/finance/credit-notes",
    query: ListCreditNotesQuerySchema,
    response: dataSchema(z.array(creditNoteListItemSchema)),
    failure: uiText("Erro ao carregar as notas de crédito"),
    policy: "cloud-only",
    desktopLabel: DESKTOP_LABEL,
    permission: { financial: ["read"] },
  }),
  getCreditNote: endpoint({
    method: "get",
    path: "/api/finance/credit-notes/:id",
    response: dataSchema(creditNoteDetailSchema),
    failure: uiText("Erro ao carregar a nota de crédito"),
    policy: "cloud-only",
    desktopLabel: DESKTOP_LABEL,
    permission: { financial: ["read"] },
  }),
  getDocumentCredit: endpoint({
    method: "get",
    path: "/api/finance/documents/:id/credit",
    params: z.object({ id: routeId }),
    response: dataSchema(documentCreditSchema),
    failure: uiText("Erro ao carregar os créditos do documento"),
    policy: "cloud-only",
    desktopLabel: DESKTOP_LABEL,
    permission: { financial: ["read"] },
  }),
  createCreditNote: endpoint({
    method: "post",
    path: "/api/finance/documents/:id/credit-notes",
    params: z.object({ id: routeId }),
    body: CreateCreditNoteSchema,
    response: dataSchema(creditNoteDetailSchema),
    status: 201,
    failure: uiText("Erro ao criar a nota de crédito"),
    policy: "cloud-only",
    desktopLabel: DESKTOP_LABEL,
    permission: { financial: ["document_create"] },
  }),
  issueCreditNote: endpoint({
    method: "post",
    path: "/api/finance/credit-notes/:id/issue",
    params: z.object({ id: routeId }),
    response: dataSchema(creditNoteDetailSchema),
    failure: uiText("Erro ao emitir a nota de crédito"),
    policy: "cloud-only",
    desktopLabel: DESKTOP_LABEL,
    permission: { financial: ["document_issue"] },
  }),
  voidCreditNote: endpoint({
    method: "post",
    path: "/api/finance/credit-notes/:id/void",
    params: z.object({ id: routeId }),
    body: VoidCreditNoteSchema,
    response: dataSchema(creditNoteDetailSchema),
    failure: uiText("Erro ao anular a nota de crédito"),
    policy: "cloud-only",
    desktopLabel: DESKTOP_LABEL,
    permission: { financial: ["document_void"] },
  }),
  getCreditNotePdf: endpoint({
    method: "get",
    path: "/api/finance/credit-notes/:id/pdf",
    params: z.object({ id: routeId }),
    response: z.unknown(),
    failure: uiText("Erro ao gerar o PDF da nota de crédito"),
    policy: "cloud-only",
    desktopLabel: DESKTOP_LABEL,
    permission: { financial: ["read"] },
  }),
  getCreditNoteEInvoiceOptions: endpoint({
    method: "get",
    path: "/api/finance/credit-notes/:id/einvoice",
    params: z.object({ id: routeId }),
    response: dataSchema(einvoiceOptionsSchema),
    failure: uiText("Erro ao verificar a nota de crédito eletrônica"),
    policy: "cloud-only",
    desktopLabel: DESKTOP_LABEL,
    permission: { financial: ["read"] },
  }),
  getCreditNoteEInvoice: endpoint({
    method: "get",
    path: "/api/finance/credit-notes/:id/einvoice/:format",
    params: z.object({ id: routeId, format: einvoiceFormatSchema }),
    response: z.unknown(),
    failure: uiText("Erro ao gerar a nota de crédito eletrônica"),
    policy: "cloud-only",
    desktopLabel: DESKTOP_LABEL,
    permission: { financial: ["read"] },
  }),
} as const satisfies EndpointGroup;
