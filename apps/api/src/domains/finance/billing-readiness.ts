import type { OrgDb, OrgExecutor } from "@calibra-facil/db/for-org";
import { orgDb } from "../../lib/org-db";
import {
  customer,
  integrationConnection,
  organizationIntegration,
  organizationUnit,
  serviceOrder,
  serviceOrderQuote,
  serviceOrderQuoteItem,
} from "@calibra-facil/db/schema";
import {
  type BillingBlocker,
  type BillingIntegrationState,
  type BillingReadinessItem,
  type BillingReadinessStatus,
  type BillingReadinessSummary,
  SERVICE_ORDER_BILLABLE_STATUSES,
  isServiceOrderBillable,
  normalizeContaAzulConnectionConfig,
} from "@calibra-facil/shared";
import { and, count, desc, eq, inArray, isNull, sql } from "drizzle-orm";
import {
  evaluateOrderBlockers,
  resolveServiceOrderBillingDocumentLinks,
} from "./finance";
import {
  loadCalibrationsBilledElsewhere,
  loadServiceOrderCalibrations,
  serviceOrderBillingFacts,
} from "./job-billing-ownership";
import { loadServiceOrderBillingPreviews } from "./order-billing-preview";
import { buildUnitScopeCondition } from "../../lib/units";
import { customerPrimaryIdentifier } from "../../lib/party-identifiers";

type UnitScope = Parameters<typeof buildUnitScopeCondition>[1];

const MAX_QUEUE_ROWS = 200;

export { evaluateOrderBlockers } from "./finance";

export async function getFinancialIntegrationState(
  organizationId: string,
  executor: Pick<OrgExecutor, "select">,
): Promise<BillingIntegrationState> {
  const read = (reader: Pick<OrgExecutor, "select">) =>
    reader
      .select({ status: organizationIntegration.status })
      .from(organizationIntegration)
      .where(
        and(
          eq(organizationIntegration.organizationId, organizationId),
          eq(organizationIntegration.type, "financial_erp"),
        ),
      );
  const rows = await (executor
    ? read(executor)
    : orgDb(organizationId).transaction(read));

  if (rows.length === 0) {
    return "not_configured";
  }
  return rows.some((row) => row.status === "ACTIVE")
    ? "connected"
    : "disconnected";
}

function resolveReadinessStatus(
  existingDoc: { exportStatus: string } | null,
  blockers: BillingBlocker[],
): BillingReadinessStatus {
  if (existingDoc) {
    return existingDoc.exportStatus === "EXPORTED" ? "SENT" : "BILLED";
  }
  return blockers.length > 0 ? "BLOCKED" : "READY";
}

export interface BillingReadinessQueue {
  integrationState: BillingIntegrationState;
  summary: BillingReadinessSummary;
  items: BillingReadinessItem[];
}

async function loadSaleExportModeScopes(o: OrgDb, organizationId: string) {
  const rows = await o
    .select({
      unitId: organizationIntegration.unitId,
      config: integrationConnection.config,
    })
    .from(organizationIntegration)
    .innerJoin(
      integrationConnection,
      eq(integrationConnection.integrationId, organizationIntegration.id),
    )
    .where(
      and(
        eq(organizationIntegration.organizationId, organizationId),
        eq(organizationIntegration.type, "financial_erp"),
        eq(organizationIntegration.provider, "conta_azul"),
        eq(organizationIntegration.status, "ACTIVE"),
      ),
    );

  const scopes = rows
    .filter((row) => {
      const config = normalizeContaAzulConnectionConfig(row.config);
      return (
        config.exportMode === "sale" ||
        config.exportMode === "sale_and_receivable"
      );
    })
    .map((row) => row.unitId);
  return (unitId: number) =>
    scopes.some((scope) => scope === null || scope === unitId);
}

type BillingReadinessParams = {
  organizationId: string;
  scope: UnitScope;
  filters?: { status?: BillingReadinessStatus; customerId?: number };
};

export async function computeBillingReadinessQueue(
  params: BillingReadinessParams,
  executor: OrgDb,
): Promise<BillingReadinessQueue> {
  return readBillingReadinessQueue(executor, params);
}

async function readBillingReadinessQueue(
  o: OrgDb,
  params: BillingReadinessParams,
): Promise<BillingReadinessQueue> {
  const { organizationId, scope, filters } = params;

  const integrationState = await getFinancialIntegrationState(
    organizationId,
    o,
  );

  const orderConditions = [
    eq(serviceOrder.organizationId, organizationId),
    inArray(serviceOrder.status, [...SERVICE_ORDER_BILLABLE_STATUSES]),
    buildUnitScopeCondition(serviceOrder.unitId, scope),
  ];
  if (filters?.customerId) {
    orderConditions.push(eq(serviceOrder.customerId, filters.customerId));
  }

  const orders = await o
    .select({
      id: serviceOrder.id,
      number: serviceOrder.serviceOrderNumber,
      status: serviceOrder.status,
      closingReason: serviceOrder.closingReason,
      customerId: customer.id,
      customerName: customer.name,
      taxId: customerPrimaryIdentifier,
      email: customer.email,
      address: customer.address,
      unitId: organizationUnit.id,
      unitName: organizationUnit.name,
      amountApprovedCents: serviceOrder.totalApprovedCents,
      currency: serviceOrder.currency,
      evaluationFeeApplied: serviceOrder.evaluationFeeApplied,
      evaluationFeeCents: serviceOrder.evaluationFeeCents,
      readyAt: serviceOrder.readyAt,
      deliveredAt: serviceOrder.deliveredAt,
      closedAt: serviceOrder.closedAt,
      billingDocumentId: serviceOrder.billingDocumentId,
    })
    .from(serviceOrder)
    .innerJoin(customer, eq(serviceOrder.customerId, customer.id))
    .innerJoin(organizationUnit, eq(serviceOrder.unitId, organizationUnit.id))
    .where(and(...orderConditions))
    .orderBy(desc(serviceOrder.updatedAt))
    .limit(MAX_QUEUE_ROWS);

  const billableOrders = orders.filter((order) =>
    isServiceOrderBillable(order.status, order.closingReason),
  );

  const orderIds = billableOrders.map((order) => order.id);

  const calibrationsByOrder = await loadServiceOrderCalibrations(
    o,
    organizationId,
    orderIds,
  );
  const saleModeServes = orderIds.length
    ? await loadSaleExportModeScopes(o, organizationId)
    : () => false;
  const saleModeOrderIds = billableOrders
    .filter((order) => saleModeServes(order.unitId))
    .map((order) => order.id);
  const unmappedPartRows = saleModeOrderIds.length
    ? await o
        .select({
          serviceOrderId: serviceOrderQuote.serviceOrderId,
          total: count(),
        })
        .from(serviceOrderQuoteItem)
        .innerJoin(
          serviceOrderQuote,
          eq(serviceOrderQuoteItem.quoteId, serviceOrderQuote.id),
        )
        .where(
          and(
            inArray(serviceOrderQuote.serviceOrderId, saleModeOrderIds),
            eq(serviceOrderQuote.status, "approved"),
            eq(serviceOrderQuoteItem.type, "part"),
            isNull(serviceOrderQuoteItem.materialId),
            sql`(not ${serviceOrderQuoteItem.optional} or ${serviceOrderQuoteItem.id} = any(${serviceOrderQuote.approvedOptionalItemIds}))`,
          ),
        )
        .groupBy(serviceOrderQuote.serviceOrderId)
    : [];
  const unmappedPartCountByOrder = new Map(
    unmappedPartRows.map((row) => [row.serviceOrderId, Number(row.total)]),
  );

  const resolvedDocumentLinks = await resolveServiceOrderBillingDocumentLinks(
    billableOrders.map((order) => ({
      serviceOrderId: order.id,
      directBillingDocumentId: order.billingDocumentId,
    })),
    organizationId,
    o,
  );
  const billedElsewhereByOrder = await loadCalibrationsBilledElsewhere(
    o,
    organizationId,
    calibrationsByOrder,
  );

  const previews = await loadServiceOrderBillingPreviews(
    o,
    organizationId,
    billableOrders.map((order) => ({
      id: order.id,
      serviceOrderNumber: order.number,
      totalApprovedCents: order.amountApprovedCents,
      currency: order.currency,
      evaluationFeeApplied: order.evaluationFeeApplied,
      evaluationFeeCents: order.evaluationFeeCents,
    })),
    calibrationsByOrder,
  );

  const items: BillingReadinessItem[] = [];
  const summary: BillingReadinessSummary = {
    ready: 0,
    blocked: 0,
    billed: 0,
    sent: 0,
  };

  for (const order of billableOrders) {
    const calibrations = calibrationsByOrder.get(order.id) ?? [];
    const facts = serviceOrderBillingFacts(order, calibrations);
    const amountCents = facts.amountCents;

    const existingDoc = resolvedDocumentLinks.get(order.id) ?? null;

    const blockers = existingDoc
      ? []
      : evaluateOrderBlockers({
          customer: {
            taxId: order.taxId,
            email: order.email,
            address: order.address,
          },
          certificateJobStatuses: facts.certificateJobStatuses,
          amountCents,
          unpricedCalibrationCount: facts.unpricedCalibrationCount,
          calibrationsBilledElsewhere:
            billedElsewhereByOrder.get(order.id) ?? [],
          unmappedCatalogPartCount: unmappedPartCountByOrder.get(order.id) ?? 0,
          currencyConflict: facts.currencyConflict,
        });

    const readinessStatus = resolveReadinessStatus(existingDoc, blockers);

    if (filters?.status && filters.status !== readinessStatus) {
      continue;
    }

    if (readinessStatus === "READY") summary.ready += 1;
    else if (readinessStatus === "BLOCKED") summary.blocked += 1;
    else if (readinessStatus === "BILLED") summary.billed += 1;
    else summary.sent += 1;

    items.push({
      serviceOrderId: order.id,
      serviceOrderNumber: order.number,
      customer: { id: order.customerId, name: order.customerName },
      unit: { id: order.unitId, name: order.unitName },
      amountCents,
      currency: facts.currency,
      completedAt:
        (
          order.closedAt ??
          order.deliveredAt ??
          order.readyAt ??
          null
        )?.toISOString() ?? null,
      certificateRefs: calibrations.map((job) => ({
        jobId: job.id,
        displayId: job.jobNumber,
        status: job.status,
      })),
      readinessStatus,
      blockers,
      lines: existingDoc ? [] : (previews.get(order.id)?.lines ?? []),
      warnings: existingDoc ? [] : (previews.get(order.id)?.warnings ?? []),
      existingBillingDocumentId: existingDoc?.documentId ?? null,
    });
  }

  return { integrationState, summary, items };
}
