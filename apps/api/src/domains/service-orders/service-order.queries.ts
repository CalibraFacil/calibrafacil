import type { OrgDb } from "@calibra-facil/db/for-org";
import { serviceOrder, serviceOrderQuote } from "@calibra-facil/db/schema";
import { and, eq } from "drizzle-orm";
import { orgDb } from "../../lib/org-db";
import { buildUnitScopeCondition } from "../../lib/units";
import { serviceOrderNotFound } from "./service-order-errors";
import type { ServiceOrderScope } from "./service-order-scope";

export async function getQuoteForAction(
  serviceOrderId: number,
  quoteId: number,
  organizationId: string,
  executor: OrgDb,
  options: { lock?: boolean } = {},
) {
  const query = executor
    .select()
    .from(serviceOrderQuote)
    .where(
      and(
        eq(serviceOrderQuote.id, quoteId),
        eq(serviceOrderQuote.serviceOrderId, serviceOrderId),
        eq(serviceOrderQuote.organizationId, organizationId),
      ),
    )
    .limit(1);
  const [quote] = await (options.lock ? query.for("update") : query);
  return quote ?? null;
}

export async function lockServiceOrderStatus(
  o: OrgDb,
  serviceOrderId: number,
  organizationId: string,
) {
  const [row] = await o
    .select({ status: serviceOrder.status })
    .from(serviceOrder)
    .where(
      and(
        eq(serviceOrder.id, serviceOrderId),
        eq(serviceOrder.organizationId, organizationId),
      ),
    )
    .limit(1)
    .for("update");
  return row?.status ?? null;
}

export async function getScopedServiceOrder(
  id: number,
  member: ServiceOrderScope,
  executor: OrgDb,
  options: { lock?: boolean } = {},
) {
  const query = executor
    .select()
    .from(serviceOrder)
    .where(
      and(
        eq(serviceOrder.id, id),
        eq(serviceOrder.organizationId, member.organizationId),
        buildUnitScopeCondition(serviceOrder.unitId, member),
      ),
    )
    .limit(1);
  const [order] = await (options.lock ? query.for("update") : query);

  return order ?? null;
}

export async function requireScopedServiceOrder(
  id: number,
  scope: ServiceOrderScope,
  o: OrgDb,
  options: { lock?: boolean } = {},
) {
  const order = await getScopedServiceOrder(id, scope, o, options);
  if (!order) throw serviceOrderNotFound();
  return order;
}

export async function resolveServiceOrderIdByPublicId(
  publicId: string,
  member: ServiceOrderScope,
): Promise<number | null> {
  const [row] = await orgDb(member.organizationId).transaction((o) =>
    o
      .select({ id: serviceOrder.id })
      .from(serviceOrder)
      .where(
        and(
          eq(serviceOrder.publicId, publicId),
          eq(serviceOrder.organizationId, member.organizationId),
          buildUnitScopeCondition(serviceOrder.unitId, member),
        ),
      )
      .limit(1),
  );

  return row?.id ?? null;
}
