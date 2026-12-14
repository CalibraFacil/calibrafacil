import type { OrgDb } from "@calibra-facil/db/for-org";
import {
  customer,
  serviceOrder,
  serviceOrderExecution,
  serviceOrderExecutionItem,
  serviceOrderOutsourcedCost,
} from "@calibra-facil/db/schema";
import { and, eq } from "drizzle-orm";
import { buildUnitScopeCondition } from "../../lib/units";
import { summarizeServiceOrderMargin } from "./outsourced-cost";

export interface MarginEntityInput {
  entityId: number;
  entityName: string;
  revenueCents: number;
  outsourcedCosts: ReadonlyArray<{
    expectedCostCents: number;
    actualCostCents: number | null;
    voided: boolean;
  }>;
  partsCosts?: ReadonlyArray<{
    quantity: number;
    unitCostCents: number;
  }>;
}

export interface MarginEntityRow {
  entityId: number;
  entityName: string;
  revenueCents: number;
  outsourcedCostCents: number;
  partsCostCents: number;
  marginCents: number;
  marginPercent: number | null;
  serviceOrderCount: number;
}

export function summarizeMarginByEntity(
  rows: ReadonlyArray<MarginEntityInput & { serviceOrderCount: number }>,
): MarginEntityRow[] {
  const out: MarginEntityRow[] = rows.map((row) => {
    const margin = summarizeServiceOrderMargin({
      revenueCents: row.revenueCents,
      outsourcedCosts: row.outsourcedCosts,
      partsCosts: row.partsCosts,
    });
    return {
      entityId: row.entityId,
      entityName: row.entityName,
      revenueCents: row.revenueCents,
      outsourcedCostCents: margin.outsourcedCostCents,
      partsCostCents: margin.partsCostCents,
      marginCents: margin.marginCents,
      marginPercent: margin.marginPercent,
      serviceOrderCount: row.serviceOrderCount,
    };
  });
  out.sort((a, b) => b.marginCents - a.marginCents);
  return out;
}

export interface MarginDashboardEnvelope {
  byCustomer: MarginEntityRow[];
  byService: MarginEntityRow[];
}

export async function buildMarginDashboards(
  input: {
    organizationId: string;
    scope: Parameters<typeof buildUnitScopeCondition>[1];
  },
  executor: OrgDb,
): Promise<MarginDashboardEnvelope> {
  return readMarginDashboards(executor, input);
}

async function readMarginDashboards(
  o: OrgDb,
  input: {
    organizationId: string;
    scope: Parameters<typeof buildUnitScopeCondition>[1];
  },
): Promise<MarginDashboardEnvelope> {
  const orders = await o
    .select({
      id: serviceOrder.id,
      customerId: customer.id,
      customerName: customer.name,
      serviceOrderNumber: serviceOrder.serviceOrderNumber,
      totalApprovedCents: serviceOrder.totalApprovedCents,
      totalQuotedCents: serviceOrder.totalQuotedCents,
    })
    .from(serviceOrder)
    .innerJoin(customer, eq(customer.id, serviceOrder.customerId))
    .where(
      and(
        eq(serviceOrder.organizationId, input.organizationId),
        buildUnitScopeCondition(serviceOrder.unitId, input.scope),
      ),
    );

  const outsourced = await o
    .select({
      serviceOrderId: serviceOrderOutsourcedCost.serviceOrderId,
      expectedCostCents: serviceOrderOutsourcedCost.expectedCostCents,
      actualCostCents: serviceOrderOutsourcedCost.actualCostCents,
      voidedAt: serviceOrderOutsourcedCost.voidedAt,
    })
    .from(serviceOrderOutsourcedCost)
    .where(eq(serviceOrderOutsourcedCost.organizationId, input.organizationId));

  const partItems = await o
    .select({
      serviceOrderId: serviceOrderExecution.serviceOrderId,
      quantity: serviceOrderExecutionItem.quantity,
      unitCostCents: serviceOrderExecutionItem.unitCostCents,
    })
    .from(serviceOrderExecutionItem)
    .innerJoin(
      serviceOrderExecution,
      eq(serviceOrderExecution.id, serviceOrderExecutionItem.executionId),
    )
    .innerJoin(
      serviceOrder,
      eq(serviceOrder.id, serviceOrderExecution.serviceOrderId),
    )
    .where(
      and(
        eq(serviceOrder.organizationId, input.organizationId),
        eq(serviceOrderExecutionItem.type, "part"),
      ),
    );

  const costsBySo = new Map<
    number,
    Array<{
      expectedCostCents: number;
      actualCostCents: number | null;
      voided: boolean;
    }>
  >();
  for (const row of outsourced) {
    const list = costsBySo.get(row.serviceOrderId) ?? [];
    list.push({
      expectedCostCents: row.expectedCostCents,
      actualCostCents: row.actualCostCents,
      voided: row.voidedAt !== null,
    });
    costsBySo.set(row.serviceOrderId, list);
  }

  const partsBySo = new Map<
    number,
    Array<{ quantity: number; unitCostCents: number }>
  >();
  for (const row of partItems) {
    const list = partsBySo.get(row.serviceOrderId) ?? [];
    list.push({ quantity: row.quantity, unitCostCents: row.unitCostCents });
    partsBySo.set(row.serviceOrderId, list);
  }

  const byCustomerMap = new Map<
    number,
    {
      entityId: number;
      entityName: string;
      revenueCents: number;
      outsourcedCosts: Array<{
        expectedCostCents: number;
        actualCostCents: number | null;
        voided: boolean;
      }>;
      partsCosts: Array<{ quantity: number; unitCostCents: number }>;
      serviceOrderCount: number;
    }
  >();

  for (const order of orders) {
    const revenue =
      order.totalApprovedCents > 0
        ? order.totalApprovedCents
        : order.totalQuotedCents;
    if (revenue <= 0) continue;
    const existing = byCustomerMap.get(order.customerId);
    const orderCosts = costsBySo.get(order.id) ?? [];
    const orderParts = partsBySo.get(order.id) ?? [];
    if (existing) {
      existing.revenueCents += revenue;
      existing.serviceOrderCount += 1;
      existing.outsourcedCosts.push(...orderCosts);
      existing.partsCosts.push(...orderParts);
    } else {
      byCustomerMap.set(order.customerId, {
        entityId: order.customerId,
        entityName: order.customerName,
        revenueCents: revenue,
        outsourcedCosts: [...orderCosts],
        partsCosts: [...orderParts],
        serviceOrderCount: 1,
      });
    }
  }

  return {
    byCustomer: summarizeMarginByEntity([...byCustomerMap.values()]),
    byService: [],
  };
}
