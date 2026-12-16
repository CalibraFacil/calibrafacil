import { readAuthConfig, readRuntimeConfig } from "@calibra-facil/config";
import { recordIntakeRemovedMark } from "../marks";
import type { OrgExecutor } from "@calibra-facil/db/for-org";
import {
  asset,
  assetType,
  billingDocument,
  billingDocumentItem,
  customer,
  financialAuditLog,
  material,
  serviceOrder,
  serviceOrderAssetSnapshot,
  serviceOrderEmailOutbox,
  serviceOrderEventLog,
  serviceOrderExecutionItem,
  serviceOrderPublicAccessToken,
  serviceOrderQuoteItem,
  serviceOrderSettings,
} from "@calibra-facil/db/schema";
import type { ServiceOrderTokenRevokedReason } from "@calibra-facil/db/schema";
import { getStatusEmailDescriptor } from "./email/status-email-map";
import type {
  ServiceOrderActorType,
  ServiceOrderEventType,
  ServiceOrderItemType,
} from "@calibra-facil/shared";
import {
  formatSpecificationsForDisplay,
  calculateFinancialDueDate,
} from "@calibra-facil/shared";
import {
  canBeOptionalQuoteItem,
  quoteTotals,
} from "@calibra-facil/shared/quote-optionals";
import {
  and,
  eq,
  inArray,
  isNotNull,
  isNull,
  ne,
  notInArray,
} from "drizzle-orm";
import {
  DEFAULT_SERVICE_ORDER_NUMBERING_SETTINGS,
  generateServiceOrderNumber,
} from "./service-order-numbering";
import {
  applyDocumentTaxes,
  planServiceOrderBilling,
  readLabCurrency,
  settleAutomaticSendsOnManualBilling,
} from "../finance";
import type { OrgContext } from "../../lib/org-context";
import { conflict } from "../../lib/domain-errors";

export type ServiceOrderDbExecutor = Pick<
  OrgExecutor,
  "insert" | "select" | "update" | "delete"
>;

export type ServiceOrderEventInput = {
  actorId?: string | null;
  actorType: ServiceOrderActorType;
  eventType: ServiceOrderEventType;
  ipAddress?: string | null;
  metadata?: Record<string, unknown>;
  newValue?: Record<string, unknown>;
  oldValue?: Record<string, unknown>;
  serviceOrderId: number;
  organizationId: string;
  unitId: number;
  userAgent?: string | null;
};

function toHex(bytes: Uint8Array) {
  return [...bytes].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

export async function hashServiceOrderToken(token: string) {
  const digest = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(token),
  );
  return toHex(new Uint8Array(digest));
}

export function createServiceOrderPublicToken() {
  const bytes = new Uint8Array(32);
  crypto.getRandomValues(bytes);
  return toHex(bytes);
}

export const APPROVAL_CODE_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
export const APPROVAL_CODE_LENGTH = 8;

export function createServiceOrderApprovalCode(): string {
  const limit =
    Math.floor(256 / APPROVAL_CODE_ALPHABET.length) *
    APPROVAL_CODE_ALPHABET.length;
  const chars: string[] = [];
  while (chars.length < APPROVAL_CODE_LENGTH) {
    const bytes = new Uint8Array(APPROVAL_CODE_LENGTH * 2);
    crypto.getRandomValues(bytes);
    for (const byte of bytes) {
      if (byte >= limit) continue;
      chars.push(
        APPROVAL_CODE_ALPHABET.charAt(byte % APPROVAL_CODE_ALPHABET.length),
      );
      if (chars.length === APPROVAL_CODE_LENGTH) break;
    }
  }
  return chars.join("");
}

export function normalizeApprovalCode(input: string): string {
  return input.toUpperCase().replace(/[\s-]/g, "");
}

export async function hashServiceOrderApprovalCode(
  code: string,
  pepper: string,
): Promise<string> {
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(pepper),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const signature = await crypto.subtle.sign(
    "HMAC",
    key,
    new TextEncoder().encode(code),
  );
  return toHex(new Uint8Array(signature));
}

export function resolveApprovalCodePepper(): string {
  const configured = readAuthConfig().quoteApprovalCodePepper;
  if (configured) return configured;
  if (readRuntimeConfig().isProduction) {
    throw new Error("QUOTE_APPROVAL_CODE_PEPPER is required");
  }
  return "dev-approval-code-pepper";
}

const DAY_MS = 24 * 60 * 60 * 1000;
export const PUBLIC_TOKEN_VALIDITY_GRACE_DAYS = 7;
export const PUBLIC_TOKEN_DEFAULT_TTL_DAYS = 30;

export function computeDefaultPublicTokenExpiry(params: {
  validUntil: Date | null;
  sentAt: Date;
}): Date {
  if (params.validUntil) {
    return new Date(
      params.validUntil.getTime() + PUBLIC_TOKEN_VALIDITY_GRACE_DAYS * DAY_MS,
    );
  }
  return new Date(
    params.sentAt.getTime() + PUBLIC_TOKEN_DEFAULT_TTL_DAYS * DAY_MS,
  );
}

export async function revokeActiveTokensForQuote(
  executor: ServiceOrderDbExecutor,
  params: {
    organizationId: string;
    quoteId: number;
    reason: ServiceOrderTokenRevokedReason;
  },
): Promise<void> {
  await executor
    .update(serviceOrderPublicAccessToken)
    .set({ revokedAt: new Date(), revokedReason: params.reason })
    .where(
      and(
        eq(serviceOrderPublicAccessToken.quoteId, params.quoteId),
        eq(serviceOrderPublicAccessToken.organizationId, params.organizationId),
        isNull(serviceOrderPublicAccessToken.revokedAt),
      ),
    );
}

export async function revokeSupersededServiceOrderTokens(
  executor: ServiceOrderDbExecutor,
  params: {
    organizationId: string;
    serviceOrderId: number;
    currentQuoteId: number;
  },
): Promise<void> {
  await executor
    .update(serviceOrderPublicAccessToken)
    .set({ revokedAt: new Date(), revokedReason: "superseded" })
    .where(
      and(
        eq(serviceOrderPublicAccessToken.serviceOrderId, params.serviceOrderId),
        eq(serviceOrderPublicAccessToken.organizationId, params.organizationId),
        isNull(serviceOrderPublicAccessToken.revokedAt),
        isNotNull(serviceOrderPublicAccessToken.quoteId),
        ne(serviceOrderPublicAccessToken.quoteId, params.currentQuoteId),
      ),
    );
}

export function calculatePricedItems<
  T extends {
    quantity: number;
    unitPriceCents: number;
    type: ServiceOrderItemType;
    optional?: boolean;
  },
>(items: T[]) {
  const normalized = items.map((item, index) => {
    const totalPriceCents = Math.round(item.quantity * item.unitPriceCents);
    return { ...item, totalPriceCents, sortOrder: index };
  });
  const totals = quoteTotals(normalized);

  return {
    discountCents: totals.discountCents,
    freightCents: totals.freightCents,
    items: normalized,
    subtotalPartsCents: totals.subtotalPartsCents,
    subtotalServicesCents: totals.subtotalServicesCents,
    totalCents: totals.totalCents,
  };
}

export async function recordServiceOrderEvent(
  event: ServiceOrderEventInput,
  executor: ServiceOrderDbExecutor,
): Promise<{ statusEmailEventKey: string | null }> {
  await executor.insert(serviceOrderEventLog).values({
    organizationId: event.organizationId,
    unitId: event.unitId,
    serviceOrderId: event.serviceOrderId,
    actorType: event.actorType,
    actorId: event.actorId ?? null,
    eventType: event.eventType,
    oldValue: event.oldValue ?? null,
    newValue: event.newValue ?? null,
    metadata: event.metadata ?? null,
    ipAddress: event.ipAddress ?? null,
    userAgent: event.userAgent ?? null,
  });

  const newStatus =
    event.newValue !== undefined &&
    event.newValue !== null &&
    typeof event.newValue === "object" &&
    "status" in event.newValue &&
    typeof event.newValue.status === "string"
      ? event.newValue.status
      : null;

  const oldStatus =
    event.oldValue !== undefined &&
    event.oldValue !== null &&
    typeof event.oldValue === "object" &&
    "status" in event.oldValue &&
    typeof event.oldValue.status === "string"
      ? event.oldValue.status
      : null;

  if (newStatus === null || newStatus === oldStatus) {
    return { statusEmailEventKey: null };
  }
  const descriptor = getStatusEmailDescriptor(newStatus);
  if (descriptor === undefined) return { statusEmailEventKey: null };

  await executor
    .insert(serviceOrderEmailOutbox)
    .values({
      organizationId: event.organizationId,
      unitId: event.unitId ?? null,
      serviceOrderId: event.serviceOrderId,
      eventKey: descriptor.eventKey,
      targetStatus: newStatus,
      payload: {
        status: newStatus,
        serviceOrderId: event.serviceOrderId,
        organizationId: event.organizationId,
      } satisfies Record<string, unknown>,
      attempts: 0,
    })
    .onConflictDoNothing({
      target: [
        serviceOrderEmailOutbox.serviceOrderId,
        serviceOrderEmailOutbox.eventKey,
      ],
    });
  return { statusEmailEventKey: descriptor.eventKey };
}

export async function getOrCreateServiceOrderSettings(
  organizationId: string,
  executor: ServiceOrderDbExecutor,
) {
  const [existing] = await executor
    .select()
    .from(serviceOrderSettings)
    .where(eq(serviceOrderSettings.organizationId, organizationId))
    .limit(1);

  if (existing) return existing;

  const [created] = await executor
    .insert(serviceOrderSettings)
    .values({
      organizationId,
      ...DEFAULT_SERVICE_ORDER_NUMBERING_SETTINGS,
    })
    .onConflictDoNothing({ target: serviceOrderSettings.organizationId })
    .returning();

  if (created) return created;

  const [concurrent] = await executor
    .select()
    .from(serviceOrderSettings)
    .where(eq(serviceOrderSettings.organizationId, organizationId))
    .limit(1);

  if (!concurrent) throw new Error("Falha ao carregar configurações de OS");
  return concurrent;
}

async function buildServiceOrderAssetSnapshot(
  params: {
    assetId: number;
    organizationId: string;
    observedIdentification?: string | null;
    photos?: string[];
  },
  executor: ServiceOrderDbExecutor,
) {
  const [row] = await executor
    .select({
      id: asset.id,
      name: asset.name,
      manufacturer: asset.manufacturer,
      model: asset.model,
      serialNumber: asset.serialNumber,
      tag: asset.tag,
      specifications: asset.specifications,
      assetTypeName: assetType.name,
      assetTypeDefinition: assetType.definition,
      customerLabOrganizationId: customer.labOrganizationId,
    })
    .from(asset)
    .innerJoin(customer, eq(asset.customerId, customer.id))
    .leftJoin(assetType, eq(asset.assetTypeId, assetType.id))
    .where(
      and(
        eq(asset.id, params.assetId),
        eq(customer.labOrganizationId, params.organizationId),
      ),
    )
    .limit(1);

  if (!row) {
    throw new Error("Ativo não encontrado");
  }

  const specifications = row.specifications ?? {};
  const getSpec = (keys: string[]) => {
    for (const key of keys) {
      const value = specifications[key];
      if (value !== null && value !== undefined && value !== "") {
        return String(value);
      }
    }
    return null;
  };

  return {
    assetId: row.id,
    assetName: row.name,
    assetType: row.assetTypeName,
    manufacturer: row.manufacturer,
    model: row.model,
    serialNumber: row.serialNumber,
    patrimonyNumber: row.tag,
    capacity: getSpec(["capacity", "capacidade"]),
    resolution: getSpec(["resolution", "resolucao"]),
    inventoryCode: row.tag,
    clientAssetCode: getSpec(["clientAssetCode", "codigoCliente"]),
    observedIdentification: params.observedIdentification ?? null,
    photos: params.photos ?? [],
    specifications,
    displaySpecs: formatSpecificationsForDisplay(
      row.assetTypeDefinition,
      specifications,
    ),
  };
}

const SERVICE_ORDER_STATUSES_OFF_SITE = [
  "delivered",
  "closed",
  "canceled",
] as const;

export async function findOpenServiceOrderForAsset(
  params: { organizationId: string; assetId: number },
  tx: ServiceOrderDbExecutor,
): Promise<{ id: number; serviceOrderNumber: string } | null> {
  const [open] = await tx
    .select({
      id: serviceOrder.id,
      serviceOrderNumber: serviceOrder.serviceOrderNumber,
    })
    .from(serviceOrder)
    .where(
      and(
        eq(serviceOrder.organizationId, params.organizationId),
        eq(serviceOrder.assetId, params.assetId),
        notInArray(serviceOrder.status, [...SERVICE_ORDER_STATUSES_OFF_SITE]),
      ),
    )
    .limit(1);
  return open ?? null;
}

export function serviceOrderOpenForAssetMessage(number: string): string {
  return `O instrumento já está na OS ${number}, ainda aberta. Continue nessa OS ou registre a entrega dela antes de abrir outra.`;
}

export async function createInitialServiceOrderRecords(
  params: {
    assetId: number;
    customerId: number;
    organizationId: string;
    unitId: number;
    userId: string;
    values: Omit<
      typeof serviceOrder.$inferInsert,
      | "organizationId"
      | "unitId"
      | "serviceOrderNumber"
      | "customerId"
      | "assetId"
      | "openedByUserId"
    >;
    removedSealingMarkNumber?: string | null;
    assetSnapshot?: {
      observedIdentification?: string | null;
      photos?: string[];
    };
    signatureData?: Record<string, unknown> | null;
    ipAddress?: string | null;
    userAgent?: string | null;
  },
  tx: ServiceOrderDbExecutor,
) {
  await tx
    .select({ id: asset.id })
    .from(asset)
    .where(
      and(
        eq(asset.id, params.assetId),
        eq(asset.labOrganizationId, params.organizationId),
      ),
    )
    .for("update");
  const alreadyOpen = await findOpenServiceOrderForAsset(
    { organizationId: params.organizationId, assetId: params.assetId },
    tx,
  );
  if (alreadyOpen) {
    throw conflict(
      "service_order_open_for_asset",
      serviceOrderOpenForAssetMessage(alreadyOpen.serviceOrderNumber),
    );
  }

  const generatedAt = new Date();
  const identity = await generateServiceOrderNumber(
    {
      organizationId: params.organizationId,
      unitId: params.unitId,
      generatedAt,
    },
    tx,
  );
  const snapshot = await buildServiceOrderAssetSnapshot(
    {
      assetId: params.assetId,
      organizationId: params.organizationId,
      observedIdentification:
        params.assetSnapshot?.observedIdentification ?? null,
      photos: params.assetSnapshot?.photos ?? [],
    },
    tx,
  );

  const currency =
    params.values.currency ??
    (await readLabCurrency(tx, params.organizationId));

  const [created] = await tx
    .insert(serviceOrder)
    .values({
      ...params.values,
      currency,
      organizationId: params.organizationId,
      unitId: params.unitId,
      serviceOrderNumber: identity.number,
      customerId: params.customerId,
      assetId: params.assetId,
      openedByUserId: params.userId,
      status:
        params.values.intakeType === "warranty_return"
          ? "warranty_return"
          : "awaiting_tech_evaluation",
      openedAt: generatedAt,
    })
    .returning();

  if (!created) throw new Error("Falha ao criar OS");

  await recordIntakeRemovedMark(tx, {
    organizationId: params.organizationId,
    serviceOrderId: created.id,
    assetId: params.assetId,
    numberText: params.removedSealingMarkNumber,
    userId: params.userId,
  });

  await tx.insert(serviceOrderAssetSnapshot).values({
    organizationId: params.organizationId,
    serviceOrderId: created.id,
    ...snapshot,
  });

  await recordServiceOrderEvent(
    {
      organizationId: params.organizationId,
      unitId: params.unitId,
      serviceOrderId: created.id,
      actorType: "lab_user",
      actorId: params.userId,
      eventType: "service_order.created",
      newValue: {
        status: created.status,
        serviceOrderNumber: identity.number,
      },
      ipAddress: params.ipAddress,
      userAgent: params.userAgent,
    },
    tx,
  );

  return created;
}

export async function createPublicServiceOrderAccessToken(params: {
  organizationId: string;
  serviceOrderId: number;
  quoteId?: number | null;
  expiresAt?: Date | null;
  withApprovalCode?: boolean;
  executor: ServiceOrderDbExecutor;
}) {
  const token = createServiceOrderPublicToken();
  const tokenHash = await hashServiceOrderToken(token);
  const code = params.withApprovalCode
    ? createServiceOrderApprovalCode()
    : null;
  const codeHash = code
    ? await hashServiceOrderApprovalCode(code, resolveApprovalCodePepper())
    : null;
  await params.executor.insert(serviceOrderPublicAccessToken).values({
    organizationId: params.organizationId,
    serviceOrderId: params.serviceOrderId,
    quoteId: params.quoteId ?? null,
    tokenHash,
    codeHash,
    scope: params.quoteId ? "quote" : "service_order",
    expiresAt: params.expiresAt ?? null,
  });
  return { token, tokenHash, code };
}

async function resolveValidMaterials(
  organizationId: string,
  items: ReadonlyArray<{ materialId?: number | null }>,
  executor: ServiceOrderDbExecutor,
): Promise<Map<number, { sku: string | null }>> {
  const ids = [
    ...new Set(
      items
        .map((item) => item.materialId)
        .filter((value): value is number => typeof value === "number"),
    ),
  ];
  if (ids.length === 0) return new Map();
  const rows = await executor
    .select({ id: material.id, sku: material.sku })
    .from(material)
    .where(
      and(
        eq(material.organizationId, organizationId),
        inArray(material.id, ids),
      ),
    );
  return new Map(rows.map((row) => [row.id, { sku: row.sku }]));
}

function catalogSnapshot(
  materialId: number | null | undefined,
  validMaterials: ReadonlyMap<number, { sku: string | null }>,
) {
  const found =
    typeof materialId === "number" ? validMaterials.get(materialId) : undefined;
  return found && typeof materialId === "number"
    ? { materialId, code: found.sku }
    : { materialId: null, code: null };
}

export async function replaceQuoteItems(
  params: {
    organizationId: string;
    quoteId: number;
    items: Array<{
      description: string;
      materialId?: number | null;
      notes?: string | null;
      optional?: boolean;
      quantity: number;
      taxable?: boolean;
      type: ServiceOrderItemType;
      unit: string;
      unitPriceCents: number;
      warrantyCovered?: boolean;
      warrantyTerms?: string | null;
      warrantyUntil?: Date | null;
    }>;
  },
  executor: ServiceOrderDbExecutor,
) {
  const calculated = calculatePricedItems(
    params.items.map((item) => ({
      ...item,
      optional: item.optional === true && canBeOptionalQuoteItem(item.type),
    })),
  );
  const validMaterials = await resolveValidMaterials(
    params.organizationId,
    params.items,
    executor,
  );
  await executor
    .delete(serviceOrderQuoteItem)
    .where(
      and(
        eq(serviceOrderQuoteItem.quoteId, params.quoteId),
        eq(serviceOrderQuoteItem.organizationId, params.organizationId),
      ),
    );
  if (calculated.items.length > 0) {
    await executor.insert(serviceOrderQuoteItem).values(
      calculated.items.map((item) => ({
        organizationId: params.organizationId,
        quoteId: params.quoteId,
        type: item.type,
        description: item.description,
        ...catalogSnapshot(item.materialId, validMaterials),
        optional: item.optional,
        quantity: item.quantity,
        unit: item.unit,
        unitPriceCents: item.unitPriceCents,
        totalPriceCents: item.totalPriceCents,
        taxable: item.taxable ?? true,
        warrantyCovered: item.warrantyCovered ?? false,
        warrantyTerms: item.warrantyTerms ?? null,
        warrantyUntil: item.warrantyUntil ?? null,
        notes: item.notes ?? null,
        sortOrder: item.sortOrder,
      })),
    );
  }
  return calculated;
}

export async function replaceExecutionItems(
  params: {
    organizationId: string;
    executionId: number;
    items: Array<{
      description: string;
      materialId?: number | null;
      quantity: number;
      quoteItemId?: number | null;
      technicianId?: string | null;
      type: ServiceOrderItemType;
      unit: string;
      unitCostCents?: number;
      unitPriceCents: number;
    }>;
  },
  executor: ServiceOrderDbExecutor,
) {
  const calculated = calculatePricedItems(params.items);
  const validMaterials = await resolveValidMaterials(
    params.organizationId,
    params.items,
    executor,
  );
  await executor
    .delete(serviceOrderExecutionItem)
    .where(
      and(
        eq(serviceOrderExecutionItem.executionId, params.executionId),
        eq(serviceOrderExecutionItem.organizationId, params.organizationId),
      ),
    );
  if (calculated.items.length > 0) {
    await executor.insert(serviceOrderExecutionItem).values(
      calculated.items.map((item) => ({
        organizationId: params.organizationId,
        executionId: params.executionId,
        quoteItemId: item.quoteItemId ?? null,
        type: item.type,
        description: item.description,
        materialId: catalogSnapshot(item.materialId, validMaterials).materialId,
        quantity: item.quantity,
        unit: item.unit,
        unitCostCents: item.unitCostCents ?? 0,
        unitPriceCents: item.unitPriceCents,
        totalPriceCents: item.totalPriceCents,
        technicianId: item.technicianId ?? null,
        sortOrder: item.sortOrder,
      })),
    );
  }
  return calculated;
}

export async function createBillingDocumentFromServiceOrder(
  ctx: Pick<OrgContext, "org" | "actor" | "o">,
  params: {
    dueDate?: Date;
    serviceOrderId: number;
  },
) {
  const tx = ctx.o;
  const [order] = await tx
    .select()
    .from(serviceOrder)
    .where(
      and(
        eq(serviceOrder.id, params.serviceOrderId),
        eq(serviceOrder.organizationId, ctx.org),
      ),
    )
    .limit(1)
    .for("update");

  if (!order) throw new Error("OS não encontrada");
  if (order.billingDocumentId !== null) {
    const [live] = await tx
      .select({ id: billingDocument.id })
      .from(billingDocument)
      .where(
        and(
          eq(billingDocument.id, order.billingDocumentId),
          eq(billingDocument.organizationId, ctx.org),
          ne(billingDocument.status, "VOID"),
        ),
      )
      .limit(1);
    if (live) {
      await settleAutomaticSendsOnManualBilling(tx, {
        organizationId: ctx.org,
        serviceOrderId: order.id,
        actorUserId: ctx.actor.userId,
        billingDocumentId: live.id,
      });
      return live.id;
    }
  }

  const plan = await planServiceOrderBilling(tx, {
    organizationId: ctx.org,
    order: {
      id: order.id,
      serviceOrderNumber: order.serviceOrderNumber,
      totalApprovedCents: order.totalApprovedCents,
      currency: order.currency,
      evaluationFeeApplied: order.evaluationFeeApplied,
      evaluationFeeCents: order.evaluationFeeCents,
    },
    actorUserId: ctx.actor.userId,
  });

  const subtotalCents = plan.subtotalCents;
  const dueDate =
    params.dueDate ??
    calculateFinancialDueDate(new Date(), plan.paymentTermDays);

  const [document] = await tx
    .insert(billingDocument)
    .values({
      organizationId: order.organizationId,
      customerId: order.customerId,
      unitId: order.unitId,
      agreementId: plan.agreementId,
      dueDate,
      currency: plan.currency,
      subtotalCents,
      discountCents: 0,
      totalCents: subtotalCents,
      notes: `Documento financeiro gerado a partir da OS ${order.serviceOrderNumber}`,
      createdBy: ctx.actor.userId,
      updatedBy: ctx.actor.userId,
    })
    .returning();

  if (!document) throw new Error("Falha ao criar documento financeiro");

  const billingItems =
    plan.lines.length > 0
      ? plan.lines.map((line) => ({
          ...line,
          organizationId: order.organizationId,
          documentId: document.id,
        }))
      : [
          {
            organizationId: order.organizationId,
            documentId: document.id,
            serviceOrderId: order.id,
            description: `Taxa de avaliação - ${order.serviceOrderNumber}`,
            quantity: 1,
            unitPriceCents: order.evaluationFeeCents,
            totalCents: order.evaluationFeeCents,
            sortOrder: 0,
          },
        ];

  await tx.insert(billingDocumentItem).values(billingItems);
  await applyDocumentTaxes(tx, {
    documentId: document.id,
    mode: { kind: "defaults" },
  });
  await tx.insert(financialAuditLog).values({
    organizationId: order.organizationId,
    entityType: "document",
    entityId: String(document.id),
    action: "create_from_service_order",
    changes: {
      serviceOrderId: order.id,
      serviceOrderNumber: order.serviceOrderNumber,
      jobIds: plan.calibrationJobIds,
    },
    performedBy: ctx.actor.userId,
  });
  const pointed = await tx
    .update(serviceOrder)
    .set({ billingDocumentId: document.id })
    .where(
      and(
        eq(serviceOrder.id, order.id),
        eq(serviceOrder.organizationId, ctx.org),
        order.billingDocumentId === null
          ? isNull(serviceOrder.billingDocumentId)
          : eq(serviceOrder.billingDocumentId, order.billingDocumentId),
      ),
    )
    .returning({ id: serviceOrder.id });
  if (pointed.length === 0) {
    throw new Error(
      "A OS foi faturada por outra operação ao mesmo tempo. Atualize a página.",
    );
  }
  await settleAutomaticSendsOnManualBilling(tx, {
    organizationId: ctx.org,
    serviceOrderId: order.id,
    actorUserId: ctx.actor.userId,
    billingDocumentId: document.id,
  });

  return document.id;
}
