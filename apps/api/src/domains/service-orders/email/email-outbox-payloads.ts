import { z } from "zod";
import type { OrgExecutor } from "@calibra-facil/db/for-org";
import { serviceOrderEmailOutbox } from "@calibra-facil/db/schema";

const nullableString = z.string().nullable().optional();

const clientContactSnapshotSchema = z
  .record(z.string(), z.unknown())
  .nullable()
  .optional();

const NovaOsOutboxPayloadSchema = z.object({
  serviceOrderId: z.number().int(),
  serviceOrderNumber: z.string().min(1),
  organizationId: z.string().min(1),
  publicId: z.string().min(1),
  customerId: z.number().int(),
  clientContactSnapshot: clientContactSnapshotSchema,
  customerName: z.string().min(1),
  customerEmail: nullableString,
  assetManufacturer: nullableString,
  assetModel: nullableString,
  assetSerialNumber: nullableString,
  openedAt: z.string().min(1),
  claimedDefect: z.string(),
});

export type NovaOsOutboxPayload = z.infer<typeof NovaOsOutboxPayloadSchema>;

const orcamentoItemSchema = z.object({
  id: z.number().int(),
  type: z.string(),
  description: z.string(),
  quantity: z.number(),
  unit: z.string(),
  unitPriceCents: z.number().int(),
  totalPriceCents: z.number().int(),
  optional: z.boolean().default(false),
});

const OrcamentoSentOutboxPayloadSchema = z.object({
  serviceOrderId: z.number().int(),
  quoteId: z.number().int(),
  serviceOrderNumber: z.string().min(1),
  organizationId: z.string().min(1),
  publicId: z.string().min(1),
  customerId: z.number().int(),
  clientContactSnapshot: clientContactSnapshotSchema,
  customerName: z.string().min(1),
  customerEmail: nullableString,
  customerTaxId: nullableString,
  assetManufacturer: nullableString,
  assetModel: nullableString,
  assetInventoryCode: nullableString,
  openedAt: z.string().min(1),
  assetSerialNumber: nullableString,
  displaySpecs: z
    .array(z.object({ label: z.string(), value: z.string() }))
    .nullable()
    .optional(),
  claimedDefect: z.string(),
  items: z.array(orcamentoItemSchema),
  subtotalServicesCents: z.number().int(),
  subtotalPartsCents: z.number().int(),
  freightCents: z.number().int(),
  discountCents: z.number().int(),
  totalCents: z.number().int(),
  currency: z.string().min(3).optional(),
  publicAccessToken: z.string().min(1),
  approvalCode: z.string().min(1).optional(),
  portalAppUrl: z.string().min(1),
});

export type OrcamentoSentOutboxPayload = z.infer<
  typeof OrcamentoSentOutboxPayloadSchema
>;

const QuoteApprovedOutboxPayloadSchema = z.object({
  serviceOrderId: z.number().int(),
  quoteId: z.number().int(),
  serviceOrderNumber: z.string().min(1),
  organizationId: z.string().min(1),
  publicId: z.string().min(1),
  customerId: z.number().int(),
  clientContactSnapshot: clientContactSnapshotSchema,
  customerName: z.string().min(1),
  customerEmail: nullableString,
  totalApprovedCents: z.number().int(),
  acceptedOptionals: z
    .array(
      z.object({
        description: z.string(),
        totalPriceCents: z.number().int(),
      }),
    )
    .default([]),
  optionalsOffered: z.number().int().default(0),
  currency: z.string().min(3).optional(),
});

export type QuoteApprovedOutboxPayload = z.infer<
  typeof QuoteApprovedOutboxPayloadSchema
>;

const QuoteRejectedOutboxPayloadSchema = z.object({
  serviceOrderId: z.number().int(),
  quoteId: z.number().int(),
  serviceOrderNumber: z.string().min(1),
  organizationId: z.string().min(1),
  publicId: z.string().min(1),
  customerId: z.number().int(),
  clientContactSnapshot: clientContactSnapshotSchema,
  customerName: z.string().min(1),
  customerEmail: nullableString,
  rejectionReason: nullableString,
});

export type QuoteRejectedOutboxPayload = z.infer<
  typeof QuoteRejectedOutboxPayloadSchema
>;

export type OutboxPayloadParseResult =
  | { namespace: "nova_os"; payload: NovaOsOutboxPayload }
  | { namespace: "orcamento_sent"; payload: OrcamentoSentOutboxPayload }
  | { namespace: "quote_approved"; payload: QuoteApprovedOutboxPayload }
  | { namespace: "quote_rejected"; payload: QuoteRejectedOutboxPayload }
  | { namespace: "unknown" }
  | { namespace: "invalid"; error: string };

export function parseOutboxPayloadByNamespace(
  eventKey: string,
  rawPayload: unknown,
): OutboxPayloadParseResult {
  if (eventKey === "nova_os") {
    const result = NovaOsOutboxPayloadSchema.safeParse(rawPayload);
    if (!result.success) {
      return { namespace: "invalid", error: result.error.message };
    }
    return { namespace: "nova_os", payload: result.data };
  }

  if (eventKey.startsWith("orcamento_sent:")) {
    const result = OrcamentoSentOutboxPayloadSchema.safeParse(rawPayload);
    if (!result.success) {
      return { namespace: "invalid", error: result.error.message };
    }
    return { namespace: "orcamento_sent", payload: result.data };
  }

  if (eventKey.startsWith("quote_approved:")) {
    const result = QuoteApprovedOutboxPayloadSchema.safeParse(rawPayload);
    if (!result.success) {
      return { namespace: "invalid", error: result.error.message };
    }
    return { namespace: "quote_approved", payload: result.data };
  }

  if (eventKey.startsWith("quote_rejected:")) {
    const result = QuoteRejectedOutboxPayloadSchema.safeParse(rawPayload);
    if (!result.success) {
      return { namespace: "invalid", error: result.error.message };
    }
    return { namespace: "quote_rejected", payload: result.data };
  }

  return { namespace: "unknown" };
}

type DbExecutor = Pick<OrgExecutor, "insert" | "select" | "update" | "delete">;

export interface EnqueueServiceOrderEmailParams {
  organizationId: string;
  unitId: number | null | undefined;
  serviceOrderId: number;
  eventKey: string;
  targetStatus: string;
  payload: Record<string, unknown>;
}

export async function enqueueServiceOrderEmail(
  params: EnqueueServiceOrderEmailParams,
  executor: DbExecutor,
): Promise<void> {
  await executor
    .insert(serviceOrderEmailOutbox)
    .values({
      organizationId: params.organizationId,
      unitId: params.unitId ?? null,
      serviceOrderId: params.serviceOrderId,
      eventKey: params.eventKey,
      targetStatus: params.targetStatus,
      payload: params.payload,
      attempts: 0,
    })
    .onConflictDoNothing({
      target: [
        serviceOrderEmailOutbox.serviceOrderId,
        serviceOrderEmailOutbox.eventKey,
      ],
    });
}
